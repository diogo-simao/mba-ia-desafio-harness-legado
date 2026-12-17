import { z } from 'zod'

// Endereços (banco, front, pasta de anexos e porta) não têm valor padrão de propósito: cada cópia
// do projeto tem os seus, e um padrão faria duas cópias dividirem recurso sem ninguém perceber.
const schema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().positive(),
  WEB_ORIGIN: z.string().min(1),
  UPLOAD_DIR: z.string().min(1),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  JWT_SECRET: z.string().min(1).default('dev-secret'),
  AI_MODE: z.enum(['fake', 'openai']).default('fake'),
  OPENAI_API_KEY: z.string().optional(),
  TRIAGE_INTERVAL_MS: z.coerce.number().int().positive().default(2000),
  WORKER_HEARTBEAT_FILE: z.string().optional(),
})

export const env = schema.parse(process.env)
