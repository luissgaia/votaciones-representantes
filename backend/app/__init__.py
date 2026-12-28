import logging
import time

from flask import Flask
from flask_cors import CORS
from flask_sock import Sock

from .config import Config
from .dynamo import DynamoRepo
from .extensions import db
from .seed import sembrar_grupos
from .ws import CanalHub
from .ws_aws import PublicadorAws, PublicadorLocal

logger = logging.getLogger(__name__)


def _esperar_rds(app: Flask, intentos: int = 30, espera: float = 2.0) -> None:
    for intento in range(1, intentos + 1):
        try:
            with app.app_context():
                db.create_all()
                sembrar_grupos()
            return
        except Exception as error:  # pragma: no cover - depende del arranque de Docker
            if intento == intentos:
                raise RuntimeError("RDS local no respondió a tiempo") from error
            app.logger.warning(
                "RDS no disponible (intento %s/%s): %s", intento, intentos, error
            )
            time.sleep(espera)


def _esperar_dynamo(app: Flask, repo: DynamoRepo, intentos: int = 30, espera: float = 2.0) -> None:
    for intento in range(1, intentos + 1):
        try:
            repo.asegurar_tabla()
            return
        except Exception as error:  # pragma: no cover - depende del arranque de Docker
            if intento == intentos:
                raise RuntimeError("DynamoDB local no respondió a tiempo") from error
            app.logger.warning(
                "DynamoDB no disponible (intento %s/%s): %s", intento, intentos, error
            )
            time.sleep(espera)


def create_app(config_overrides: dict | None = None, init_infra: bool = True) -> Flask:
    app = Flask(__name__)
    app.config.from_object(Config)
    if config_overrides:
        app.config.update(config_overrides)
    app.json.ensure_ascii = False

    CORS(app, resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}})
    # Flask-Sock 1.x rechaza con 401 un WebSocket cuyo Origin no esté permitido
    # (el navegador siempre manda Origin). Se alinean con los orígenes CORS.
    app.config["SOCK_SERVER_OPTIONS"] = {
        "cors_allowed_origins": app.config["CORS_ORIGINS"],
        "ping_interval": 25,
    }
    db.init_app(app)

    hub = CanalHub()
    repo = DynamoRepo(app.config)
    app.extensions["canal_hub"] = hub
    app.extensions["dynamo_repo"] = repo
    if str(app.config.get("CANAL_MODE", "local")).lower() == "aws":
        app.extensions["ws_publisher"] = PublicadorAws(app.config)
    else:
        app.extensions["ws_publisher"] = PublicadorLocal(hub)

    sock = Sock(app)

    from .routes import api_bp, register_ws

    app.register_blueprint(api_bp)
    register_ws(sock, app)

    if init_infra:
        _esperar_rds(app)
        _esperar_dynamo(app, repo)

    return app
