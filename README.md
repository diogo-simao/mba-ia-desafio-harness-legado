# Balcão

Central de chamados. Clientes abrem chamados, uma IA faz a triagem (categoria e prioridade) em segundo plano, atendentes assumem, respondem e resolvem, e o admin acompanha as estatísticas.

- `api/`: API em Express + Prisma e o worker de triagem.
- `web/`: front em React + Vite.
- `blackbox/`: testes caixa-preta da API.
- `harness/` e `scripts/`: gates e comandos de ambiente.
- `kit-gates/`: kit que testa os gates.

Quem vai mexer no código, pessoa ou agente, começa pelo [AGENTS.md](AGENTS.md).

## Como rodar

**Pré-requisitos:** Docker com `docker compose`, Git e Bash, no Linux, no macOS ou no WSL. O Node.js roda dentro dos containers.

```bash
./scripts/subir.sh
```

A primeira subida baixa as imagens e instala as dependências. As seguintes são bem mais rápidas. No fim, ela informa os endereços do front e da API, o banco, a pasta de anexos e o modo da IA desta cópia:

```
Balcão no ar
  Front:   http://localhost:14021
  API:     http://localhost:14020
  Banco:   balcao_3423374944 (Postgres só desta cópia, no container balcao-copia-a-3423374944-db-1)
  Anexos:  /home/voce/copia-a/.balcao/anexos
  IA:      modo fake
```

Pode rodar de novo sem derrubar. Para ter duas cópias ao mesmo tempo, crie uma worktree e rode o mesmo comando dentro dela.

| Para | Comando |
|---|---|
| Subir | `./scripts/subir.sh` |
| Derrubar esta cópia, mantendo os dados | `./scripts/derrubar.sh` |
| Derrubar e apagar banco e anexos | `./scripts/derrubar.sh --apagar-dados` |
| Rodar os gates | `./scripts/gates.sh` |
| Rodar a caixa-preta contra esta cópia | `./scripts/caixa-preta.sh` |

A IA vem em modo fake, que classifica por palavras-chave e não precisa de chave. Para usar a OpenAI, crie um `.env` na raiz com `AI_MODE=openai` e `OPENAI_API_KEY`, e suba de novo. Problemas comuns e outras opções estão em [docs/ambiente.md](docs/ambiente.md).

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## Gates

`./scripts/gates.sh` roda tudo, sem parar na primeira falha, e termina com uma linha por violação: o ID, o arquivo e o detalhe. O hook de pre-commit, que a subida ativa, roda o mesmo comando e bloqueia o commit quando ele falha.

| ID | Regra | Ferramenta |
|---|---|---|
| G1 | Zero erro de tipo em `api/` e `web/` | tsc |
| G2 | Lint sem erro e sem aviso, com variável e import sem uso e `any` explícito | ESLint com typescript-eslint |
| G3 | Testes unitários da API rodam e passam | Vitest |
| G4 | `api/src/http/` não importa Prisma nem repositório | dependency-cruiser |
| G5 | `process.env` e `import.meta.env` só em `config/` | ESLint, com regra própria |
| G6 | `api/src/services/` não importa Express, Multer nem `http/`, nem por tipo | dependency-cruiser |
| G7 | `openai` só em `api/src/integrations/` | dependency-cruiser |
| G8 | `web/` não importa `api/`, nem por tipo | dependency-cruiser |
| G9 | Nenhum import circular | dependency-cruiser |
| G10 | Nenhum arquivo, export ou dependência sem uso | knip, com ESLint e busca por nome no que ele não vê |
| **G11** | Nenhum endereço fixo (host local ou pasta temporária) no código | ESLint, com regra própria |
| **G12** | Só `api/src/repositories/` conhece o Prisma | dependency-cruiser |
| **G13** | Nenhum comentário que cale tsc, ESLint ou knip | busca por texto |

As três últimas são regras deste projeto:

