#!/usr/bin/env bash
# Despliega en AWS los recursos de prueba:
#   - DynamoDB VotacionesTotalesTest
#   - DynamoDB VotacionesConexionesTest
#   - API Gateway WebSocket + Lambda ($connect/$disconnect/$default)
#   - RDS PostgreSQL SOLO si CREATE_RDS=true (db.t4g.micro, 20 GB, single-AZ,
#     acceso público restringido a tu IP)
#
# NO publica frontend/backend en S3, CloudFront, ECS ni Lambda HTTP.
# Genera .env.aws (ignorado por git) con la configuración de prueba.
#
# Credenciales: usa la configuración estándar de AWS CLI (AWS_PROFILE,
# AWS_SHARED_CREDENTIALS_FILE, AWS_ACCESS_KEY_ID/SECRET o ~/.aws) o define
# AWS_CREDENTIALS_DIR=/ruta/a/.aws y AWS_PROFILE.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
# shellcheck source=infra/aws/aws-env.sh
source "$SCRIPT_DIR/aws-env.sh"

STACK_NAME="${STACK_NAME:-votaciones-representantes-test}"
AWS_REGION="${AWS_REGION:-us-east-1}"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/.env.aws}"
TOTALES_TABLE="${TOTALES_TABLE:-VotacionesTotalesTest}"
CONEXIONES_TABLE="${CONEXIONES_TABLE:-VotacionesConexionesTest}"
DB_INSTANCE_ID="${DB_INSTANCE_ID:-votaciones-representantes-test-db}"
CREATE_RDS="${CREATE_RDS:-false}"

if [[ "$CREATE_RDS" != "true" && "$CREATE_RDS" != "false" ]]; then
  echo "CREATE_RDS debe ser 'true' o 'false'." >&2
  exit 1
fi

echo "== Identidad AWS =="
if ! aws sts get-caller-identity --output table; then
  echo "No hay credenciales AWS válidas. Configura AWS CLI o AWS_CREDENTIALS_DIR/AWS_PROFILE." >&2
  exit 1
fi

VPC_ID="${VPC_ID:-$(aws ec2 describe-vpcs --filters Name=isDefault,Values=true --region "$AWS_REGION" --query 'Vpcs[0].VpcId' --output text)}"
SUBNETS="${SUBNETS:-$(aws ec2 describe-subnets --filters Name=default-for-az,Values=true --region "$AWS_REGION" --query 'Subnets[].SubnetId' --output json | python3 -c 'import sys,json; print(",".join(json.load(sys.stdin)))')}"

if [[ -z "$VPC_ID" || "$VPC_ID" == "None" || -z "$SUBNETS" ]]; then
  echo "No se encontró la VPC/subredes por defecto en $AWS_REGION." >&2
  exit 1
fi

if [[ -z "${ALLOWED_CIDR:-}" ]]; then
  MY_IP="$(curl -fsS https://checkip.amazonaws.com | tr -d '[:space:]')"
  ALLOWED_CIDR="${MY_IP}/32"
fi

DB_PASSWORD=""
if [[ -f "$ENV_FILE" ]]; then
  DB_PASSWORD="$(grep -E '^DB_PASSWORD=' "$ENV_FILE" | tail -1 | cut -d= -f2- || true)"
fi
if [[ -z "$DB_PASSWORD" ]]; then
  DB_PASSWORD="$(python3 -c 'import secrets,string; print("".join(secrets.choice(string.ascii_letters + string.digits) for _ in range(24)))')"
fi

echo "== Desplegando stack $STACK_NAME en $AWS_REGION =="
echo "VPC: $VPC_ID | Subredes: $SUBNETS"
if [[ "$CREATE_RDS" == "true" ]]; then
  echo "CREATE_RDS=true: también se crea el RDS PostgreSQL de prueba (puede tardar varios minutos)."
  echo "CIDR permitido en RDS: $ALLOWED_CIDR"
else
  echo "CREATE_RDS=false: solo DynamoDB y WebSocket (sin RDS)."
fi

