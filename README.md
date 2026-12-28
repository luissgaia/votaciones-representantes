# Votaciones Representantes Estudiantiles · versión minificada en vivo

Versión compacta de la **gráfica en vivo** del proyecto original, con su propio
entorno local exclusivo: **RDS (PostgreSQL) + DynamoDB Local + Flask + React +
WebSocket**. No hay login y hay una sola elección: `representantes-estudiantiles`.

- **RDS** guarda el detalle: grupos, cortes (urnas) y los votos capturados por urna.
- **DynamoDB** guarda **solo los totales** de la elección en un único elemento.
- Cada **corte es una urna**: máximo **20 urnas** y **100 votos por urna**
  (2,000 votos en total). Los límites se validan en el frontend y en el backend.
- Al registrar un corte (urna), el backend **suma los votos en RDS**, escribe el
  total en Dynamo y **difunde el snapshot por WebSocket** (el upstream lo hace
  el backend).
- El frontend carga la configuración del canal, se suscribe al WebSocket y se
  actualiza en vivo; además permite ver los resultados como **tabla** ordenada
  por votos ascendente, votos descendente o nombre A-Z.
- La app inicia en una **pantalla informativa** desde la que se navega por
  botones a **Registrar votos**, **Resultados** o **Ver votos por urna**. Todas
  las pantallas muestran el nombre placeholder de la universidad:
  **Universidad Tecnológica de Valle Verde** (`src/constants.ts`).

## Capturas de las pantallas

| Pantalla inicial | Resultados en vivo (gráfica) |
|---|---|
| ![Pantalla inicial](docs/captura-inicio.png) | ![Resultados en vivo](docs/captura-resultados.png) |

| Resultados en tabla | Votos por urna |
|---|---|
| ![Resultados en tabla](docs/captura-tabla.png) | ![Votos por urna](docs/captura-urnas.png) |

| Registrar votos | Validación: máximo 100 votos por urna |
|---|---|
| ![Registrar votos](docs/captura-formulario.png) | ![Validación de votos por urna](docs/captura-excedido.png) |

| Urna registrada | Límite de 20 urnas |
|---|---|
| ![Urna registrada](docs/captura-exito.png) | ![Límite de urnas alcanzado](docs/captura-limite.png) |

## Arranque rápido (todo en Docker)

```bash
cd votaciones-representantes
docker compose up --build -d
```

| Servicio | Contenedor | URL local | Uso |
|---|---|---|---|
| Frontend | `votaciones-frontend` | http://localhost:5174 | React + Vite |
| Backend | `votaciones-backend` | http://localhost:5001 | Flask + WebSocket |
| RDS local | `votaciones-rds-local` | `localhost:55432` | PostgreSQL 16 (equivalente local de RDS) |
| Dynamo local | `votaciones-dynamo-local` | `localhost:8001` | DynamoDB Local |

Abre **http://localhost:5174**. Para detener: `docker compose down`. Para
reiniciar los datos desde cero (borra el volumen de RDS y la tabla en memoria de
Dynamo): `docker compose down -v && docker compose up --build -d`.

> Los contenedores, puertos, volúmenes y la tabla `VotacionesTotales` son
> exclusivos de este proyecto. Las credenciales del compose son de demostración
> local; no las uses en AWS.

## Los 8 grupos

Semilla en `backend/app/seed.py` y `db/init.sql`:

| # | id | Nombre | Color |
|---|---|---|---|
| 1 | `aguilas-doradas` | Águilas Doradas | `#F59E0B` |
| 2 | `jaguares-azules` | Jaguares Azules | `#2563EB` |
| 3 | `lobos-plateados` | Lobos Plateados | `#64748B` |
| 4 | `halcones-rojos` | Halcones Rojos | `#DC2626` |
| 5 | `panteras-negras` | Panteras Negras | `#1E293B` |
| 6 | `tigres-esmeralda` | Tigres Esmeralda | `#059669` |
| 7 | `condores-violeta` | Cóndores Violeta | `#7C3AED` |
| 8 | `delfines-turquesa` | Delfines Turquesa | `#0891B2` |

