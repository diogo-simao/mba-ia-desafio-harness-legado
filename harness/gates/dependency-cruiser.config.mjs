// O começo do nome de cada regra é o ID que aparece na lista final dos gates.
// GATES_PACOTE (api ou web) escolhe o tsconfig.

// Casa o pacote resolvido em node_modules, os tipos dele em @types e o nome cru, quando não resolve.
const pacote = (...nomes) => `(^|node_modules/(@types/)?)(${nomes.join('|')})(/|$)`

/** @type {import('dependency-cruiser').IConfiguration} */
export default {
  forbidden: [
    {
      name: 'G4-http-sem-banco',
      comment: 'Rota fala com serviço. Quem fala com o banco é o repositório.',
      severity: 'error',
      from: { path: '^api/src/http/' },
      to: { path: [pacote('@prisma/client', '\\.prisma'), '^api/src/repositories/'] },
    },
    {
      name: 'G6-servico-sem-http',
      comment: 'Serviço não conhece Express, Multer nem nada de http/. Para erro de negócio, use domain/errors.ts.',
      severity: 'error',
      from: { path: '^api/src/services/' },
      to: { path: [pacote('express', 'express-serve-static-core', 'multer'), '^api/src/http/'] },
    },
    {
      name: 'G7-openai-so-em-integrations',
      comment: 'Use o AiClient de api/src/integrations/ai-client.ts.',
      severity: 'error',
      from: { path: '^api/', pathNot: '^api/src/integrations/' },
      to: { path: pacote('openai') },
    },
    {
      name: 'G8-front-sem-api',
      comment: 'O front conhece a API pelo HTTP. Os tipos dele ficam em web/src/domain/.',
      severity: 'error',
      from: { path: '^web/' },
      to: { path: '(^|\\.\\./)api/' , pathNot: '^web/' },
    },
    {
      name: 'G9-sem-ciclo',
      comment: 'Mova o que os dois lados usam para um terceiro módulo (em geral, domain/).',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'G12-prisma-so-no-repositorio',
      comment: 'Só api/src/repositories/ conhece o Prisma. Fora dele, use os tipos de domain/ e os repositórios.',
      severity: 'error',
      from: { path: '^api/src/', pathNot: '^api/src/repositories/' },
      to: { path: pacote('@prisma/client', '\\.prisma') },
    },
  ],
  options: {
    tsConfig: { fileName: `${process.env.GATES_PACOTE}/tsconfig.json` },
    // Sem isto, o import só de tipo some antes da análise e G6 e G8 deixam passar.
    tsPreCompilationDeps: true,
    doNotFollow: { path: 'node_modules' },
  },
}
