import { describe, expect, it } from 'vitest'
import type { Ticket } from '../domain/ticket'
import { createAiClient } from '../integrations/ai-client'
import type { TicketUpdate } from '../repositories/ticket-repository'
import { TriageService } from './triage-service'

function pending(id: string, title: string): Ticket {
  const now = new Date()
  return {
    id,
    title,
    description: 'Paguei duas vezes a mesma fatura.',
    status: 'open',
    category: null,
    priority: null,
    triageStatus: 'pending',
    customerId: 'c1',
    assigneeId: null,
    createdAt: now,
    updatedAt: now,
  }
}

describe('TriageService', () => {
  it('tria o lote e segue adiante quando um chamado falha', async () => {
    const queue = [pending('t1', 'Teste [falha-ia]'), pending('t2', 'Fatura em dobro, urgente')]
    const updates: Record<string, TicketUpdate> = {}
    const service = new TriageService(
      {
        listPendingTriage: async () => queue,
        update: async (id, data) => {
          updates[id] = data
          return { ...queue[0], ...data }
        },
      },
      createAiClient({ mode: 'fake' }),
    )

    await service.runOnce()

    expect(updates).toEqual({
      t1: { triageStatus: 'failed' },
      t2: { category: 'billing', priority: 'urgent', triageStatus: 'done' },
    })
  })
})
