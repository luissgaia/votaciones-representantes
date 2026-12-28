import os


def _lista_env(nombre: str, por_defecto: str) -> list[str]:
    return [valor.strip() for valor in os.getenv(nombre, por_defecto).split(",") if valor.strip()]


class Config:
    """Configuración del backend.

    En local, PostgreSQL (contenedor ``rds-local``) hace las veces de RDS y
    DynamoDB Local hace las veces de DynamoDB. En AWS solo cambian las
    variables de entorno: ``DATABASE_URL`` apunta a la instancia RDS real y
    ``DYNAMODB_ENDPOINT`` se deja vacío para usar el endpoint de la región.
    """

    # --- RDS (PostgreSQL) ---
    DATABASE_URL = os.getenv(
        "DATABASE_URL",
        "postgresql+psycopg://elecciones:elecciones_local@localhost:55432/elecciones_estudiantiles",
    )
    SQLALCHEMY_DATABASE_URI = DATABASE_URL
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {"pool_pre_ping": True}

    # --- DynamoDB ---
    DYNAMODB_ENDPOINT = os.getenv("DYNAMODB_ENDPOINT", "http://localhost:8001")
    DYNAMODB_TABLE = os.getenv("DYNAMODB_TABLE", "VotacionesTotales")
    # Tabla de conexiones del WebSocket en AWS (pk idEleccion, sk connectionId).
    DYNAMODB_WS_CONNECTIONS_TABLE = os.getenv(
        "DYNAMODB_WS_CONNECTIONS_TABLE", "VotacionesConexionesTest"
    )
    AWS_REGION = os.getenv("AWS_REGION", "us-east-1")
    AWS_ACCESS_KEY_ID = os.getenv("AWS_ACCESS_KEY_ID", "local")
    AWS_SECRET_ACCESS_KEY = os.getenv("AWS_SECRET_ACCESS_KEY", "local")
    AWS_SESSION_TOKEN = os.getenv("AWS_SESSION_TOKEN") or None

    # --- Elección única y canal en vivo ---
    ID_ELECCION = os.getenv("ID_ELECCION", "representantes-estudiantiles")
    CANAL_MODE = os.getenv("CANAL_MODE", "local")
    WEBSOCKET_URL = os.getenv("WEBSOCKET_URL", "ws://localhost:5001/ws")
    # Endpoint https de Api Gateway Management API para publicar en modo aws.
    # Si se omite, se deriva cambiando wss:// por https:// en WEBSOCKET_URL.
    WEBSOCKET_MANAGEMENT_ENDPOINT = os.getenv("WEBSOCKET_MANAGEMENT_ENDPOINT", "")

    # --- Límites de captura ---
    # Cada corte (urna) admite hasta 100 votos y se pueden registrar hasta 20.
    MAX_CORTES = int(os.getenv("MAX_CORTES", "20"))
    MAX_VOTOS_POR_CORTE = int(os.getenv("MAX_VOTOS_POR_CORTE", "100"))

    # --- HTTP ---
    CORS_ORIGINS = _lista_env("CORS_ORIGINS", "http://localhost:5173,http://localhost:5174")
    JSON_AS_ASCII = False
