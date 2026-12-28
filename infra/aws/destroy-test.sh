#!/usr/bin/env bash
# Elimina el stack de prueba de AWS (RDS, tablas DynamoDB, WebSocket/Lambda).
# Uso: infra/aws/destroy-test.sh [--yes]
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
# shellcheck source=infra/aws/aws-env.sh
source "$SCRIPT_DIR/aws-env.sh"

STACK_NAME="${STACK_NAME:-votaciones-representantes-test}"
AWS_REGION="${AWS_REGION:-us-east-1}"
ENV_FILE="${ENV_FILE:-$ROOT_DIR/.env.aws}"

if [[ "${1:-}" != "--yes" ]]; then
  read -r -p "¿Eliminar el stack $STACK_NAME y todos sus recursos en $AWS_REGION? [y/N] " respuesta
  if [[ ! "$respuesta" =~ ^[Yy]$ ]]; then
    echo "Cancelado."
    exit 1
  fi
fi

echo "== Eliminando stack $STACK_NAME en $AWS_REGION =="
aws cloudformation delete-stack --stack-name "$STACK_NAME" --region "$AWS_REGION"
aws cloudformation wait stack-delete-complete --stack-name "$STACK_NAME" --region "$AWS_REGION"
rm -f "$ENV_FILE"
echo "Stack eliminado y $ENV_FILE borrado."
