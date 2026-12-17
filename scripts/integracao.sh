#!/usr/bin/env bash
# Roda os testes de integração num banco de teste separado, no Postgres desta cópia.
. "$(dirname "${BASH_SOURCE[0]}")/comum.sh"

exigir_docker
no_ar || falhar "esta cópia não está no ar. Rode ./scripts/subir.sh antes."
ler_portas || falhar "faltam as portas desta cópia. Rode ./scripts/subir.sh antes."
teste="${BALCAO_BANCO}_teste"
existe=$(compose exec -T db psql -U balcao -d "$BALCAO_BANCO" -tAc "SELECT 1 FROM pg_database WHERE datname = '$teste'" </dev/null)
if [ "$existe" != 1 ]; then
  compose exec -T db psql -U balcao -d "$BALCAO_BANCO" -c "CREATE DATABASE $teste" </dev/null
fi
# shellcheck disable=SC2016
compose run --rm --no-deps -T api sh -c 'DATABASE_URL="$DATABASE_URL_TEST" npm run -s migrate && npm run test:integration' </dev/null
