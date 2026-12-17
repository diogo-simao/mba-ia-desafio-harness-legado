import { services } from './composition-root'
import { env } from './config/env'
import { createApp } from './http/app'

createApp(services, env.WEB_ORIGIN).listen(env.PORT, () => {
  console.log(`API rodando na porta ${env.PORT}`)
})
