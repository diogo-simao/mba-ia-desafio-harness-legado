#!/usr/bin/env bash
# Sobe o Balcão desta cópia: banco, API, worker e front. Pode rodar quantas vezes quiser.
. "$(dirname "${BASH_SOURCE[0]}")/comum.sh"

exigir_docker

# O caminho é relativo: em cada worktree, o Git usa o .githooks dela.
git -C "$RAIZ" config core.hooksPath .githooks

# As pastas nascem aqui, com o seu usuário. Se o Docker criasse, seriam do root.
mkdir -p "$BALCAO_ANEXOS"

recriar=""
if instalar api; then recriar=--force-recreate; fi
if instalar web; then recriar=--force-recreate; fi
instalar harness || true

if ! { ler_portas && { no_ar || { porta_livre "$BALCAO_PORTA_API" && porta_livre "$BALCAO_PORTA_WEB"; }; }; }; then
  escolher_portas
fi

dizer "Subindo o banco ..."
compose up -d --wait --wait-timeout 120 db >&2 || falhar "o banco não subiu. Veja: docker compose -p $PROJETO logs db"

dizer "Aplicando as migrations e a seed ..."
compose run --rm --no-deps -T api sh -c 'npm run -s migrate && npm run -s seed' >&2 </dev/null || falhar "as migrations ou a seed falharam."

dizer "Subindo API, worker e front ..."
tentativa=1
while true; do
  # shellcheck disable=SC2086
  if erro=$(compose up -d --wait --wait-timeout 120 $recriar api worker web 2>&1); then break; fi
  # Outra cópia pode ter pegado a porta entre a escolha e a subida. Nesse caso, escolhe outra.
  if [ "$tentativa" -lt 5 ] && printf '%s' "$erro" | grep -qiE 'port is already allocated|address already in use|ports are not available'; then
    tentativa=$((tentativa + 1))
    compose rm -sf api worker web >/dev/null 2>&1 || true
    escolher_portas
    continue
  fi
  dizer "$erro"
  compose logs --tail 30 api worker web >&2 || true
  falhar "a subida não terminou."
done

cat <<FIM

Balcão no ar
  Front:   http://localhost:$BALCAO_PORTA_WEB
  API:     http://localhost:$BALCAO_PORTA_API
  Banco:   $BALCAO_BANCO (Postgres só desta cópia, no container $PROJETO-db-1)
  Anexos:  $BALCAO_ANEXOS
  IA:      modo $(opcao AI_MODE fake)

Derrubar: ./scripts/derrubar.sh    Gates: ./scripts/gates.sh    Logs: docker compose -p $PROJETO logs -f
FIM