Los nombres y colores viven en RDS (`grupos`); Dynamo solo contiene los totales
por `id` de grupo.

## Arquitectura y flujo

```mermaid
flowchart LR
    F["React Vite :5174"] -->|"GET /api/grupos, /api/resultados/vivo"| B["Flask :5001"]
    B -->|"INSERT corte + votos"| R["RDS local - PostgreSQL :55432"]
    R -->|"SUM(votos) por grupo"| B
    B -->|"put_item solo totales"| D["DynamoDB Local - VotacionesTotales :8001"]
    F -->|"POST /api/cortes"| B
    B -->|"difunde snapshot"| H["Hub WebSocket /ws"]
    H -->|"push snapshot"| F
    F -->|"GET /api/config/canal-en-vivo"| B
```

1. El representante captura los votos del corte en el formulario y envía
   `POST /api/cortes` con `{"votos": {"aguilas-doradas": 3, "jaguares-azules": 2}}`.
2. Flask inserta un registro en `cortes` y una fila por grupo con votos en `votos`
   (RDS) dentro de una transacción.
3. Flask ejecuta `SUM(cantidad) GROUP BY grupo_id` sobre **todos** los votos de RDS
   y cuenta los cortes. Esos totales son los únicos que se escriben en Dynamo.
4. Flask difunde por WebSocket el mismo snapshot que devuelve la API y que lee
   `GET /api/resultados/vivo`. El frontend lo aplica a la gráfica o a la tabla.

Elemento único en DynamoDB (tabla `VotacionesTotales`, llave `idEleccion`):

```json
{
  "idEleccion": "representantes-estudiantiles",
  "tipoEleccion": "representantes-estudiantiles",
  "votos": { "aguilas-doradas": 7, "jaguares-azules": 2, "...": 0 },
  "totalVotos": 14,
  "noCortes": 2,
  "actualizadoEn": "2026-12-28T19:14:43.799400Z"
}
```

## Configuración de RDS, DynamoDB y WebSocket

### Variables de entorno (`backend/app/config.py`, `.env.example`)

| Variable | Default local | Descripción |
|---|---|---|
| `DATABASE_URL` | `postgresql+psycopg://elecciones:elecciones_local@localhost:55432/elecciones_estudiantiles` | Conexión a RDS/PostgreSQL. Con Docker apunta a `rds-local:5432`. |
| `DYNAMODB_ENDPOINT` | `http://localhost:8001` | Endpoint de DynamoDB Local. Déjalo vacío para usar AWS DynamoDB real. |
| `DYNAMODB_TABLE` | `VotacionesTotales` | Tabla exclusiva de totales. El backend la crea si no existe. |
| `AWS_REGION` | `us-east-1` | Región de DynamoDB. |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | `local` / `local` | Credenciales falsas para DynamoDB Local. En AWS usa rol/credenciales reales. |
| `ID_ELECCION` | `representantes-estudiantiles` | Única elección soportada. |
| `CANAL_MODE` | `local` | Modo del canal en vivo que se entrega al frontend. |
| `WEBSOCKET_URL` | `ws://localhost:5001/ws` | URL pública del WebSocket que recibe el navegador. |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:5174` | Orígenes permitidos para HTTP y para el WebSocket. |
| `MAX_CORTES` | `20` | Máximo de cortes (urnas) que se pueden registrar. |
| `MAX_VOTOS_POR_CORTE` | `100` | Máximo de votos que admite cada urna (corte). |
| `VITE_API_URL` (frontend) | `http://localhost:5001` | Base de la API que usa React. |

`docker-compose.yml` ya asigna los valores anteriores dentro de la red de
contenedores (por ejemplo `DATABASE_URL=postgresql+psycopg://elecciones:elecciones_local@rds-local:5432/elecciones_estudiantiles`
y `DYNAMODB_ENDPOINT=http://dynamodb-local:8000`).

