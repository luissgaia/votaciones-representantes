#!/usr/bin/env bash
# Configura la región y, opcionalmente, un directorio local de credenciales
# para los scripts de infra/aws.
#
# Por defecto usa la configuración estándar de AWS CLI (variables de entorno,
# AWS_PROFILE, ~/.aws). También puedes apuntar a un directorio con archivos
# credentials/config:
#
#   export AWS_CREDENTIALS_DIR=/ruta/a/.aws
#   export AWS_PROFILE=mi-perfil
#
# Uso:
#   source infra/aws/aws-env.sh
set -euo pipefail

if [[ -n "${AWS_CREDENTIALS_DIR:-}" ]]; then
  if [[ -z "${AWS_SHARED_CREDENTIALS_FILE:-}" && -f "$AWS_CREDENTIALS_DIR/credentials" ]]; then
    export AWS_SHARED_CREDENTIALS_FILE="$AWS_CREDENTIALS_DIR/credentials"
  fi
  if [[ -z "${AWS_CONFIG_FILE:-}" && -f "$AWS_CREDENTIALS_DIR/config" ]]; then
    export AWS_CONFIG_FILE="$AWS_CREDENTIALS_DIR/config"
  fi
fi

export AWS_REGION="${AWS_REGION:-us-east-1}"
export AWS_DEFAULT_REGION="${AWS_REGION}"
