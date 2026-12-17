#!/usr/bin/env bash
# Roda os gates e termina com a lista de violações. Uso: ./scripts/gates.sh [--so tipos,lint]
. "$(dirname "${BASH_SOURCE[0]}")/comum.sh"

exigir_docker
for pasta in api web harness; do instalar "$pasta" || true; done
no_node . none node harness/gates/rodar.mjs "$@"