Para apuntar a **AWS real** (RDS PostgreSQL y DynamoDB): sustituye
`DATABASE_URL` por el endpoint de tu RDS (idealmente con SSL), deja
`DYNAMODB_ENDPOINT` vacío, usa credenciales/rol con permisos sobre la tabla y
actualiza `WEBSOCKET_URL` a la URL pública de tu despliegue.

### Inicialización

- RDS local ejecuta `db/init.sql` al crear el volumen (tablas `grupos`, `cortes`,
  `votos` y los 8 grupos). Además, el backend espera a que RDS responda, ejecuta
  `db.create_all()` y siembra los grupos si la tabla está vacía.
- DynamoDB Local arranca en memoria y el backend crea la tabla `VotacionesTotales`
  con llave hash `idEleccion` si aún no existe.

### WebSocket y upstream

- Endpoint: `ws://localhost:5001/ws?idEleccion=representantes-estudiantiles`.
- El backend mantiene un hub en memoria (`backend/app/ws.py`); al abrir la
  conexión envía el snapshot actual y luego lo reenvía en cada corte.
- El navegador **solo escucha**; nunca publica. El upstream ocurre en Flask
  después de actualizar Dynamo.
- `GET /api/config/canal-en-vivo` devuelve
  `{ mode, webSocketUrl, idEleccion, maxCortes, maxVotosPorCorte }`, igual que
  en el proyecto original: el frontend no tiene la URL fija en el build y toma
  los límites de captura del backend.
- Flask-Sock 1.x valida el `Origin` del navegador; por eso
  `SOCK_SERVER_OPTIONS.cors_allowed_origins` se construye con `CORS_ORIGINS`.
- El frontend (`src/hooks/useCanalEnVivo.ts`) reconecta con backoff exponencial
  (1 s → 15 s, máximo 8 intentos), y al (re)conectar vuelve a pedir el snapshot
  por HTTP para cubrir mensajes perdidos, de forma análoga a
  `DynamoDBWebSocketService` / `ResultadosEnVivoService` del proyecto original.

## API

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/salud` | Health check simple. |
| `GET` | `/api/grupos` | Los 8 grupos con `id`, `nombre`, `color`, `orden`. |
| `GET` | `/api/config/canal-en-vivo` | Modo, URL del WebSocket, id de elección y límites (`maxCortes`, `maxVotosPorCorte`). |
| `GET` | `/api/resultados/vivo` | Snapshot de totales leído de Dynamo (o ceros si aún no hay cortes). |
| `GET` | `/api/urnas` | Detalle de votos por grupo en cada urna/corte, leído de RDS (`urnas`, `totalUrnas`, `maxUrnas`, `maxVotosPorUrna`). |
| `POST` | `/api/cortes` | Registra una urna/corte: `{"votos": {"<grupoId>": <entero ≥ 0>}}`. Responde `201` con `{ resultado, corte }`; `400` si la captura es inválida o excede un límite. |
| WS | `/ws?idEleccion=representantes-estudiantiles` | Canal de solo escucha: envía el snapshot al conectar y en cada corte. |

Errores de validación devueltos por `POST /api/cortes`: cuerpo sin `votos`,
grupo desconocido, cantidades no enteras/negativas, un corte sin ningún voto,
un corte con más de `MAX_VOTOS_POR_CORTE` (100) votos, o un intento de registrar
más de `MAX_CORTES` (20) urnas. Los rechazos no escriben en RDS ni en Dynamo.

## Frontend

La app tiene cuatro pantallas y se navega entre ellas con botones. La ruta se
guarda en el hash (`#/inicio`, `#/resultados`, `#/captura`, `#/urnas`), por lo
que funcionan recargar y los botones atrás/adelante del navegador. La barra
superior con el nombre de la universidad y el pie están presentes en todas las
pantallas. El indicador **`En vivo`** se muestra en la página de **Resultados**
(barra superior) y en el **panel de avance de la pantalla inicial**; las
pantallas de registro y de votos por urna no lo muestran. El canal WebSocket
permanece conectado en todas las pantallas, por lo que el avance de urnas y
votos de la pantalla inicial también se actualiza en tiempo real (sin recargar)
cuando se registra una urna desde otra pestaña o cliente.

