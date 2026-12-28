import os

from app import create_app

app = create_app()

if __name__ == "__main__":
    # threaded=True es necesario para que Flask-Sock atienda cada WebSocket
    # mientras el servidor sigue respondiendo las peticiones HTTP.
    app.run(
        host="0.0.0.0",
        port=int(os.getenv("PORT", "5000")),
        threaded=True,
        use_reloader=False,
    )
