from .extensions import db
from .models import Grupo

# 8 grupos con nombre y color asignados.
GRUPOS_SEMILLA: list[dict[str, str]] = [
    {"id": "aguilas-doradas", "nombre": "Águilas Doradas", "color": "#F59E0B"},
    {"id": "jaguares-azules", "nombre": "Jaguares Azules", "color": "#2563EB"},
    {"id": "lobos-plateados", "nombre": "Lobos Plateados", "color": "#64748B"},
    {"id": "halcones-rojos", "nombre": "Halcones Rojos", "color": "#DC2626"},
    {"id": "panteras-negras", "nombre": "Panteras Negras", "color": "#1E293B"},
    {"id": "tigres-esmeralda", "nombre": "Tigres Esmeralda", "color": "#059669"},
    {"id": "condores-violeta", "nombre": "Cóndores Violeta", "color": "#7C3AED"},
    {"id": "delfines-turquesa", "nombre": "Delfines Turquesa", "color": "#0891B2"},
]


def sembrar_grupos() -> None:
    """Inserta los 8 grupos solo si la tabla está vacía (idempotente)."""
    if db.session.query(Grupo).first() is not None:
        return
    for orden, grupo in enumerate(GRUPOS_SEMILLA):
        db.session.add(Grupo(orden=orden, **grupo))
    db.session.commit()


def listar_grupos() -> list[Grupo]:
    return db.session.query(Grupo).order_by(Grupo.orden).all()