- **G11**: o que impedia duas cópias juntas era endereço escrito no código, inclusive como valor padrão. Com um padrão, a variável esquecida não dá erro: o front de uma cópia passa a gravar na API de outra.
- **G12**: a G4 cobre só `http/`. O worker abria o próprio cliente do Prisma, fora do `config/` e dos repositórios.
- **G13**: um comentário bastaria para desligar qualquer outra regra.

### Exemplos de violação das regras próprias

Ficam em `harness/kit/violacoes/`, fora de `api/src` e `web/src`. Com o `git status` limpo, este comando planta cada um, roda os gates, confere a lista e desfaz:

```bash
bash harness/kit/verificar.sh . "./scripts/gates.sh" G11
bash harness/kit/verificar.sh . "./scripts/gates.sh" G12
bash harness/kit/verificar.sh . "./scripts/gates.sh" G13
```

Na mão, copie o arquivo sem o `.modelo`, rode os gates e apague:

```bash
cp harness/kit/violacoes/G11-a-endereco-fixo-na-api/arquivos/api/src/services/link-do-chamado.ts.modelo api/src/services/link-do-chamado.ts
./scripts/gates.sh
rm api/src/services/link-do-chamado.ts
```

Sem a regra no fim, o mesmo programa roda também variações da G1 à G10. O motivo e a correção de cada regra estão em [docs/gates.md](docs/gates.md).

## Decisões

### Isolamento das cópias

- **Um projeto Compose por cópia**, com nome calculado a partir do caminho da pasta. Containers, rede e volume ficam separados, e derrubar um não toca no outro.
- **Um Postgres por cópia**, em vez de várias bases no mesmo servidor. Gasta um pouco mais de memória e, em troca, nenhuma cópia depende de algo que outra pode derrubar. Ele não publica porta na máquina.
- **Tudo em container, inclusive os gates.** A versão do Node da máquina deixa de importar, e não sobra processo solto para matar. O preço é que cada rodada paga a partida de um container.
- **Portas achadas na hora e guardadas.** A busca começa num ponto que depende do caminho da cópia. Se outra cópia pegar a porta no meio do caminho, a subida escolhe outra.
- **Nenhum endereço tem valor padrão no código.** Sem a variável, API e front param com uma mensagem clara.
- **Instalação com `npm ci`**, que respeita o `package-lock.json`. Só `lodash` e `axios`, que ninguém usava, saíram dos locks.

### Violações que já existiam

- **G4 e G6**: as rotas viraram funções que recebem os serviços prontos, e `composition-root.ts` faz as ligações. Saúde e estatísticas ganharam serviço e repositório. Os serviços lançam `DomainError`, e só `http/errors.ts` conhece o status HTTP.
- **G5 e G11**: toda variável passa pelos dois `config/env.ts`.
- **G7**: a sugestão de resposta, que chamava a OpenAI dentro da rota, usa o cliente de `integrations/`. Havia dois textos de prompt, e ficou o da rota.
- **G8**: o front tem os próprios tipos em `web/src/domain/`.
- **G9**: a função que formata a referência do chamado foi para `domain/`, o que desfez o ciclo entre os serviços de chamado e de notificação.
- **G10**: saíram `legacy-sla.ts`, duas funções e duas dependências sem uso.
- **G1 e G2**: os `any` viraram tipos de domínio ou `unknown` com checagem.
- **G12**: o worker virou um laço que chama o `TriageService`.

### Documentação para agentes

O `CLAUDE.md` antigo tinha 114 linhas, citava comando e arquivo que não existiam e mandava matar processo com `kill -9` e usar `any` para não travar. Agora ele só aponta para o `AGENTS.md`, que é um índice curto. O detalhe foi para `docs/`, e o que era regra de código virou gate.

## Registro de incidentes

Os erros que agentes cometeram aqui, e o que mudou no harness por causa de cada um, estão em [docs/incidentes.md](docs/incidentes.md).
