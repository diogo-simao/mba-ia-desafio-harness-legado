# Registro de incidentes

Erros reais de agentes neste repositório e o que mudou no harness para cada um não se repetir. Todos os desta lista são do Claude Code, na instalação do harness, em 16/12/2026.

Para registrar outro: o que aconteceu, a mudança no harness e o hash do commit dela. Se a mudança for num gate, inclua também uma violação em `harness/kit/violacoes/`.

## 1. Caminho de executável escrito de memória

**O que aconteceu.** O agente escreveu em `harness/gates/rodar.mjs` o caminho `dependency-cruiser/bin/dependency-cruise.mjs` sem conferir. O arquivo se chama `dependency-cruiser.mjs`. Na primeira rodada, G4, G6, G7, G8, G9 e G12 não foram verificadas. O erro apareceu porque ferramenta que quebra já contava como violação; sem isso, seis regras teriam ficado desligadas com o gate passando.

**O que mudou.** O `rodar.mjs` lê o caminho no campo `bin` do `package.json` do pacote instalado e para se o comando não existir.

**Commit:** `0b8ccdaf75181d7c1e2614a3c414feaa9f1723ee`

## 2. Opção do knip que não cobria o que o agente supôs

**O que aconteceu.** O agente ligou `includeEntryExports` no knip e deu como coberto todo export sem uso. Um export sem uso dentro de um `*.test.ts` passou com código 0: o knip não acusa export em arquivo que ele descobre pelo plugin do Vitest. Quem mostrou foi a violação `G10-f-export-no-arquivo-de-teste`.

**O que mudou.** Uma regra de lint própria, `balcao/g10-teste-sem-export`, acusa qualquer export em arquivo de teste, com o ID G10.

**Commit:** `ce3b46e8791e028f29dcbea0029d0e1ac89ae943`

## 3. Lacuna conhecida e deixada de lado

**O que aconteceu.** Ao montar o gate de tipos, o agente percebeu que o `skipLibCheck` do projeto pula todo `.d.ts`, e não só os de terceiros. Achou o caso improvável e seguiu, enquanto `docs/gates.md` prometia que nenhum arquivo ficava fora da verificação. Um `.d.ts` com tipo inexistente em `api/src/domain/` passou sem erro da G1. Na mesma rodada, uma dependência em `optionalDependencies` também passou, porque o knip não confere esse campo.

**O que mudou.** Os gates rodam o tsc com `skipLibCheck` desligado e descartam só o que vem de `node_modules`. Dependência em `optionalDependencies`, `peerDependencies` ou `bundleDependencies` vira violação da G10. Entrou a violação `G01-f-declaracao-de-tipo`.

**Commit:** `0ae1d50c1c5c3b081afb4142524832d22d538299`

## 4. Configuração aceita e sem efeito

**O que aconteceu.** Para o knip acusar CSS sem uso, o agente acrescentou `css` ao padrão de arquivos dele. O knip aceitou sem aviso e continuou sem olhar CSS. A violação `G10-h-css-sem-uso` saiu como não barrada.

**O que mudou.** A opção sem efeito saiu. O `rodar.mjs` acusa na G10 todo arquivo de `src/` que não é código e que nenhum outro arquivo do pacote cita.

**Commit:** `1f8c9a514defb48ae0ea4e2d20acba40587f0e2e`
