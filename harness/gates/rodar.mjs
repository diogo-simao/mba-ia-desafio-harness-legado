// Orquestrador dos gates. Roda todas as verificações, junta o que cada ferramenta achou e termina
// com uma linha por violação: `<ID> <arquivo>  <detalhe>`. Uso: ./scripts/gates.sh [--so tipos,lint]
//
// Princípio: na dúvida, falha. Ferramenta que quebra, saída que não dá para ler e arquivo que a
// ferramenta não olhou viram violação, para um erro de configuração não desligar regra em silêncio.
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const RAIZ = path.resolve(import.meta.dirname, '../..')
const CODIGO = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/
const TESTE = /^api\/src\/.*\.test\.ts$/
const PARALELO = Number(process.env.GATES_PARALELO || 2)

const relativo = (arquivo, base = RAIZ) => path.relative(RAIZ, path.resolve(base, arquivo)).split(path.sep).join('/')
const umaLinha = (texto) => String(texto).replace(/\s+/g, ' ').trim().slice(0, 200)
const violacao = (id, arquivo, detalhe = '') => ({ id, arquivo, detalhe: umaLinha(detalhe) })

function listar(pasta) {
  return fs.readdirSync(path.join(RAIZ, pasta), { withFileTypes: true }).flatMap((item) => {
    if (item.name === 'node_modules' || item.name === 'dist') return []
    const caminho = `${pasta}/${item.name}`
    return item.isDirectory() ? listar(caminho) : [caminho]
  })
}

// O caminho do executável vem do package.json do pacote instalado: ele muda de uma versão para outra.
function executavel(pasta, pacote, comando = pacote) {
  const base = path.join(RAIZ, pasta, 'node_modules', pacote)
  const { bin } = JSON.parse(fs.readFileSync(path.join(base, 'package.json'), 'utf8'))
  const caminho = typeof bin === 'string' ? bin : bin?.[comando]
  if (!caminho) throw new Error(`${pacote} não tem o comando ${comando}`)
  return path.join(base, caminho)
}

function rodar(bin, args, { cwd = RAIZ, env = {} } = {}) {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [bin, ...args],
      { cwd, env: { ...process.env, ...env, NO_COLOR: '1' }, maxBuffer: 256 * 1024 * 1024 },
      (erro, stdout, stderr) => {
        resolve({ codigo: erro ? (typeof erro.code === 'number' ? erro.code : (erro.signal ?? 'erro')) : 0, stdout, stderr })
      },
    )
  })
}

function json(saida, ferramenta) {
  try {
    return JSON.parse(saida.stdout)
  } catch {
    throw new Error(`${ferramenta} não devolveu JSON (código ${saida.codigo}): ${saida.stderr || saida.stdout}`)
  }
}

// Arquivo de código em api/src ou web/src que a ferramenta não olhou conta como violação.
const naoVistos = (id, ferramenta, vistos, esperados) =>
  esperados.filter((a) => !vistos.has(a)).map((a) => violacao(id, a, `${ferramenta} não verificou este arquivo`))

const fontes = { api: listar('api/src').filter((a) => CODIGO.test(a)), web: listar('web/src').filter((a) => CODIGO.test(a)) }

async function tipos() {
  const achados = []
  const vistos = new Set()
  for (const projeto of ['api/tsconfig.json', 'api/tsconfig.node.json', 'web/tsconfig.json']) {
    const pacote = path.join(RAIZ, projeto.split('/')[0])
    const tsc = executavel(projeto.split('/')[0], 'typescript', 'tsc')
    // Com skipLibCheck, o tsc não confere nem os .d.ts do projeto. Aqui ele confere, e os de terceiros ficam de fora.
    const opcoes = ['--noEmit', '--pretty', 'false', '--listFiles', '--skipLibCheck', 'false']
    const saida = await rodar(tsc, [...opcoes, '-p', path.join(RAIZ, projeto)], { cwd: pacote })
    let erros = 0
    for (const linha of saida.stdout.split('\n')) {
      const erro = /^(.+?)\((\d+),\d+\): error (TS\d+: .*)$/.exec(linha)
      if (erro) {
        const arquivo = relativo(erro[1], pacote)
        if (!arquivo.includes('node_modules/')) achados.push(violacao('G1', arquivo, `linha ${erro[2]}: ${erro[3]}`))
      } else if (/^error TS\d+/.test(linha)) achados.push(violacao('G1', projeto, linha))
      else {
        if (path.isAbsolute(linha)) vistos.add(relativo(linha))
        continue
      }
      erros++
    }
    if (saida.codigo !== 0 && erros === 0) {
      throw new Error(`tsc em ${projeto} saiu com ${saida.codigo}: ${saida.stderr || saida.stdout.slice(-300)}`)
    }
  }
  return [...achados, ...naoVistos('G1', 'o tsc', vistos, [...fontes.api, ...fontes.web])]
}

