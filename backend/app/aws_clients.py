"""Construcción de clientes boto3 para modo local (DynamoDB Local) y AWS real.

En local se usan credenciales ficticias y el endpoint de DynamoDB Local.
En AWS se usa la cadena de credenciales estándar (variables de entorno o
perfil configurado, p. ej. ``AWS_PROFILE``) salvo que se pasen llaves
explícitas distintas de las de local.
"""


def kwargs_cliente_boto3(config, *, local: bool = False, endpoint_url: str | None = None) -> dict:
    kwargs: dict = {"region_name": config["AWS_REGION"]}
    if endpoint_url:
        kwargs["endpoint_url"] = endpoint_url

    access_key = config.get("AWS_ACCESS_KEY_ID") or ""
    secret_key = config.get("AWS_SECRET_ACCESS_KEY") or ""
    session_token = config.get("AWS_SESSION_TOKEN") or None

    if local or (access_key and access_key != "local"):
        kwargs["aws_access_key_id"] = access_key or "local"
        kwargs["aws_secret_access_key"] = secret_key or "local"
        if session_token:
            kwargs["aws_session_token"] = session_token
    return kwargs


def crear_recurso_dynamodb(config, endpoint_url: str | None = None):
    kwargs = kwargs_cliente_boto3(
        config, local=bool(endpoint_url), endpoint_url=endpoint_url
    )
    return __import__("boto3").resource("dynamodb", **kwargs)


def crear_cliente_boto3(
    service_name: str,
    config,
    endpoint_url: str | None = None,
    *,
    local: bool = False,
):
    """Crea un cliente boto3.

    ``local`` debe ser True solo para endpoints locales (p. ej. DynamoDB Local);
    para API Gateway Management API el endpoint es HTTPS de AWS aunque se pase
    ``endpoint_url`` explícito, así que se deja en False y se usa la cadena de
    credenciales estándar (perfil/variables de entorno).
    """
    kwargs = kwargs_cliente_boto3(
        config, local=local, endpoint_url=endpoint_url
    )
    return __import__("boto3").client(service_name, **kwargs)
