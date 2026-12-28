import pytest
from moto import mock_aws

from app import create_app
from app.extensions import db
from app.seed import sembrar_grupos


@pytest.fixture
def app():
    with mock_aws():
        app = create_app(
            {
                "TESTING": True,
                "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
                "SQLALCHEMY_ENGINE_OPTIONS": {},
                "DYNAMODB_ENDPOINT": "",
                "DYNAMODB_TABLE": "VotacionesTotalesTest",
                "AWS_REGION": "us-east-1",
                "AWS_ACCESS_KEY_ID": "testing",
                "AWS_SECRET_ACCESS_KEY": "testing",
                "ID_ELECCION": "representantes-estudiantiles",
                "WEBSOCKET_URL": "ws://localhost:5001/ws",
                "CANAL_MODE": "local",
                "CORS_ORIGINS": ["http://localhost:5174"],
            },
            init_infra=False,
        )
        with app.app_context():
            db.create_all()
            sembrar_grupos()
            app.extensions["dynamo_repo"].asegurar_tabla()
        yield app
        with app.app_context():
            db.session.remove()
            db.drop_all()


@pytest.fixture
def client(app):
    return app.test_client()
