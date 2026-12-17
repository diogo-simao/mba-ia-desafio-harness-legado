import fs from 'node:fs'

// Grava o resultado por arquivo em GATES_SAIDA. Teste pulado entra na lista: teste que não roda não protege nada.
export default class ReporterDosGates {
  onTestRunEnd(modulos, errosSoltos) {
    const arquivos = modulos.map((modulo) => {
      const problemas = modulo.errors().map((erro) => `não carregou: ${erro.message}`)
      for (const teste of modulo.children.allTests()) {
        const { state, errors } = teste.result()
        if (state === 'failed') problemas.push(`falhou: ${teste.fullName} (${errors?.[0]?.message ?? 'sem mensagem'})`)
        if (state === 'skipped') problemas.push(`não rodou: ${teste.fullName}`)
        if (state === 'pending') problemas.push(`não terminou: ${teste.fullName}`)
      }
      if (modulo.state() === 'failed' && problemas.length === 0) problemas.push('falhou sem dizer o motivo')
      return { arquivo: modulo.moduleId, problemas }
    })
    const soltos = errosSoltos.map((erro) => ({
      arquivo: erro.VITEST_TEST_PATH ?? null,
      mensagem: `erro fora de teste: ${erro.message}`,
    }))
    fs.writeFileSync(process.env.GATES_SAIDA, JSON.stringify({ arquivos, soltos }))
  }
}
