# Ambiente

Tudo roda em container. Na máquina, só é preciso ter Docker, Git e Bash.

## O que a subida faz

`./scripts/subir.sh`, na ordem:

1. ativa o hook do Git (`core.hooksPath` apontando para `.githooks`);
2. instala `api/`, `web/` e `harness/` com `npm ci`, só quando o `package-lock.json` mudou desde a última vez;
3. escolhe as portas, ou reaproveita as que a cópia já tinha;
4. sobe o Postgres e espera ele aceitar conexão;
5. aplica as migrations e roda a seed, que pode repetir;
6. sobe API, worker e front, e só termina quando os três estão saudáveis.

## Como as cópias ficam separadas

A identidade da cópia é calculada a partir do caminho da pasta. Cada cópia tem um projeto Compose próprio e, com ele:

| Recurso | De onde vem |
|---|---|
| Portas da API e do front | um par livre, guardado em `.balcao/portas` |
| Banco | um Postgres próprio, com a base `balcao_<número da cópia>` e um volume próprio |
| Anexos | `.balcao/anexos`, dentro da cópia |
| Worker | um container próprio, ligado ao banco da cópia |
| CORS e endereço da API no front | calculados a partir das portas da cópia |

O banco não publica porta na máquina. A pasta `.balcao/` fica fora do Git.

Se outra cópia pegar a porta no meio da subida, o script escolhe outro par e tenta de novo, até 5 vezes.

## Opções

O `.env` da raiz é opcional. O `.env.example` mostra o que dá para mudar: a faixa de portas, o modo da IA e o tamanho do container dos gates.

## Dia a dia

O nome do projeto Compose aparece no fim da subida, na linha dos logs. Com ele:

```bash
docker compose -p <projeto> logs -f worker
docker exec -it <projeto>-db-1 psql -U balcao -d <banco>
```

- **Mudou o `api/prisma/schema.prisma`**: crie a migration em `api/prisma/migrations/` e rode a subida de novo. Ela gera o cliente e aplica a migration.
- **Dependência nova**: altere o `package.json` e atualize o lock num container. Depois rode a subida, que instala pelo lock.

  ```bash
  docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD/api:/app" -w /app node:22-alpine npm install --package-lock-only <pacote>
  ```

- **`npm install` fora do container**: evite. Ele reescreve o lock conforme a versão do npm da máquina e instala binários que não servem no container.
- **Apagar uma worktree**: rode antes `./scripts/derrubar.sh --apagar-dados`. Sem isso, o volume do banco fica no Docker.

## Problemas comuns

- **A subida não termina**: ela mostra as últimas linhas de log da API, do worker e do front. Leia antes de repetir.
- **Chamado fica "Em triagem"**: veja o log do worker. Ele só fica saudável depois de completar um ciclo.
- **Erro de CORS**: abra o front pelo endereço que a subida informou, com `localhost`, e não `127.0.0.1`.
- **Faltou porta livre**: mude `BALCAO_PORTA_BASE` no `.env`.
- **Não mate processo para liberar porta.** A porta pode ser de outra cópia em uso. A subida encontra outra.
