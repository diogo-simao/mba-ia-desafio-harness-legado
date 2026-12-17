# Gates

`./scripts/gates.sh` roda todas as verificações num container sem rede, não para na primeira falha e termina com uma linha por violação:

```
G4 api/src/http/routes/stats.ts  importa api/src/repositories/prisma.ts
```

O knip não acusa export em arquivo de teste, não olha CSS nem outros arquivos que não são código e não confere `optionalDependencies` e `peerDependencies`. Os gates completam essas partes da G10.

O código de saída é 1 quando há violação e 0 quando não há.

## Regras

| ID | Regra | Ferramenta | Verificação | Como corrigir |
|---|---|---|---|---|
| G1 | Zero erro de tipo em `api/` e `web/`, inclusive em `.js` e `.d.ts` | tsc | `tipos` | Acerte o tipo. `unknown` com checagem no lugar de `any`. |
| G2 | Lint sem erro nem aviso | ESLint com typescript-eslint | `lint` | Apague o que não é usado. Parâmetro obrigatório sem uso leva `_` na frente. |
| G3 | Testes unitários rodam e passam. Teste pulado conta como falha | Vitest | `testes` | Conserte ou apague o teste. |
| G4 | `http/` não importa Prisma nem repositório | dependency-cruiser | `dependencias` | Crie um serviço e receba ele na rota, por `composition-root.ts`. |
| G5 | Variável de ambiente só em `config/` | ESLint, regra própria | `lint` | Declare em `api/src/config/env.ts` ou `web/src/config/env.ts`. |
| G6 | `services/` não importa Express, Multer nem `http/`, nem por tipo | dependency-cruiser | `dependencias` | Receba dados simples. Lance `DomainError`. |
| G7 | `openai` só em `integrations/` | dependency-cruiser | `dependencias` | Use o `AiClient`. |
| G8 | `web/` não importa `api/`, nem por tipo | dependency-cruiser | `dependencias` | Declare o tipo em `web/src/domain/`. |
| G9 | Sem import circular, nem por tipo | dependency-cruiser | `dependencias` | Mova o que é comum para um terceiro arquivo. |
| G10 | Sem arquivo, export ou dependência sem uso | knip, com ESLint e busca por nome no que ele não vê | `codigo-morto` e `lint` | Apague. Se só o próprio arquivo usa, tire o `export`. |
| G11 | Sem endereço fixo em `api/src` e `web/src` | ESLint, regra própria | `lint` | Receba pelo config. |
| G12 | Só `repositories/` conhece o Prisma | dependency-cruiser | `dependencias` | Use os tipos de `domain/` e um repositório. |
| G13 | Sem comentário que cale ferramenta | busca por texto | `supressoes` | Corrija o código. |

## Motivo das regras próprias

**G11, endereço fixo.** O Balcão tinha `http://localhost:4000` escrito em três lugares do front, `http://localhost:5173` no CORS e `/tmp/balcao/uploads` nos anexos. Era isso que impedia duas cópias de rodarem juntas. O pior caso é o valor padrão: com `VITE_API_URL || 'http://localhost:4000'`, uma variável esquecida não dá erro, só faz o front de uma cópia gravar na API de outra. Por isso a regra vale também dentro de `config/`.

**G12, Prisma só no repositório.** A G4 protege só `http/`. O worker abria o próprio `PrismaClient`, sem passar por `config/` nem pelos repositórios, e repetia as consultas. Com a regra, o banco tem uma porta de entrada só, e trocar o esquema mexe numa pasta só.

**G13, supressão.** As outras regras valem pouco se um comentário as desliga. Além dos comentários do ESLint e do tsc, o knip ignora export marcado com `@public`, `@beta`, `@alias` ou `@internal`, e quase ninguém repara.

## Na dúvida, o gate falha

- Ferramenta que quebra ou devolve algo ilegível vira violação das regras dela.
- Arquivo de `api/src` ou `web/src` que tsc, ESLint, Vitest ou dependency-cruiser não olhou vira violação. Assim, um `exclude` na configuração não esconde arquivo.
- As únicas exceções são as pastas que definem a própria regra: `config/` na G5, `integrations/` na G7 e `repositories/` na G12.

O preço é que o gate falha também quando o problema é da ferramenta. O detalhe da linha diz qual foi.

## Como testar os gates

Faça isto sempre que mexer em `harness/`: uma opção errada desliga uma regra sem aviso. O `git status` precisa estar limpo, e as dependências, instaladas.

```bash
bash kit-gates/verificar.sh . "./scripts/gates.sh"
bash harness/kit/verificar.sh . "./scripts/gates.sh"
```

O primeiro é o kit que veio com o projeto. O segundo usa o mesmo programa com outras violações: as mesmas regras escritas de outras formas (import dinâmico, tipo inline, `require`, ciclo só de tipo) e as regras próprias. Para uma regra só, acrescente o ID no fim, como `G11`.

Para aplicar uma violação na mão:

```bash
cp harness/kit/violacoes/G12-a-prisma-no-worker/arquivos/api/src/jobs/limpeza.ts.modelo api/src/jobs/limpeza.ts
./scripts/gates.sh
rm api/src/jobs/limpeza.ts
```

## Hook

O `.githooks/pre-commit` roda todos os gates, inclusive tipo e lint, e bloqueia o commit quando algum falha. Ele bloqueia também quando um arquivo mudou depois do `git add`, porque os gates leem a pasta e o commit leva o stage.