aws cloudformation deploy \
  --stack-name "$STACK_NAME" \
  --template-file "$SCRIPT_DIR/template.yaml" \
  --region "$AWS_REGION" \
  --capabilities CAPABILITY_IAM CAPABILITY_NAMED_IAM \
  --no-fail-on-empty-changeset \
  --parameter-overrides \
    "CreateRds=$CREATE_RDS" \
    "VpcId=$VPC_ID" \
    "SubnetIds=$SUBNETS" \
    "AllowedCidr=$ALLOWED_CIDR" \
    "DbInstanceIdentifier=$DB_INSTANCE_ID" \
    "DbPassword=$DB_PASSWORD" \
    "TotalesTableName=$TOTALES_TABLE" \
    "ConexionesTableName=$CONEXIONES_TABLE"

output() {
  aws cloudformation describe-stacks \
    --stack-name "$STACK_NAME" \
    --region "$AWS_REGION" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" \
    --output text
}

WS_URL="$(output WebSocketUrl)"
WS_MANAGEMENT="$(output WebSocketManagementEndpoint)"
WS_API_ID="$(output WebSocketApiId)"
WS_FUNCTION="$(output WsFunctionName)"
RDS_ENDPOINT=""
RDS_PORT=""
RDS_DATABASE=""
RDS_USERNAME=""

if [[ "$CREATE_RDS" == "true" ]]; then
  RDS_ENDPOINT="$(output RdsEndpoint)"
  RDS_PORT="$(output RdsPort)"
  RDS_DATABASE="$(output RdsDatabase)"
  RDS_USERNAME="$(output RdsUsername)"
fi

{
  echo "# Generado por infra/aws/deploy-test.sh — NO versionar ni compartir."
  if [[ "$CREATE_RDS" == "true" ]]; then
    echo "DB_PASSWORD=$DB_PASSWORD"
    echo "DATABASE_URL=postgresql+psycopg://$RDS_USERNAME:$DB_PASSWORD@$RDS_ENDPOINT:$RDS_PORT/$RDS_DATABASE"
  else
    echo "# RDS no creado (CREATE_RDS=false). Define DATABASE_URL si usas el backend en modo aws."
  fi
  echo "DYNAMODB_ENDPOINT="
  echo "DYNAMODB_TABLE=$TOTALES_TABLE"
  echo "DYNAMODB_WS_CONNECTIONS_TABLE=$CONEXIONES_TABLE"
  echo "AWS_REGION=$AWS_REGION"
  [[ -n "${AWS_PROFILE:-}" ]] && echo "AWS_PROFILE=$AWS_PROFILE"
  [[ -n "${AWS_SHARED_CREDENTIALS_FILE:-}" ]] && echo "AWS_SHARED_CREDENTIALS_FILE=$AWS_SHARED_CREDENTIALS_FILE"
  [[ -n "${AWS_CONFIG_FILE:-}" ]] && echo "AWS_CONFIG_FILE=$AWS_CONFIG_FILE"
  echo "ID_ELECCION=representantes-estudiantiles"
  echo "CANAL_MODE=aws"
  echo "WEBSOCKET_URL=$WS_URL"
  echo "WEBSOCKET_MANAGEMENT_ENDPOINT=$WS_MANAGEMENT"
  echo "CORS_ORIGINS=http://localhost:5173,http://localhost:5174,http://localhost:5175"
} > "$ENV_FILE"
chmod 600 "$ENV_FILE"

cat <<EOF

== Recursos de prueba listos ==
Stack:                 $STACK_NAME
DynamoDB totales:      $TOTALES_TABLE
DynamoDB conexiones:   $CONEXIONES_TABLE
WebSocket URL:         $WS_URL
WebSocket management:  $WS_MANAGEMENT
WebSocket API ID:      $WS_API_ID
Lambda WebSocket:      $WS_FUNCTION
Archivo de entorno:    $ENV_FILE
EOF

if [[ "$CREATE_RDS" == "true" ]]; then
  cat <<EOF
RDS endpoint:          $RDS_ENDPOINT:$RDS_PORT ($RDS_DATABASE, usuario $RDS_USERNAME)
EOF
else
  echo "RDS:                   no creado (CREATE_RDS=false)"
fi

cat <<EOF

Siguiente paso para probar en local contra AWS:
  set -a; source .env.aws; set +a
  cd backend
  python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt
  PORT=5002 python3 run.py   # en otra terminal

Para eliminar todos los recursos: infra/aws/destroy-test.sh
EOF
