# AGENTS.md

Balcão: central de chamados. API (Express + Prisma + Postgres), worker de triagem por IA e front (React + Vite).
Este arquivo é o índice. O detalhe está nos documentos da última seção.

## Comandos

Só exigem Docker, Git e Bash. Rode da raiz da sua cópia (clone ou worktree).

| Para | Comando |
|---|---|
| Subir tudo, com migrations e seed (pode repetir) | `./scripts/subir.sh` |
| Derrubar esta cópia | `./scripts/derrubar.sh` (`--apagar-dados` zera banco e anexos) |
| Rodar os gates | `./scripts/gates.sh` |
| Só algumas verificações | `./scripts/gates.sh --so tipos,lint` |
| Caixa-preta contra a sua cópia no ar | `./scripts/caixa-preta.sh` |
| Integração com o banco | `./scripts/integracao.sh` |

A subida informa as portas, o banco e a pasta de anexos da sua cópia. Não presuma porta: leia a saída.
API e worker recarregam sozinhos quando o código muda.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## Regras de camada

- `api/src/http/` chama serviço. Não importa repositório nem Prisma.
- `api/src/services/` tem a regra de negócio. Não conhece Express, Multer nem `api/src/http/`. Erro de negócio é `DomainError`.
- `api/src/repositories/` é o único lugar com Prisma, e `api/src/integrations/` é o único com `openai`.
- `api/src/composition-root.ts` liga serviço, repositório e configuração.
- Variável de ambiente só em `api/src/config/` e `web/src/config/`. Endereço, porta e pasta nunca ficam fixos no código.
- `web/` não importa nada de `api/`. Os tipos do front ficam em `web/src/domain/`.

## Antes de dizer que terminou

1. `./scripts/gates.sh` sem violação. O hook roda o mesmo comando no commit.
2. Mexeu na API ou no worker: `./scripts/caixa-preta.sh` passando. O comportamento da API não muda.
3. Não cale regra com comentário nem tire arquivo da verificação: corrija o código.
4. Errou algo que o harness deixou passar? Registre em `docs/incidentes.md` e mude o harness.

## Onde está o detalhe

- `docs/gates.md`: cada regra, o motivo, como corrigir e como testar os próprios gates.
- `docs/ambiente.md`: isolamento entre cópias, portas, dependências, logs, banco e problemas comuns.
- `docs/incidentes.md`: erros de agentes e o que mudou no harness por causa deles.
- `README.md`: visão geral para pessoas.
