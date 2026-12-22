import type { AiClient } from '../integrations/ai-client'
import type { TicketRepository } from '../repositories/ticket-repository'

const BATCH_SIZE = 10

export class TriageService {
  constructor(
    private tickets: Pick<TicketRepository, 'listPendingTriage' | 'update'>,
    private ai: Pick<AiClient, 'classify'>,
  ) {}

  async runOnce() {
    for (const ticket of await this.tickets.listPendingTriage(BATCH_SIZE)) {
      try {
        const result = await this.ai.classify(ticket)
        await this.tickets.update(ticket.id, {
          category: result.category,
          priority: result.priority,
          triageStatus: 'done',
        })
        console.log(`chamado ${ticket.id} triado: ${result.category}/${result.priority}`)
      } catch (err) {
        console.log(`falha na triagem do chamado ${ticket.id}: ${err instanceof Error ? err.message : String(err)}`)
        await this.tickets.update(ticket.id, { triageStatus: 'failed' })
      }
    }
  }
}
