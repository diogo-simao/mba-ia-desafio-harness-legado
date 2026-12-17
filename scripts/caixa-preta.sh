#!/usr/bin/env bash
# Roda a suíte caixa-preta contra a API desta cópia, que precisa estar no ar.
. "$(dirname "${BASH_SOURCE[0]}")/comum.sh"

exigir_docker
no_ar || falhar "esta cópia não está no ar. Rode ./scripts/subir.sh antes."
instalar blackbox || true
docker run --rm --init --network "${PROJETO}_default" --memory "$(opcao BALCAO_MEMORIA_FERRAMENTAS 1536m)" \
  --user "$BALCAO_UID:$BALCAO_GID" -e HOME=/tmp -e API_URL=http://api:4000 \
  -v "$RAIZ/blackbox:/repo/blackbox" -w /repo/blackbox "$IMAGEM_NODE" npm test
