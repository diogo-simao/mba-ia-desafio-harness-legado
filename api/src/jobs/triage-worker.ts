import fs from 'fs'
import { services } from '../composition-root'
import { env } from '../config/env'

async function loop() {
  try {
    await services.triage.runOnce()
    // Sinal de vida para o healthcheck do container: só é renovado quando o ciclo termina bem.
    if (env.WORKER_HEARTBEAT_FILE) fs.writeFileSync(env.WORKER_HEARTBEAT_FILE, new Date().toISOString())
  } catch (err) {
    console.log('erro no worker', err)
  }
  setTimeout(loop, env.TRIAGE_INTERVAL_MS)
}

console.log(`worker de triagem rodando a cada ${env.TRIAGE_INTERVAL_MS}ms`)
loop()