const REGRA_DO_LINT = {
  'balcao/g5-env-na-api': 'G5',
  'balcao/g5-env-no-front': 'G5',
  'balcao/g10-teste-sem-export': 'G10',
  'balcao/g11-endereco-fixo': 'G11',
}

async function lint() {
  const saida = await rodar(executavel('harness', 'eslint'), [
    '--config',
    'harness/gates/eslint.config.mjs',
    '--format',
    'json',
    'api',
    'web',
  ])
  const arquivos = json(saida, 'eslint')
  const achados = arquivos.flatMap((a) =>
    a.messages.map((m) =>
      violacao(REGRA_DO_LINT[m.ruleId] ?? 'G2', relativo(a.filePath), `linha ${m.line}: ${m.message} [${m.ruleId ?? 'eslint'}]`),
    ),
  )
  const vistos = new Set(arquivos.map((a) => relativo(a.filePath)))
  return [...achados, ...naoVistos('G2', 'o eslint', vistos, [...fontes.api, ...fontes.web])]
}

async function testes() {
  const resultado = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gates-')), 'vitest.json')
  const api = path.join(RAIZ, 'api')
  const saida = await rodar(
    executavel('api', 'vitest'),
    ['run', '--config', 'vitest.config.mts', `--reporter=${path.join(RAIZ, 'harness/gates/vitest-reporter.mjs')}`],
    { cwd: api, env: { GATES_SAIDA: resultado } },
  )
  if (!fs.existsSync(resultado)) throw new Error(`vitest saiu com ${saida.codigo} sem resultado: ${saida.stderr || saida.stdout}`)
  const { arquivos, soltos } = JSON.parse(fs.readFileSync(resultado, 'utf8'))
  const achados = [
    ...arquivos.flatMap((a) => a.problemas.map((p) => violacao('G3', relativo(a.arquivo), p))),
    ...soltos.map((s) => violacao('G3', s.arquivo ? relativo(s.arquivo) : 'api', s.mensagem)),
    ...naoVistos('G3', 'o vitest', new Set(arquivos.map((a) => relativo(a.arquivo))), fontes.api.filter((a) => TESTE.test(a))),
  ]
  if (saida.codigo !== 0 && achados.length === 0) throw new Error(`vitest saiu com ${saida.codigo}: ${saida.stderr || saida.stdout}`)
  return achados
}

async function dependencias() {
  const achados = []
  for (const pacote of ['api', 'web']) {
    const alvos = pacote === 'api' ? ['api/src'] : listar('web').filter((a) => CODIGO.test(a))
    const saida = await rodar(
      executavel('harness', 'dependency-cruiser', 'depcruise'),
      ['--config', 'harness/gates/dependency-cruiser.config.mjs', '--output-type', 'json', ...alvos],
      { env: { GATES_PACOTE: pacote } },
    )
    const { modules, summary } = json(saida, 'dependency-cruiser')
    for (const v of summary.violations) {
      const id = v.rule.name.split('-')[0]
      if (v.cycle) {
        const volta = [v.from, ...v.cycle.map((c) => c.name)]
        // Cada arquivo do ciclo ganha a sua linha: qualquer um deles pode ser o lugar certo para cortar.
        for (const arquivo of new Set(volta)) achados.push(violacao(id, arquivo, `import circular: ${volta.join(' -> ')}`))
      } else {
        achados.push(violacao(id, v.from, `importa ${v.to}`))
      }
    }
    achados.push(...naoVistos('G9', 'o dependency-cruiser', new Set(modules.map((m) => m.source)), fontes[pacote]))
  }
  return achados
}

const TIPOS_DO_KNIP = {
  files: 'arquivo sem uso',
  dependencies: 'dependência sem uso',
  devDependencies: 'dependência de desenvolvimento sem uso',
  optionalPeerDependencies: 'dependência opcional sem uso',
  exports: 'export sem uso',
  types: 'tipo exportado sem uso',
  nsExports: 'export de namespace sem uso',
  nsTypes: 'tipo de namespace sem uso',
  enumMembers: 'membro de enum sem uso',
  namespaceMembers: 'membro de namespace sem uso',
  duplicates: 'export duplicado',
}

// API e front são aplicações: nada depende deles, e o knip não confere estes campos.
const CAMPOS_SEM_USO = ['peerDependencies', 'optionalDependencies', 'bundleDependencies', 'bundledDependencies']

