"""Publicadores del canal en vivo: hub local o API Gateway WebSocket en AWS."""

import json
import logging

from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError

from .aws_clients import crear_cliente_boto3, crear_recurso_dynamodb

logger = logging.getLogger(__name__)


class PublicadorLocal:
    """Modo local: difunde a los sockets conectados al hub en memoria."""

    def __init__(self, hub):
        self.hub = hub

    def difundir(self, clave: str, payload: dict) -> int:
        return self.hub.difundir(clave, payload)


def derivar_endpoint_gestion(url_ws: str) -> str:
    if not url_ws:
        return ""
    url = url_ws.rstrip("/")
    if url.startswith("wss://"):
        return "https://" + url[len("wss://") :]
    if url.startswith("ws://"):
        return "http://" + url[len("ws://") :]
    return url


class PublicadorAws:
    """Modo aws: publica con Api Gateway Management API en las conexiones.

    Las conexiones abiertas viven en DynamoDB (pk ``idEleccion``, sk
    ``connectionId``); el mismo connectionId que atiende la Lambda de
    ``$connect``/``$disconnect`` del API Gateway WebSocket.
    """

    def __init__(self, config):
        self.config = dict(config)
        self.tabla_nombre = config["DYNAMODB_WS_CONNECTIONS_TABLE"]
        self.endpoint_gestion = (
            config.get("WEBSOCKET_MANAGEMENT_ENDPOINT")
            or derivar_endpoint_gestion(config.get("WEBSOCKET_URL", ""))
        )
        endpoint_dynamo = config.get("DYNAMODB_ENDPOINT") or None
        self._recurso_dynamo = crear_recurso_dynamodb(
            config, endpoint_url=endpoint_dynamo
        )
        self._tabla = self._recurso_dynamo.Table(self.tabla_nombre)
        self._cliente_gestion = None

    def _gestion(self):
        if self._cliente_gestion is None:
            self._cliente_gestion = crear_cliente_boto3(
                "apigatewaymanagementapi",
                self.config,
                endpoint_url=self.endpoint_gestion,
            )
        return self._cliente_gestion

    def _conexiones(self, clave: str) -> list[str]:
        respuesta = self._tabla.query(
            KeyConditionExpression=Key("idEleccion").eq(clave),
            ProjectionExpression="connectionId",
            ConsistentRead=True,
        )
        return [
            item["connectionId"]
            for item in respuesta.get("Items", [])
            if item.get("connectionId")
        ]

    def _eliminar_conexion(self, clave: str, connection_id: str) -> None:
        try:
            self._tabla.delete_item(
                Key={"idEleccion": clave, "connectionId": connection_id}
            )
        except Exception:
            logger.warning(
                "No se pudo limpiar la conexión WebSocket %s", connection_id, exc_info=True
            )

    def difundir(self, clave: str, payload: dict) -> int:
        if not self.endpoint_gestion:
            logger.warning(
                "WEBSOCKET_MANAGEMENT_ENDPOINT vacío; no se difunde en AWS."
            )
            return 0

        try:
            conexiones = self._conexiones(clave)
        except Exception:
            logger.exception("No se pudieron consultar las conexiones WebSocket")
            return 0

        if not conexiones:
            return 0

        mensaje = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        entregados = 0
        for connection_id in conexiones:
            try:
                self._gestion().post_to_connection(
                    ConnectionId=connection_id, Data=mensaje
                )
                entregados += 1
            except ClientError as error:
                codigo = error.response.get("Error", {}).get("Code", "")
                if codigo in ("GoneException", "410"):
                    self._eliminar_conexion(clave, connection_id)
                else:
                    logger.warning(
                        "No se pudo enviar el snapshot a %s (%s)",
                        connection_id,
                        codigo or error,
                    )
            except Exception:
                logger.warning(
                    "No se pudo enviar el snapshot a %s", connection_id, exc_info=True
                )
        return entregados