- **Universidad:** nombre placeholder en `src/constants.ts`
  (`UNIVERSIDAD = 'Universidad Tecnológica de Valle Verde'`, siglas `UTVV`).
  Se muestra en la barra superior de todas las pantallas y en el pie; no se
  repite en el contenido principal. Cámbialo ahí para usar otro nombre.
- **Pantalla inicial (`#/inicio`):** información de la votación y panel de
  **avance actualizado por WebSocket** con barras de progreso: urnas
  registradas (`X / 20`), votos registrados (`N / 2,000`), urnas y votos
  disponibles. El panel incluye el indicador **`En vivo`** y los contadores y
  barras cambian en vivo al recibir cada corte. Incluye la lista
  de los 8 grupos en tarjetas, cada una con su icono de animal dentro de un
  recuadro del color del grupo (`IconoAnimal.tsx`). Al pasar el cursor sobre
  una tarjeta, su fondo toma una versión atenuada del color del grupo
  mientras el recuadro del animal conserva el color original del grupo y
  muestra un borde negro (texto e icono ajustan su contraste automáticamente).
  Incluye tres botones en este orden de izquierda a derecha:
  **Registrar votos** (primario), **Ver resultados en vivo** y
  **Ver votos por urna**.
- **Resultados (`#/resultados`):** resumen (total de votos `N / 2,000`, urnas
  registradas `X / 20`, grupo líder con su recuadro de color e icono del
  animal, última actualización) y gráfica de barras
  horizontales con color por grupo, eje de números redondos y porcentajes; el
  selector permite ordenar por `Votos: mayor a menor`, `Votos: menor a mayor`
  o `Nombre: A → Z`. Botones `Gráfica` / `Tabla` (misma ordenación, columnas
  de grupo, votos y porcentaje), además de `← Inicio` y `Registrar votos`.
- **Votos por urna (`#/urnas`):** módulo de consulta del detalle por urna. Se
  accede desde los botones **Ver votos por urna** de la pantalla inicial y de
  Resultados, o directo con `#/urnas`. Lee `GET /api/urnas` (RDS) y muestra
  una tarjeta por urna, de la más reciente a la más antigua, con su fecha,
  total (`N / 100 votos`) y los 8 grupos con su icono y color indicando los
  votos recibidos (los grupos con 0 se atenúan). Cuando el WebSocket avisa de
  una nueva urna, vuelve a consultar el detalle automáticamente. Si aún no hay
  urnas muestra un estado vacío con botón **Registrar votos**.
- **Registrar votos (`#/captura`):** tarjeta **Registrar urna** con barra de
  avance `urnas registradas / 20`, un campo numérico por grupo, contador
  `Total de la urna` (`N / 100`) con barra, botones `Limpiar` y
  `Registrar urna`, y validaciones:
  - **Todos los campos son obligatorios:** cada grupo debe llenarse con `0` o
    una cantidad mayor. Un campo vacío se marca en rojo al salir de él, se
    indica cuántos grupos faltan y el botón `Registrar urna` queda deshabilitado
    hasta completar los 8.
  - **Enter no envía:** mientras se escriben los votos, presionar Enter en
    cualquier campo no dispara el submit; solo el botón `Registrar urna`
    registra la urna.
  - Si todos los grupos quedan en `0`, se pide capturar al menos un voto y el
    botón permanece deshabilitado.
  - Si el corte supera **100 votos**, muestra el error, marca el contador en
    rojo y deshabilita el envío (el backend también lo rechaza).
  - Al llegar a **20 urnas**, el formulario se reemplaza por el aviso
    **Límite de urnas alcanzado** con el botón **Ir a resultados**.
  - Al registrar una urna se muestra una confirmación con **Ir a resultados**
    y **Capturar más votos** (vuelve al formulario limpio y enfoca el primer
    campo; esta última opción desaparece al registrar la urna 20).
  - También incluye `← Inicio` y `Ver resultados`.