async function codigoMorto() {
  const achados = []
  for (const pacote of ['api', 'web']) {
    const pasta = path.join(RAIZ, pacote)
    const manifesto = JSON.parse(fs.readFileSync(path.join(pasta, 'package.json'), 'utf8'))
    for (const campo of CAMPOS_SEM_USO) {
      const nomes = Array.isArray(manifesto[campo]) ? manifesto[campo] : Object.keys(manifesto[campo] ?? {})
      for (const nome of nomes) {
        achados.push(violacao('G10', `${pacote}/package.json`, `dependência sem uso: ${nome} (em ${campo}; use dependencies)`))
      }
    }
    // O knip só vê código. CSS, JSON e imagem contam como usados quando alguém do pacote cita o nome do arquivo.
    const textos = listar(`${pacote}/src`).map((arquivo) => ({ arquivo, texto: fs.readFileSync(path.join(RAIZ, arquivo), 'utf8') }))
    for (const { arquivo } of textos.filter((t) => !CODIGO.test(t.arquivo))) {
      const citado = textos.some((t) => t.arquivo !== arquivo && t.texto.includes(path.basename(arquivo)))
      if (!citado) achados.push(violacao('G10', arquivo, 'arquivo sem uso: ninguém cita o nome dele'))
    }
    const saida = await rodar(
      executavel('harness', 'knip'),
      ['--config', `../harness/gates/knip.${pacote}.json`, '--reporter', 'json', '--no-progress'],
      { cwd: pasta },
    )
    const { issues } = json(saida, 'knip')
    if (!Array.isArray(issues)) throw new Error('knip mudou o formato do JSON: faltou "issues"')
    for (const issue of issues) {
      for (const [tipo, descricao] of Object.entries(TIPOS_DO_KNIP)) {
        for (const item of issue[tipo] ?? []) {
          const nomes = [item].flat().map((i) => i.name).join(', ')
          achados.push(violacao('G10', relativo(issue.file, pasta), tipo === 'files' ? descricao : `${descricao}: ${nomes}`))
        }
      }
    }
  }
  return achados
}

// Comentários que calam tsc, ESLint ou knip (que ignora export marcado com @public, @beta ou @alias).
const SUPRESSAO = /eslint-(?:disable|enable)|@ts-(?:ignore|expect-error|nocheck)|@(?:public|beta|alias|internal)\b/

async function supressoes() {
  return [...listar('api/src'), ...listar('web/src')].flatMap((arquivo) =>
    fs
      .readFileSync(path.join(RAIZ, arquivo), 'utf8')
      .split('\n')
      .flatMap((linha, i) => {
        const achado = SUPRESSAO.exec(linha)
        return achado ? [violacao('G13', arquivo, `linha ${i + 1}: comentário de supressão "${achado[0]}"`)] : []
      }),
  )
}

const VERIFICACOES = [
  { nome: 'tipos', ferramenta: 'tsc', regras: ['G1'], rodar: tipos },
  { nome: 'lint', ferramenta: 'ESLint', regras: ['G2', 'G5', 'G10', 'G11'], rodar: lint },
  { nome: 'testes', ferramenta: 'Vitest', regras: ['G3'], rodar: testes },
  { nome: 'dependencias', ferramenta: 'dependency-cruiser', regras: ['G4', 'G6', 'G7', 'G8', 'G9', 'G12'], rodar: dependencias },
  { nome: 'codigo-morto', ferramenta: 'knip', regras: ['G10'], rodar: codigoMorto },
  { nome: 'supressoes', ferramenta: 'busca por texto', regras: ['G13'], rodar: supressoes },
]

function escolher(args) {
  if (args.length === 0) return VERIFICACOES
  const nomes = args.length === 2 && args[0] === '--so' ? args[1].split(',') : []
  const escolhidas = VERIFICACOES.filter((v) => nomes.includes(v.nome))
  if (nomes.length === 0 || escolhidas.length !== nomes.length) {
    console.error(`Uso: ./scripts/gates.sh [--so ${VERIFICACOES.map((v) => v.nome).join(',')}]`)
    process.exit(2)
  }
  return escolhidas
}

const escolhidas = escolher(process.argv.slice(2))
const fila = [...escolhidas]
const achados = []

async function trabalhar() {
  for (let v = fila.shift(); v; v = fila.shift()) {
    const inicio = Date.now()
    let resultado
    try {
      resultado = await v.rodar()
    } catch (erro) {
      resultado = v.regras.map((id) => violacao(id, 'harness/gates', `a verificação não terminou: ${erro.message}`))
    }
    achados.push(...resultado)
    const tempo = ((Date.now() - inicio) / 1000).toFixed(1)
    const situacao = resultado.length === 0 ? 'ok' : `${resultado.length} violação(ões)`
    console.log(`[${v.nome}] ${v.ferramenta}, ${v.regras.join(' ')}: ${situacao} (${tempo}s)`)
  }
}
await Promise.all(Array.from({ length: PARALELO }, trabalhar))

if (achados.length === 0) {
  console.log(`\nGates: nenhuma violação (${new Set(escolhidas.flatMap((v) => v.regras)).size} regras).`)
} else {
  const linhas = new Set(
    achados
      .sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)) || a.arquivo.localeCompare(b.arquivo))
      .map((v) => `${v.id} ${v.arquivo}${v.detalhe ? `  ${v.detalhe}` : ''}`),
  )
  console.log(`\nGates: ${linhas.size} violação(ões). O que fazer em cada regra: docs/gates.md\n`)
  for (const linha of linhas) console.log(linha)
  process.exitCode = 1
}
