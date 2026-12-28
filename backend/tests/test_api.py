from app.extensions import db
from app.models import Corte, Voto


def _item_dynamo(app):
    tabla = app.extensions["dynamo_repo"]._table
    return tabla.get_item(Key={"idEleccion": "representantes-estudiantiles"}).get("Item")


def test_grupos_semilla_ocho_con_nombre_y_color(client):
    respuesta = client.get("/api/grupos")
    assert respuesta.status_code == 200
    grupos = respuesta.get_json()["grupos"]
    assert len(grupos) == 8
    for grupo in grupos:
        assert grupo["nombre"]
        assert grupo["color"].startswith("#")
        assert len(grupo["color"]) == 7
    nombres = {grupo["nombre"] for grupo in grupos}
    assert {"Águilas Doradas", "Jaguares Azules", "Delfines Turquesa"} <= nombres


def test_config_canal_en_vivo(client):
    respuesta = client.get("/api/config/canal-en-vivo")
    assert respuesta.status_code == 200
    assert respuesta.get_json() == {
        "mode": "local",
        "webSocketUrl": "ws://localhost:5001/ws",
        "idEleccion": "representantes-estudiantiles",
        "maxCortes": 20,
        "maxVotosPorCorte": 100,
    }


def test_resultados_iniciales_en_cero(client):
    respuesta = client.get("/api/resultados/vivo")
    assert respuesta.status_code == 200
    datos = respuesta.get_json()
    assert datos["idEleccion"] == "representantes-estudiantiles"
    assert datos["totalVotos"] == 0
    assert datos["noCortes"] == 0
    assert datos["actualizadoEn"] is None
    assert len(datos["votos"]) == 8
    assert all(valor == 0 for valor in datos["votos"].values())


def test_cortes_suman_en_rds_y_dynamo_solo_guarda_totales(app, client):
    primero = client.post(
        "/api/cortes",
        json={"votos": {"aguilas-doradas": 3, "jaguares-azules": 2}},
    )
    assert primero.status_code == 201
    cuerpo = primero.get_json()
    assert cuerpo["corte"]["id"] == 1
    assert cuerpo["corte"]["totalVotos"] == 5
    assert cuerpo["resultado"]["totalVotos"] == 5
    assert cuerpo["resultado"]["noCortes"] == 1
    assert cuerpo["resultado"]["votos"]["aguilas-doradas"] == 3
    assert cuerpo["resultado"]["votos"]["jaguares-azules"] == 2
    assert cuerpo["resultado"]["votos"]["delfines-turquesa"] == 0

    segundo = client.post("/api/cortes", json={"votos": {"aguilas-doradas": 4}})
    assert segundo.status_code == 201
    resultado = segundo.get_json()["resultado"]
    assert segundo.get_json()["corte"]["id"] == 2
    assert resultado["totalVotos"] == 9
    assert resultado["noCortes"] == 2
    assert resultado["votos"]["aguilas-doradas"] == 7
    assert resultado["votos"]["jaguares-azules"] == 2

    # RDS conserva el detalle por corte...
    with app.app_context():
        assert db.session.query(Corte).count() == 2
        assert db.session.query(Voto).count() == 3

    # ...y el endpoint vivo devuelve exactamente lo publicado en Dynamo.
    vivo = client.get("/api/resultados/vivo").get_json()
    assert vivo == resultado

    # Dynamo solo contiene totales: un único elemento con los agregados.
    item = _item_dynamo(app)
    assert set(item.keys()) == {
        "idEleccion",
        "tipoEleccion",
        "votos",
        "totalVotos",
        "noCortes",
        "actualizadoEn",
    }
    assert int(item["totalVotos"]) == 9
    assert int(item["noCortes"]) == 2
    assert int(item["votos"]["aguilas-doradas"]) == 7
    assert int(item["votos"]["jaguares-azules"]) == 2


def test_corte_difunde_snapshot_por_websocket(app, client):
    difundidos = []
    hub = app.extensions["canal_hub"]
    original = hub.difundir

    def capturar(clave, payload):
        difundidos.append((clave, payload))
        return original(clave, payload)

    hub.difundir = capturar

    respuesta = client.post(
        "/api/cortes", json={"votos": {"tigres-esmeralda": 6}}
    )
    assert respuesta.status_code == 201
    assert len(difundidos) == 1
    clave, payload = difundidos[0]
    assert clave == "representantes-estudiantiles"
    assert payload == respuesta.get_json()["resultado"]
    assert payload["votos"]["tigres-esmeralda"] == 6


def test_validaciones_de_corte(client):
    casos = [
        ({"votos": {}}, "al menos un grupo"),
        ({"votos": {"aguilas-doradas": 0}}, "al menos un voto"),
        ({"votos": {"aguilas-doradas": -2}}, "no puede ser negativa"),
        ({"votos": {"aguilas-doradas": "3"}}, "número entero"),
        ({"votos": {"aguilas-doradas": 1.5}}, "número entero"),
        ({"votos": {"aguilas-doradas": True}}, "número entero"),
        ({"votos": {"inexistente": 2}}, "Grupo desconocido"),
        ({}, "votos"),
        ([], "objeto JSON"),
    ]
    for cuerpo, fragmento in casos:
        respuesta = client.post("/api/cortes", json=cuerpo)
        assert respuesta.status_code == 400, cuerpo
        assert fragmento in respuesta.get_json()["error"], cuerpo

    # Nada de lo rechazado llegó a RDS ni a Dynamo.
    assert client.get("/api/resultados/vivo").get_json()["totalVotos"] == 0


