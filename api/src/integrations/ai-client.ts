import OpenAI from 'openai'
import { TICKET_CATEGORIES, TICKET_PRIORITIES, type TicketCategory, type TicketPriority } from '../domain/ticket'

type Classification = {
  category: TicketCategory
  priority: TicketPriority
}

type TicketInput = {
  title: string
  description: string
}

type ReplyInput = {
  customerName: string
  title: string
  description: string
}

export interface AiClient {
  classify(ticket: TicketInput): Promise<Classification>
  suggestReply(input: ReplyInput): Promise<string>
}

const MODEL = 'gpt-4o-mini'

function normalize(text: string) {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

function containsAny(text: string, words: string[]) {
  return words.some((w) => text.includes(w))
}

export function classifyFake(ticket: TicketInput): Classification {
  if (ticket.title.toLowerCase().includes('[falha-ia]')) {
    throw new Error('classificacao falhou')
  }
  const text = normalize(`${ticket.title} ${ticket.description}`)

  let category: TicketCategory = 'other'
  if (containsAny(text, ['fatura', 'cobranca', 'boleto', 'pagamento', 'reembolso'])) category = 'billing'
  else if (containsAny(text, ['senha', 'login', 'acesso', 'conta bloqueada'])) category = 'account'
  else if (containsAny(text, ['erro', 'bug', 'falha', 'nao funciona', 'travou'])) category = 'technical'

  let priority: TicketPriority = 'medium'
  if (containsAny(text, ['urgente', 'fora do ar', 'parado'])) priority = 'urgent'
  else if (containsAny(text, ['nao consigo', 'bloquead'])) priority = 'high'
  else if (containsAny(text, ['duvida', 'sugestao'])) priority = 'low'

  return { category, priority }
}

export function suggestReplyFake(input: Pick<ReplyInput, 'customerName' | 'title'>) {
  return `Olá, ${input.customerName}! Recebemos o seu chamado "${input.title}" e a nossa equipe já está analisando.`
}

async function classifyWithOpenAI(openai: OpenAI, ticket: TicketInput): Promise<Classification> {
  const completion = await openai.chat.completions.create({
    model: MODEL,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content:
          'Você classifica chamados de suporte. Responda só com JSON no formato {"category": "...", "priority": "..."}. ' +
          `category: ${TICKET_CATEGORIES.join(', ')}. priority: ${TICKET_PRIORITIES.join(', ')}.`,
      },
      { role: 'user', content: `Título: ${ticket.title}\n\nDescrição: ${ticket.description}` },
    ],
  })
  const data = JSON.parse(completion.choices[0].message.content || '{}')
  if (!TICKET_CATEGORIES.includes(data.category) || !TICKET_PRIORITIES.includes(data.priority)) {
    throw new Error('resposta da IA fora do formato')
  }
  return { category: data.category, priority: data.priority }
}

async function suggestReplyWithOpenAI(openai: OpenAI, input: ReplyInput) {
  const completion = await openai.chat.completions.create({
    model: MODEL,
    messages: [
      {
        role: 'system',
        content: 'Você é um atendente de suporte. Escreva uma resposta curta e educada, em português, para o chamado.',
      },
      { role: 'user', content: `Cliente: ${input.customerName}\nTítulo: ${input.title}\n\n${input.description}` },
    ],
  })
  return completion.choices[0].message.content || ''
}

export function createAiClient(config: { mode: 'fake' | 'openai'; apiKey?: string }): AiClient {
  if (config.mode === 'openai') {
    // O cliente nasce a cada chamada: sem chave, quem falha é a chamada, e não a subida da API.
    const openai = () => new OpenAI({ apiKey: config.apiKey })
    return {
      classify: async (ticket) => classifyWithOpenAI(openai(), ticket),
      suggestReply: async (input) => suggestReplyWithOpenAI(openai(), input),
    }
  }
  return {
    classify: async (ticket) => classifyFake(ticket),
    suggestReply: async (input) => suggestReplyFake(input),
  }
}
