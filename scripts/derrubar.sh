#!/usr/bin/env bash
# Derruba tudo que a subida desta cópia iniciou. Os dados ficam; para apagar também, use --apagar-dados.
. "$(dirname "${BASH_SOURCE[0]}")/comum.sh"

apagar=""
case "${1:-}" in
  "") ;;
  --apagar-dados) apagar=--volumes ;;
  *) dizer "Uso: ./scripts/derrubar.sh [--apagar-dados]"; exit 2 ;;
esac

exigir_docker
# shellcheck disable=SC2086
compose down --remove-orphans $apagar
if [ -n "$apagar" ]; then rm -rf "$BALCAO_ANEXOS"; fi
dizer "Cópia $PROJETO derrubada."
