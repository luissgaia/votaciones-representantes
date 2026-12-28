import json
import threading
from typing import Any


class ClienteWS:
    def __init__(self, ws: Any):
        self.ws = ws
        self.lock = threading.Lock()


class CanalHub:
    """Suscripciones WebSocket en memoria, agrupadas por ``idEleccion``.

    El backend hace el upstream: tras guardar totales en Dynamo llama a
    ``difundir`` y el hub reenvía el mensaje a los navegadores suscritos.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._suscripciones: dict[str, set[ClienteWS]] = {}

    def registrar(self, clave: str, ws: Any) -> ClienteWS:
        cliente = ClienteWS(ws)
        with self._lock:
            self._suscripciones.setdefault(clave, set()).add(cliente)
        return cliente

    def quitar(self, clave: str, cliente: ClienteWS) -> None:
        with self._lock:
            conjunto = self._suscripciones.get(clave)
            if not conjunto:
                return
            conjunto.discard(cliente)
            if not conjunto:
                self._suscripciones.pop(clave, None)

    def enviar_a(self, cliente: ClienteWS, mensaje: str) -> bool:
        try:
            with cliente.lock:
                cliente.ws.send(mensaje)
            return True
        except Exception:
            return False

    def difundir(self, clave: str, payload: dict) -> int:
        """Envía el snapshot a todos los suscriptores de la elección."""
        mensaje = json.dumps(payload, ensure_ascii=False)
        with self._lock:
            destinatarios = list(self._suscripciones.get(clave, set()))

        entregados = 0
        caidos: list[ClienteWS] = []
        for cliente in destinatarios:
            if self.enviar_a(cliente, mensaje):
                entregados += 1
            else:
                caidos.append(cliente)

        if caidos:
            with self._lock:
                conjunto = self._suscripciones.get(clave)
                if conjunto:
                    for cliente in caidos:
                        conjunto.discard(cliente)
        return entregados

    def total_suscriptores(self, clave: str) -> int:
        with self._lock:
            return len(self._suscripciones.get(clave, set()))
