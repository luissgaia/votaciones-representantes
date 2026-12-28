import json

from flask import Blueprint, current_app, jsonify, request
from simple_websocket import ConnectionClosed

from .seed import listar_grupos
from .services import (
    SolicitudInvalida,
    listar_urnas_detalle,
    obtener_snapshot_actual,
    registrar_corte,
)

api_bp = Blueprint("api", __name__, url_prefix="/api")


@api_bp.get("/salud")
def salud():
    return jsonify({"ok": True, "idEleccion": current_app.config["ID_ELECCION"]})


@api_bp.get("/grupos")
def grupos():
    return jsonify({"grupos": [grupo.to_dict() for grupo in listar_grupos()]})


@api_bp.get("/config/canal-en-vivo")
def config_canal_en_vivo():
    """Igual que el proyecto original: el frontend recibe modo y URL del socket."""
    app = current_app
    return jsonify(
        {
            "mode": app.config["CANAL_MODE"],
            "webSocketUrl": app.config["WEBSOCKET_URL"],
            "idEleccion": app.config["ID_ELECCION"],
            "maxCortes": app.config["MAX_CORTES"],
            "maxVotosPorCorte": app.config["MAX_VOTOS_POR_CORTE"],
        }
    )


@api_bp.get("/resultados/vivo")
def resultados_vivo():
    return jsonify(obtener_snapshot_actual())


@api_bp.get("/urnas")
def urnas_detalle():
    """Votos por grupo de cada urna (corte), consultados desde RDS."""
    return jsonify(listar_urnas_detalle())


@api_bp.post("/cortes")
def crear_corte():
    datos = request.get_json(silent=True)
    try:
        snapshot, corte = registrar_corte(datos)
    except SolicitudInvalida as error:
        return jsonify({"error": str(error)}), 400
    except Exception:
        current_app.logger.exception("No se pudo registrar el corte")
        return (
            jsonify(
                {
                    "error": "No se pudo registrar el corte. "
                    "Revisa la conexión con RDS y DynamoDB."
                }
            ),
            503,
        )

    return jsonify({"resultado": snapshot, "corte": corte}), 201


def register_ws(sock, app) -> None:
    """Canal WebSocket plano: el navegador escucha y el backend hace el upstream."""

    @sock.route("/ws")
    def canal_en_vivo(ws):
        hub = app.extensions["canal_hub"]
        id_eleccion_esperada = app.config["ID_ELECCION"]
        id_eleccion = request.args.get("idEleccion", id_eleccion_esperada)

        if id_eleccion != id_eleccion_esperada:
            ws.close(4404)
            return

        cliente = hub.registrar(id_eleccion, ws)
        try:
            with app.app_context():
                snapshot = obtener_snapshot_actual()
            hub.enviar_a(cliente, json.dumps(snapshot, ensure_ascii=False))

            # El cliente no envía mensajes: solo se mantiene la conexión viva
            # hasta que se cierra o vence el timeout de lectura.
            while True:
                ws.receive(timeout=30)
        except ConnectionClosed:
            pass
        except Exception:
            app.logger.warning("Conexión WebSocket cerrada de forma inesperada", exc_info=True)
        finally:
            hub.quitar(id_eleccion, cliente)