- **Estado del canal:** `En vivo`, `Conectando…`, `Reconectando…` o
  `Canal no disponible`, visible en Resultados y en el panel de avance de
  Inicio (no en Registrar votos). El nombre de la universidad aparece en la
  barra superior de todas las pantallas y en el pie; no se repite en el
  contenido principal (hero de Inicio, cabeceras internas de Resultados ni de
  Registrar votos).
- Sin login ni inicio de sesión en las páginas: se accede directamente por
  botones. Responsive y accesible por teclado (`aria-pressed`, `role=alert`,
  `role=status`, foco visible).

## Estructura

```text
votaciones-representantes/
├── docker-compose.yml       # RDS local + Dynamo local + backend + frontend
├── .env.example
├── infra/aws/
│   ├── template.yaml        # CloudFormation: RDS, DynamoDB, Lambda y WebSocket
│   ├── aws-env.sh           # configura región y credenciales estándar de AWS
│   ├── deploy-test.sh       # despliega stack de prueba y genera .env.aws
│   └── destroy-test.sh      # elimina todos los recursos de prueba
├── db/init.sql              # esquema RDS y semilla de 8 grupos
├── backend/
│   ├── Dockerfile
│   ├── Dockerfile.test
│   ├── requirements.txt / requirements-dev.txt
│   ├── pytest.ini
│   ├── run.py
│   ├── app/
│   │   ├── __init__.py      # app factory, CORS, Flask-Sock, espera de bases
│   │   ├── config.py        # variables de entorno (RDS, Dynamo, WS)
│   │   ├── models.py        # Grupo, Corte, Voto (RDS)
│   │   ├── seed.py          # 8 grupos con nombre y color
│   │   ├── dynamo.py        # tabla de totales en DynamoDB
│   │   ├── ws.py            # hub WebSocket en memoria (modo local)
│   │   ├── ws_aws.py        # publicador API Gateway WebSocket (modo aws)
│   │   ├── aws_clients.py   # clientes boto3 local/AWS
│   │   ├── services.py      # registro de corte, suma en RDS y difusión
│   │   └── routes.py        # API REST + ruta /ws
│   └── tests/               # pytest con SQLite + moto
└── frontend/
    ├── Dockerfile
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── api.ts
        ├── constants.ts             # UNIVERSIDAD placeholder, siglas y elección
        ├── types.ts
        ├── hooks/useCanalEnVivo.ts  # configuración + WebSocket + snapshot
        ├── hooks/useVistaApp.ts     # navegación por hash entre pantallas
        ├── lib/resultados.ts        # eje bonito y ordenamientos
        ├── components/
        │   ├── InicioPage.tsx       # pantalla informativa con botones
        │   ├── IconoAnimal.tsx      # iconos SVG por grupo (Game Icons CC BY 3.0, IconOven MIT)
        │   ├── ResultadosPanel.tsx  # gráfica / tabla ordenable
        │   ├── UrnasPanel.tsx       # módulo de votos por urna (detalle RDS)
        │   ├── RegistrarCorteForm.tsx # formulario y confirmación del corte
        │   ├── ResumenTarjetas.tsx
        │   └── EstadoCanal.tsx
        ├── App.tsx
        └── styles.css
```

## Recursos de prueba en AWS (opcional)

El stack de CloudFormation en `infra/aws/template.yaml` permite probar el
flujo contra servicios administrados de AWS. Por defecto crea **solo**:

- **DynamoDB** `VotacionesTotalesTest` (llave `idEleccion`) — totales.
- **DynamoDB** `VotacionesConexionesTest` (llave `idEleccion` + `connectionId`)
  — conexiones abiertas del WebSocket.
- **API Gateway WebSocket** `votaciones-representantes-ws-test` (etapa `test`)
  con Lambda `votaciones-representantes-ws-test` (`$connect`, `$disconnect`,
  `$default`) y su rol de IAM.

Opcionalmente, con `CREATE_RDS=true`, añade un **RDS PostgreSQL**
`db.t4g.micro` (20 GB, single-AZ, sin respaldos automáticos) público con el
puerto 5432 restringido a la IP que ejecuta el despliegue.

**No se publica nada en S3, CloudFront, ECS ni Lambda HTTP**: el frontend y
el backend de Flask corren en local y apuntan a estos recursos. El RDS de
prueba se puede quitar en cualquier momento con
`CREATE_RDS=false ./infra/aws/deploy-test.sh` (el stack conserva DynamoDB y
WebSocket) o eliminar todo el stack con `infra/aws/destroy-test.sh`.

### Credenciales

Los scripts usan la configuración estándar de AWS CLI: `AWS_PROFILE`,
`AWS_SHARED_CREDENTIALS_FILE`, variables `AWS_ACCESS_KEY_ID` /
`AWS_SECRET_ACCESS_KEY` o `~/.aws`. También puedes apuntar a un directorio
local con archivos `credentials` y `config`:

```bash
export AWS_CREDENTIALS_DIR=/ruta/a/.aws
export AWS_PROFILE=mi-perfil
```

### Desplegar

```bash
cd votaciones-representantes
./infra/aws/deploy-test.sh                 # DynamoDB + WebSocket (sin RDS)
CREATE_RDS=true ./infra/aws/deploy-test.sh # además RDS PostgreSQL de prueba
```

El script:

1. Muestra la identidad activa de AWS (`aws sts get-caller-identity`).
2. Obtiene la VPC y subredes por defecto (y tu IP pública actual `/32` si se
   crea RDS).
3. Despliega el stack `votaciones-representantes-test`.
4. Genera `.env.aws` (permisos `600`, ignorado por Git) con
   `DYNAMODB_ENDPOINT=` (vacío = AWS real),
   `DYNAMODB_TABLE=VotacionesTotalesTest`,
   `DYNAMODB_WS_CONNECTIONS_TABLE=VotacionesConexionesTest`,
   `CANAL_MODE=aws`, `WEBSOCKET_URL=wss://.../test`,
   `WEBSOCKET_MANAGEMENT_ENDPOINT=https://.../test`, `CORS_ORIGINS` y
   `DATABASE_URL` cuando `CREATE_RDS=true`.

Notas:

- El RDS no tiene protección contra borrado ni snapshot final.
- Si tu IP pública cambia, actualiza el grupo de seguridad `RdsSecurityGroup`
  o vuelve a ejecutar el script; `ALLOWED_CIDR` permite fijar otro CIDR.
- Al arrancar contra RDS, el backend ejecuta `db.create_all()` y siembra los
  8 grupos (también puedes aplicar `db/init.sql`).

### Probar en local contra AWS

```bash
cd votaciones-representantes
set -a; source .env.aws; set +a
# Sin RDS, exporta DATABASE_URL hacia un PostgreSQL disponible
# (por ejemplo el contenedor local rds-local en localhost:55432).
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
PORT=5002 python3 run.py
```

Con el backend apuntando a AWS, `GET /api/config/canal-en-vivo` devuelve
`mode: "aws"` y la URL `wss://.../test`. El backend:

- Escribe los cortes y suma los votos en la base PostgreSQL configurada.
- Guarda solo los totales en `VotacionesTotalesTest`.
- Al registrar una urna, consulta las conexiones de
  `VotacionesConexionesTest` y publica el snapshot con Api Gateway Management
  API en cada `connectionId` (limpiando conexiones `GoneException`).

