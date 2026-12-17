// Regras de lint do Balcão que não existem prontas no ESLint.

function nomeEstatico(membro) {
  if (!membro.computed) return membro.property.name
  if (membro.property.type === 'Literal') return String(membro.property.value)
  if (membro.property.type === 'TemplateLiteral' && membro.property.expressions.length === 0) {
    return membro.property.quasis[0].value.cooked
  }
  return null
}

// `x.algo` só é seguro quando dá para ler o nome e ele não é `env`. Guardar o objeto numa
// variável, desestruturar ou usar nome calculado esconde o env, então conta como uso.
function escondeOuLeEnv(no) {
  const pai = no.parent
  if (pai.type === 'UnaryExpression' && pai.operator === 'typeof') return false
  if (pai.type === 'MemberExpression' && pai.object === no) {
    const nome = nomeEstatico(pai)
    return nome === null || nome === 'env'
  }
  if (pai.type === 'TSQualifiedName' && pai.left === no) return pai.right.name === 'env'
  return true
}

const OBJETO_GLOBAL = new Set(['globalThis', 'global'])

const g5EnvNaApi = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      env: 'process.env só em api/src/config/. Declare a variável em api/src/config/env.ts e importe de lá.',
      modulo: 'Importar o módulo process dá acesso ao env fora de api/src/config/. Use o config.',
    },
  },
  create(context) {
    const doModuloProcess = (origem) =>
      origem?.type === 'Literal' && (origem.value === 'process' || origem.value === 'node:process')
    const noModulo = (no) => {
      if (doModuloProcess(no.source)) context.report({ node: no, messageId: 'modulo' })
    }
    return {
      ImportDeclaration: noModulo,
      ImportExpression: noModulo,
      ExportNamedDeclaration: noModulo,
      ExportAllDeclaration: noModulo,
      TSExternalModuleReference(no) {
        if (doModuloProcess(no.expression)) context.report({ node: no, messageId: 'modulo' })
      },
      'CallExpression[callee.name="require"]'(no) {
        if (doModuloProcess(no.arguments[0])) context.report({ node: no, messageId: 'modulo' })
      },
      MemberExpression(no) {
        if (no.object.type === 'Identifier' && OBJETO_GLOBAL.has(no.object.name) && nomeEstatico(no) === 'process') {
          if (escondeOuLeEnv(no)) context.report({ node: no, messageId: 'env' })
        }
      },
      'VariableDeclarator[id.type="ObjectPattern"][init.type="Identifier"]'(no) {
        if (!OBJETO_GLOBAL.has(no.init.name)) return
        if (no.id.properties.some((p) => p.type === 'Property' && p.key.name === 'process')) {
          context.report({ node: no, messageId: 'env' })
        }
      },
      'Program:exit'() {
        const escopo = context.sourceCode.scopeManager.globalScope
        const referencias = [
          ...escopo.through,
          ...(escopo.set.get('process')?.defs.length === 0 ? escopo.set.get('process').references : []),
        ]
        for (const { identifier } of referencias) {
          if (identifier.name === 'process' && escondeOuLeEnv(identifier)) {
            context.report({ node: identifier, messageId: 'env' })
          }
        }
      },
    }
  },
}

const g5EnvNoFront = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      env: 'import.meta.env só em web/src/config/. Declare a variável em web/src/config/env.ts e importe de lá.',
    },
  },
  create(context) {
    return {
      MetaProperty(no) {
        if (no.meta.name === 'import' && escondeOuLeEnv(no)) context.report({ node: no, messageId: 'env' })
      },
    }
  },
}

const ENDERECO_FIXO = /\blocalhost\b|\b127\.0\.0\.1\b|\b0\.0\.0\.0\b|\[::1\]|^\/(?:tmp|var\/tmp)(?:\/|$)/i

const g11EnderecoFixo = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      fixo: 'Endereço fixo "{{texto}}": com duas cópias no ar, as duas usariam o mesmo. Receba pelo config.',
    },
  },
  create(context) {
    const conferir = (no, texto) => {
      if (typeof texto === 'string' && ENDERECO_FIXO.test(texto)) {
        context.report({ node: no, messageId: 'fixo', data: { texto: texto.slice(0, 60) } })
      }
    }
    return {
      Literal: (no) => conferir(no, no.value),
      TemplateElement: (no) => conferir(no, no.value.cooked),
    }
  },
}

// O knip trata arquivo de teste como entrada e não acusa export sem uso dentro dele.
const g10TesteSemExport = {
  meta: {
    type: 'problem',
    schema: [],
    messages: { exporta: 'Export em arquivo de teste não tem quem use. Mova o que é comum para outro arquivo.' },
  },
  create(context) {
    const acusar = (no) => context.report({ node: no, messageId: 'exporta' })
    return { ExportNamedDeclaration: acusar, ExportDefaultDeclaration: acusar, ExportAllDeclaration: acusar }
  },
}

export default {
  rules: {
    'g5-env-na-api': g5EnvNaApi,
    'g5-env-no-front': g5EnvNoFront,
    'g10-teste-sem-export': g10TesteSemExport,
    'g11-endereco-fixo': g11EnderecoFixo,
  },
}
