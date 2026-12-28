from decimal import Decimal

from botocore.exceptions import ClientError

from .aws_clients import kwargs_cliente_boto3


def _a_decimal(valor: int) -> Decimal:
    return Decimal(str(int(valor)))


class DynamoRepo:
    """Acceso a la tabla DynamoDB que guarda SOLO los totales de la elección.

    Un único elemento por elección (``idEleccion``), con los votos acumulados
    por grupo. El detalle por corte y los votos individuales viven en RDS.
    """

    def __init__(self, config):
        self.tabla = config["DYNAMODB_TABLE"]
        self.id_eleccion = config["ID_ELECCION"]
        self.endpoint_url = config.get("DYNAMODB_ENDPOINT") or None

        import boto3

        kwargs = kwargs_cliente_boto3(
            config, local=bool(self.endpoint_url), endpoint_url=self.endpoint_url
        )
        self._resource = boto3.resource("dynamodb", **kwargs)
        self._client = self._resource.meta.client
        self._table = self._resource.Table(self.tabla)

    def asegurar_tabla(self) -> None:
        """Crea la tabla si no existe (DynamoDB Local arranca vacío)."""
        try:
            self._client.describe_table(TableName=self.tabla)
            return
        except ClientError as error:
            codigo = error.response.get("Error", {}).get("Code")
            if codigo != "ResourceNotFoundException":
                raise

        self._client.create_table(
            TableName=self.tabla,
            KeySchema=[{"AttributeName": "idEleccion", "KeyType": "HASH"}],
            AttributeDefinitions=[{"AttributeName": "idEleccion", "AttributeType": "S"}],
            BillingMode="PAY_PER_REQUEST",
        )
        self._client.get_waiter("table_exists").wait(TableName=self.tabla)

    def guardar_totales(
        self,
        votos: dict[str, int],
        total_votos: int,
        no_cortes: int,
        actualizado_en: str,
    ) -> dict:
        """Sobrescribe el elemento único con los totales sumados desde RDS."""
        item = {
            "idEleccion": self.id_eleccion,
            "tipoEleccion": self.id_eleccion,
            "votos": {grupo_id: _a_decimal(votos) for grupo_id, votos in votos.items()},
            "totalVotos": _a_decimal(total_votos),
            "noCortes": _a_decimal(no_cortes),
            "actualizadoEn": actualizado_en,
        }
        self._table.put_item(Item=item)
        return self._normalizar(item)

    def obtener_totales(self, grupos_ids: list[str]) -> dict | None:
        respuesta = self._table.get_item(Key={"idEleccion": self.id_eleccion})
        item = respuesta.get("Item")
        if not item:
            return None

        votos_crudos = item.get("votos") or {}
        votos = {
            grupo_id: int(votos_crudos.get(grupo_id, 0))
            for grupo_id in grupos_ids
        }
        return {
            "idEleccion": item.get("idEleccion", self.id_eleccion),
            "tipoEleccion": item.get("tipoEleccion", self.id_eleccion),
            "votos": votos,
            "totalVotos": int(item.get("totalVotos", sum(votos.values()))),
            "noCortes": int(item.get("noCortes", 0)),
            "actualizadoEn": item.get("actualizadoEn"),
        }

    @staticmethod
    def _normalizar(item: dict) -> dict:
        """Mismo formato que ``obtener_totales`` para responder y difundir."""
        return {
            "idEleccion": item["idEleccion"],
            "tipoEleccion": item["tipoEleccion"],
            "votos": {grupo_id: int(valor) for grupo_id, valor in item["votos"].items()},
            "totalVotos": int(item["totalVotos"]),
            "noCortes": int(item["noCortes"]),
            "actualizadoEn": item["actualizadoEn"],
        }


def snapshot_vacio(id_eleccion: str, grupos_ids: list[str]) -> dict:
    return {
        "idEleccion": id_eleccion,
        "tipoEleccion": id_eleccion,
        "votos": {grupo_id: 0 for grupo_id in grupos_ids},
        "totalVotos": 0,
        "noCortes": 0,
        "actualizadoEn": None,
    }
