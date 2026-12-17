# Funções comuns dos scripts. Precisa rodar no Bash 3.2 (macOS) e só depende de Docker e Git.
set -euo pipefail

RAIZ=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)
ESTADO="$RAIZ/.balcao"
IMAGEM_NODE=node:22-alpine

# A identidade da cópia sai do caminho dela, e não de um arquivo: copiar a pasta não copia a identidade.
SOMA=$(printf '%s' "$RAIZ" | cksum | cut -d' ' -f1)
APELIDO=$(basename "$RAIZ" | tr '[:upper:]' '[:lower:]' | tr -cs 'a-z0-9' '-' | sed 's/^-*//; s/-*$//' | cut -c1-24)
PROJETO="balcao-${APELIDO:-copia}-$SOMA"

BALCAO_BANCO="balcao_$SOMA"
BALCAO_UID=$(id -u)
BALCAO_GID=$(id -g)
BALCAO_ANEXOS="$ESTADO/anexos"
BALCAO_PORTA_API=0
BALCAO_PORTA_WEB=0
export IMAGEM_NODE BALCAO_BANCO BALCAO_UID BALCAO_GID BALCAO_ANEXOS BALCAO_PORTA_API BALCAO_PORTA_WEB

dizer() { printf '%s\n' "$*" >&2; }
falhar() { dizer "ERRO: $*"; exit 1; }

# Valor do ambiente ou, se não houver, do .env da raiz (que é opcional).
opcao() {
  local valor="${!1:-}"
  if [ -z "$valor" ] && [ -f "$RAIZ/.env" ]; then
    valor=$(sed -n "s/^$1=//p" "$RAIZ/.env" | tail -1 | tr -d '"\r')
  fi
  printf '%s' "${valor:-$2}"
}

exigir_docker() {
  command -v docker >/dev/null 2>&1 || falhar "o Docker não está instalado."
  docker info >/dev/null 2>&1 || falhar "o Docker não está respondendo. Abra o Docker e rode de novo."
  docker compose version >/dev/null 2>&1 || falhar "falta o plugin 'docker compose'."
}

compose() { docker compose --project-directory "$RAIZ" -f "$RAIZ/docker-compose.yml" -p "$PROJETO" "$@"; }

# Roda um comando num container de Node descartável, com o repositório montado e o seu usuário.
no_node() {
  local pasta=$1 rede=$2
  shift 2
  docker run --rm --init --network "$rede" --memory "$(opcao BALCAO_MEMORIA_FERRAMENTAS 1536m)" \
    --user "$BALCAO_UID:$BALCAO_GID" -e HOME=/tmp -e NPM_CONFIG_UPDATE_NOTIFIER=false -e "GATES_PARALELO=$(opcao GATES_PARALELO 2)" \
    -v "$RAIZ:/repo" -w "/repo/$pasta" "$IMAGEM_NODE" "$@"
}

# Instala pelo package-lock.json (npm ci), que não reescreve o lock. Só repete quando o lock muda.
# Devolve 0 quando instalou e 1 quando já estava em dia.
instalar() {
  local pasta=$1 marca="$ESTADO/instalado-$1" atual
  atual="$IMAGEM_NODE $(cat "$RAIZ/$pasta/package-lock.json" "$RAIZ/$pasta"/prisma/schema.prisma 2>/dev/null | cksum)"
  if [ -d "$RAIZ/$pasta/node_modules" ] && [ "$(cat "$marca" 2>/dev/null)" = "$atual" ]; then return 1; fi
  dizer "Instalando as dependências de $pasta/ ..."
  mkdir -p "$ESTADO"
  rm -f "$marca"
  no_node "$pasta" bridge npm ci --no-audit --no-fund --loglevel=error >&2 || falhar "npm ci falhou em $pasta/."
  if [ -f "$RAIZ/$pasta/prisma/schema.prisma" ]; then
    no_node "$pasta" bridge node_modules/.bin/prisma generate >&2 || falhar "prisma generate falhou."
  fi
  printf '%s' "$atual" >"$marca"
}

no_ar() { [ -n "$(docker ps -q --filter "label=com.docker.compose.project=$PROJETO")" ]; }

porta_livre() { ! (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

ler_portas() {
  [ -f "$ESTADO/portas" ] || return 1
  local dono
  { read -r dono && read -r BALCAO_PORTA_API && read -r BALCAO_PORTA_WEB; } <"$ESTADO/portas" || return 1
  [ "$dono" = "$RAIZ" ]
}

# Procura um par de portas livres a partir de um ponto que depende do caminho da cópia.
escolher_portas() {
  local base faixa pares i n
  base=$(opcao BALCAO_PORTA_BASE 14000)
  faixa=$(opcao BALCAO_PORTA_FAIXA 1000)
  pares=$((faixa / 2))
  i=0
  while [ "$i" -lt "$pares" ]; do
    n=$(((SOMA + i) % pares))
    BALCAO_PORTA_API=$((base + 2 * n))
    BALCAO_PORTA_WEB=$((BALCAO_PORTA_API + 1))
    if porta_livre "$BALCAO_PORTA_API" && porta_livre "$BALCAO_PORTA_WEB"; then
      mkdir -p "$ESTADO"
      printf '%s\n' "$RAIZ" "$BALCAO_PORTA_API" "$BALCAO_PORTA_WEB" >"$ESTADO/portas"
      return 0
    fi
    i=$((i + 1))
  done
  falhar "nenhum par de portas livre entre $base e $((base + faixa - 1)). Mude BALCAO_PORTA_BASE no .env."
}
