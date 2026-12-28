import threading
from datetime import datetime, timezone

from flask import current_app
from sqlalchemy import func

from .extensions import db
from .models import Corte, Voto, iso_utc
from .seed import listar_grupos


class SolicitudInvalida(ValueError):
    """Error de validación del cuerpo de una petición (HTTP 400)."""


# Un solo proceso Flask atiende los cortes en local; el lock evita que dos
# cortes simultáneos calculen totales parciales antes de escribir en Dynamo.
_LOCK_CORTES = threading.Lock()


def votos_validos_por_grupo(datos: object) -> dict[str, int]:
    """Valida ``{"votos": {grupoId: cantidad}}`` y devuelve solo cantidades > 0."""
    if not isinstance(datos, dict):
        raise SolicitudInvalida("El cuerpo debe ser un objeto JSON con la propiedad 'votos'.")

    votos_entrada = datos.get("votos")
    if not isinstance(votos_entrada, dict) or not votos_entrada:
        raise SolicitudInvalida("Envía 'votos' con al menos un grupo y su cantidad.")

    grupos_validos = {grupo.id for grupo in listar_grupos()}
    limpio: dict[str, int] = {}

    for grupo_id, cantidad in votos_entrada.items():
        if grupo_id not in grupos_validos:
            raise SolicitudInvalida(f"Grupo desconocido: {grupo_id}.")
        if isinstance(cantidad, bool) or not isinstance(cantidad, int):
            raise SolicitudInvalida(f"La cantidad de '{grupo_id}' debe ser un número entero.")
        if cantidad < 0:
            raise SolicitudInvalida(f"La cantidad de '{grupo_id}' no puede ser negativa.")
        if cantidad > 100_000:
            raise SolicitudInvalida(f"La cantidad de '{grupo_id}' excede el máximo permitido por corte.")
        if cantidad > 0:
            limpio[grupo_id] = cantidad

    if not limpio:
        raise SolicitudInvalida("El corte debe registrar al menos un voto.")

    max_votos = current_app.config["MAX_VOTOS_POR_CORTE"]
    total_corte = sum(limpio.values())
    if total_corte > max_votos:
        raise SolicitudInvalida(
            f"Cada urna admite como máximo {max_votos} votos; "
            f"este corte intenta registrar {total_corte}."
        )

    return limpio


def registrar_corte(datos: object) -> tuple[dict, dict]:
    """Guarda el corte en RDS, suma los votos, actualiza Dynamo y difunde por WS.

    Devuelve ``(snapshot_dynamo, corte)``. El snapshot es exactamente el mismo
    registro que se difunde por WebSocket y el que expone ``/api/resultados/vivo``.
    """
    votos_corte = votos_validos_por_grupo(datos)
    total_grupos = {grupo.id: grupo for grupo in listar_grupos()}

    app = current_app._get_current_object()
    repo = app.extensions["dynamo_repo"]
    publicador = app.extensions["ws_publisher"]
    id_eleccion = app.config["ID_ELECCION"]
    max_cortes = app.config["MAX_CORTES"]

    total_corte = sum(votos_corte.values())

    with _LOCK_CORTES:
        urnas_registradas = int(db.session.query(func.count(Corte.id)).scalar() or 0)
        if urnas_registradas >= max_cortes:
            raise SolicitudInvalida(
                f"Se alcanzó el máximo de {max_cortes} urnas registradas."
            )

        try:
            corte = Corte(total_votos=total_corte)
            db.session.add(corte)
            db.session.flush()

            for grupo_id, cantidad in votos_corte.items():
                db.session.add(
                    Voto(corte_id=corte.id, grupo_id=grupo_id, cantidad=cantidad)
                )
            db.session.commit()
        except Exception:
            db.session.rollback()
            raise

        corte_id = corte.id
        corte_creado_en = iso_utc(corte.creado_en)

        # Aquí se SUMAN los votos registrados en RDS antes de pasar a Dynamo.
        sumas = dict(
            db.session.query(Voto.grupo_id, func.coalesce(func.sum(Voto.cantidad), 0))
            .group_by(Voto.grupo_id)
            .all()
        )
        no_cortes = int(db.session.query(func.count(Corte.id)).scalar() or 0)

        votos_totales = {
            grupo_id: int(sumas.get(grupo_id, 0)) for grupo_id in total_grupos
        }
        total_votos = sum(votos_totales.values())
        actualizado_en = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

        snapshot = repo.guardar_totales(
            votos=votos_totales,
            total_votos=total_votos,
            no_cortes=no_cortes,
            actualizado_en=actualizado_en,
        )

    publicador.difundir(id_eleccion, snapshot)

    corte_resumen = {
        "id": corte_id,
        "totalVotos": total_corte,
        "creadoEn": corte_creado_en,
    }
    return snapshot, corte_resumen


def obtener_snapshot_actual() -> dict:
    app = current_app._get_current_object()
    repo = app.extensions["dynamo_repo"]
    grupos_ids = [grupo.id for grupo in listar_grupos()]
    from .dynamo import snapshot_vacio

    return repo.obtener_totales(grupos_ids) or snapshot_vacio(
        app.config["ID_ELECCION"], grupos_ids
    )


def listar_urnas_detalle() -> dict:
    """Detalle de votos por grupo en cada urna (corte), leído de RDS.

    Devuelve todas las urnas en orden ascendente de número, con los 8 grupos
    presentes (incluidos los que recibieron 0 votos en esa urna).
    """
    app = current_app._get_current_object()
    grupos_ids = [grupo.id for grupo in listar_grupos()]

    cortes = db.session.query(Corte).order_by(Corte.id.asc()).all()
    votos_por_corte: dict[int, dict[str, int]] = {corte.id: {} for corte in cortes}
    if cortes:
        filas = (
            db.session.query(Voto.corte_id, Voto.grupo_id, func.sum(Voto.cantidad))
            .group_by(Voto.corte_id, Voto.grupo_id)
            .all()
        )
        for corte_id, grupo_id, cantidad in filas:
            if corte_id in votos_por_corte:
                votos_por_corte[corte_id][grupo_id] = int(cantidad or 0)

    urnas = []
    for corte in cortes:
        votos = {
            grupo_id: votos_por_corte[corte.id].get(grupo_id, 0)
            for grupo_id in grupos_ids
        }
        urnas.append(
            {
                "id": corte.id,
                "creadoEn": iso_utc(corte.creado_en),
                "totalVotos": sum(votos.values()),
                "votos": votos,
            }
        )

    return {
        "urnas": urnas,
        "totalUrnas": len(urnas),
        "maxUrnas": app.config["MAX_CORTES"],
        "maxVotosPorUrna": app.config["MAX_VOTOS_POR_CORTE"],
    }
