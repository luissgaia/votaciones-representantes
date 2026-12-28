import json

import boto3

from app.ws_aws import PublicadorAws, derivar_endpoint_gestion


class ClienteGestionFalso:
    def __init__(self):
        self.enviados: list[tuple[str, bytes]] = []

    def post_to_connection(self, ConnectionId, Data):  # noqa: N803
        self.enviados.append((ConnectionId, Data))


def test_derivar_endpoint_gestion():
    assert (
        derivar_endpoint_gestion(
            "wss://abc123.execute-api.us-east-1.amazonaws.com/test"
        )
        == "https://abc123.execute-api.us-east-1.amazonaws.com/test"
    )
    assert derivar_endpoint_gestion("") == ""


def test_publicador_aws_difunde_solo_conexiones_de_la_eleccion(app):
    tabla = "VotacionesConexionesTest"
    dynamo = boto3.resource(
        "dynamodb",
        region_name="us-east-1",
        aws_access_key_id="testing",
        aws_secret_access_key="testing",
    )
    conexiones = dynamo.create_table(
        TableName=tabla,
        KeySchema=[
            {"AttributeName": "idEleccion", "KeyType": "HASH"},
            {"AttributeName": "connectionId", "KeyType": "RANGE"},
        ],
        AttributeDefinitions=[
            {"AttributeName": "idEleccion", "AttributeType": "S"},
            {"AttributeName": "connectionId", "AttributeType": "S"},
        ],
        BillingMode="PAY_PER_REQUEST",
    )
    tabla_recurso = conexiones
    tabla_recurso.put_item(
        Item={
            "idEleccion": "representantes-estudiantiles",
            "connectionId": "conn-1",
        }
    )
    tabla_recurso.put_item(
        Item={
            "idEleccion": "representantes-estudiantiles",
            "connectionId": "conn-2",
        }
    )
    tabla_recurso.put_item(
        Item={"idEleccion": "otra-eleccion", "connectionId": "conn-otra"}
    )

    config = {
        "AWS_REGION": "us-east-1",
        "AWS_ACCESS_KEY_ID": "testing",
        "AWS_SECRET_ACCESS_KEY": "testing",
        "DYNAMODB_ENDPOINT": "",
        "DYNAMODB_WS_CONNECTIONS_TABLE": tabla,
        "WEBSOCKET_URL": "wss://api.execute-api.us-east-1.amazonaws.com/test",
        "WEBSOCKET_MANAGEMENT_ENDPOINT": "",
    }
    publicador = PublicadorAws(config)
    falso = ClienteGestionFalso()
    publicador._cliente_gestion = falso

    payload = {"idEleccion": "representantes-estudiantiles", "totalVotos": 12}
    entregados = publicador.difundir("representantes-estudiantiles", payload)

    assert entregados == 2
    assert sorted(cid for cid, _ in falso.enviados) == ["conn-1", "conn-2"]
    for _, data in falso.enviados:
        assert json.loads(data.decode("utf-8")) == payload
    assert publicador.endpoint_gestion == (
        "https://api.execute-api.us-east-1.amazonaws.com/test"
    )
