from datetime import datetime, timezone

from .extensions import db


def ahora_utc() -> datetime:
    return datetime.now(timezone.utc)


def iso_utc(valor: datetime | None) -> str | None:
    """Serializa una fecha como ISO-8601 UTC terminada en Z (SQLite pierde la zona)."""
    if valor is None:
        return None
    if valor.tzinfo is None:
        valor = valor.replace(tzinfo=timezone.utc)
    return valor.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


class Grupo(db.Model):
    __tablename__ = "grupos"

    id = db.Column(db.String(64), primary_key=True)
    nombre = db.Column(db.String(100), nullable=False, unique=True)
    color = db.Column(db.String(7), nullable=False)
    orden = db.Column(db.Integer, nullable=False, default=0)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "nombre": self.nombre,
            "color": self.color,
            "orden": self.orden,
        }


class Corte(db.Model):
    """Un corte agrupa los votos capturados cuando varios alumnos ya votaron."""

    __tablename__ = "cortes"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    creado_en = db.Column(db.DateTime(timezone=True), nullable=False, default=ahora_utc)
    total_votos = db.Column(db.Integer, nullable=False)


class Voto(db.Model):
    """Votos de un grupo dentro de un corte. El total vive en RDS, no en Dynamo."""

    __tablename__ = "votos"
    __table_args__ = (
        db.CheckConstraint("cantidad > 0", name="ck_votos_cantidad_positiva"),
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    corte_id = db.Column(
        db.Integer,
        db.ForeignKey("cortes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    grupo_id = db.Column(
        db.String(64),
        db.ForeignKey("grupos.id"),
        nullable=False,
        index=True,
    )
    cantidad = db.Column(db.Integer, nullable=False)
