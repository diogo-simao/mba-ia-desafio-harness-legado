import { describe, expect, it } from 'vitest'
import type { Ticket } from '../domain/ticket'
import { createAiClient } from '../integrations/ai-client'
import { SuggestionService } from './suggestion-service'

const ticket: Ticket = {
  id: 't1',
  title: 'Erro no login',
  description: 'Não consigo entrar no sistema',
  status: 'open',
  category: null,
  priority: null,
  triageStatus: 'pending',
  customerId: 'c1',
  assigneeId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
}

describe('SuggestionService', () => {
  const service = new SuggestionService(
    { getById: async () => ticket },
    { findById: async () => null },
    createAiClient({ mode: 'fake' }),
  )

  it('recusa cliente', async () => {
    await expect(service.suggestReply({ id: 'c1', role: 'customer' }, 't1')).rejects.toMatchObject({ code: 'forbidden' })
  })

  it('usa "cliente" quando o dono do chamado não existe', async () => {
    expect(await service.suggestReply({ id: 'a1', role: 'agent' }, 't1')).toBe(
      'Olá, cliente! Recebemos o seu chamado "Erro no login" e a nossa equipe já está analisando.',
    )
  })
})