El frontend no cambia: sigue leyendo `/api/config/canal-en-vivo` y
escuchando el WebSocket. Para probarlo con la API local en otro puerto:

```bash
cd frontend
VITE_API_URL=http://localhost:5002 npm run dev -- --port 5175
```

### Eliminar los recursos de prueba

```bash
./infra/aws/destroy-test.sh          # pide confirmación
./infra/aws/destroy-test.sh --yes    # sin confirmación
```

Borra el stack completo (DynamoDB, WebSocket, Lambda, rol y, si existe, RDS)
y elimina `.env.aws`. Para quitar únicamente el RDS sin tocar
DynamoDB/WebSocket:

```bash
CREATE_RDS=false ./infra/aws/deploy-test.sh
```

## Pruebas y validación manual

Backend (SQLite en memoria + Dynamo simulado con `moto`):

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
pytest -q
```

O con Docker:

```bash
docker build -f backend/Dockerfile.test -t votaciones-backend-test backend
docker run --rm votaciones-backend-test
```

Frontend (verificación de tipos y build):

```bash
cd frontend
npm install
npm run build
```

Validación rápida con los contenedores arriba:

```bash
# Configuración del canal y totales iniciales
curl -s http://localhost:5001/api/config/canal-en-vivo
curl -s http://localhost:5001/api/resultados/vivo

# Registrar un corte
curl -s -X POST http://localhost:5001/api/cortes \
  -H 'Content-Type: application/json' \
  -d '{"votos":{"aguilas-doradas":3,"jaguares-azules":2}}'

# Ver el elemento único (solo totales) en DynamoDB Local
AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local AWS_DEFAULT_REGION=us-east-1 \
  aws dynamodb scan --table-name VotacionesTotales --endpoint-url http://localhost:8001 --no-cli-pager

# Ver el detalle por corte en RDS local
docker exec votaciones-rds-local psql -U elecciones -d elecciones_estudiantiles \
  -c "SELECT c.id AS corte, v.grupo_id, v.cantidad FROM votos v JOIN cortes c ON c.id = v.corte_id ORDER BY c.id;"
```

Escuchar el WebSocket como lo hace el frontend (Node 22+ trae `WebSocket` global):

```bash
node -e "
const ws = new WebSocket('ws://localhost:5001/ws?idEleccion=representantes-estudiantiles');
ws.onmessage = (e) => console.log('mensaje:', e.data);
"
```

Mientras ese proceso sigue abierto, registra otro corte con `curl` y verás
llegar el snapshot actualizado.

## Notas de diseño

- **Una sola elección**: `ID_ELECCION` es constante de configuración; si llega
  un `idEleccion` distinto al WebSocket se cierra con código `4404`.
- **Suma en RDS**: el backend nunca incrementa contadores en Dynamo a partir del
  cliente; siempre recalcula el total con `SUM` sobre RDS y sobrescribe el
  elemento de Dynamo. Así Dynamo es una proyección de solo totales.
- **Límites de captura**: `MAX_CORTES=20` (urnas) y `MAX_VOTOS_POR_CORTE=100`
  se validan en el backend antes de insertar en RDS: el total por urna no puede
  pasar de 100 y el conteo de urnas existentes no puede llegar a 20 antes de
  crear una nueva. El frontend recibe ambos límites en
  `/api/config/canal-en-vivo` y bloquea el formulario antes de enviar.
- **Concurrencia local**: Flask corre en un solo proceso con `threaded=True`;
  un lock en `services.py` serializa la validación de cupo y la escritura de
  cortes para evitar que dos cortes simultáneos excedan las 20 urnas o calculen
  totales parciales.
- **Producción**: para AWS real se recomienda servir Flask con un servidor WSGI
  con soporte WebSocket (por ejemplo Gunicorn con workers `gthread` o Gevent),
  usar las credenciales/rol de IAM adecuados, y reemplazar el hub en memoria por
  el WebSocket administrado o un servicio de publicación equivalente.