def test_limite_cien_votos_por_urna(app, client):
    excedido = client.post(
        "/api/cortes",
        json={"votos": {"aguilas-doradas": 60, "jaguares-azules": 41}},
    )
    assert excedido.status_code == 400
    assert "100" in excedido.get_json()["error"]

    # El rechazo no deja rastro en RDS ni en Dynamo.
    assert client.get("/api/resultados/vivo").get_json()["totalVotos"] == 0
    with app.app_context():
        assert db.session.query(Corte).count() == 0
        assert db.session.query(Voto).count() == 0

    # Exactamente 100 sí se acepta y la siguiente urna vuelve a tener su propio tope.
    justo = client.post(
        "/api/cortes",
        json={"votos": {"aguilas-doradas": 60, "jaguares-azules": 40}},
    )
    assert justo.status_code == 201
    assert justo.get_json()["resultado"]["totalVotos"] == 100

    siguiente = client.post("/api/cortes", json={"votos": {"tigres-esmeralda": 1}})
    assert siguiente.status_code == 201
    resultado = siguiente.get_json()["resultado"]
    assert resultado["totalVotos"] == 101
    assert resultado["noCortes"] == 2


def test_limite_veinte_urnas(app, client):
    for indice in range(20):
        creada = client.post(
            "/api/cortes", json={"votos": {"aguilas-doradas": 1}}
        )
        assert creada.status_code == 201, indice
        assert creada.get_json()["resultado"]["noCortes"] == indice + 1

    extra = client.post("/api/cortes", json={"votos": {"jaguares-azules": 5}})
    assert extra.status_code == 400
    assert "20" in extra.get_json()["error"]

    with app.app_context():
        assert db.session.query(Corte).count() == 20
        assert db.session.query(Voto).count() == 20

    vivo = client.get("/api/resultados/vivo").get_json()
    assert vivo["noCortes"] == 20
    assert vivo["totalVotos"] == 20
    assert vivo["votos"]["jaguares-azules"] == 0


def test_limite_de_urnas_respetado_con_payloads_invalidos(client):
    # Un payload inválido en la urna 20 no consume el cupo.
    for _ in range(19):
        assert client.post("/api/cortes", json={"votos": {"aguilas-doradas": 1}}).status_code == 201
    assert client.post("/api/cortes", json={"votos": {}}).status_code == 400
    assert client.post("/api/cortes", json={"votos": {"aguilas-doradas": 101}}).status_code == 400
    assert client.post("/api/cortes", json={"votos": {"aguilas-doradas": 1}}).status_code == 201
    assert client.post("/api/cortes", json={"votos": {"aguilas-doradas": 1}}).status_code == 400
    assert client.get("/api/resultados/vivo").get_json()["noCortes"] == 20


def test_urnas_detalle_por_grupo(client):
    vacio = client.get("/api/urnas")
    assert vacio.status_code == 200
    assert vacio.get_json() == {
        "urnas": [],
        "totalUrnas": 0,
        "maxUrnas": 20,
        "maxVotosPorUrna": 100,
    }

    assert (
        client.post(
            "/api/cortes",
            json={"votos": {"aguilas-doradas": 3, "jaguares-azules": 2}},
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/cortes",
            json={"votos": {"aguilas-doradas": 4, "tigres-esmeralda": 5}},
        ).status_code
        == 201
    )

    respuesta = client.get("/api/urnas")
    assert respuesta.status_code == 200
    datos = respuesta.get_json()
    assert datos["totalUrnas"] == 2
    assert datos["maxUrnas"] == 20
    assert datos["maxVotosPorUrna"] == 100
    assert [urna["id"] for urna in datos["urnas"]] == [1, 2]

    primera, segunda = datos["urnas"]
    assert primera["totalVotos"] == 5
    assert primera["votos"]["aguilas-doradas"] == 3
    assert primera["votos"]["jaguares-azules"] == 2
    assert primera["votos"]["tigres-esmeralda"] == 0
    assert len(primera["votos"]) == 8
    assert primera["creadoEn"].endswith("Z")

    assert segunda["totalVotos"] == 9
    assert segunda["votos"]["aguilas-doradas"] == 4
    assert segunda["votos"]["tigres-esmeralda"] == 5
    assert segunda["votos"]["jaguares-azules"] == 0
    assert len(segunda["votos"]) == 8


def test_corte_ignora_grupos_con_cero_y_guarda_solo_positivos(app, client):
    respuesta = client.post(
        "/api/cortes",
        json={
            "votos": {
                "aguilas-doradas": 2,
                "jaguares-azules": 0,
                "lobos-plateados": 1,
            }
        },
    )
    assert respuesta.status_code == 201
    with app.app_context():
        filas = db.session.query(Voto).all()
        assert {fila.grupo_id for fila in filas} == {"aguilas-doradas", "lobos-plateados"}
        assert all(fila.cantidad > 0 for fila in filas)
