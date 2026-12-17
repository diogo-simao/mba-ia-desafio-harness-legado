import type { TicketCategory, TicketPriority, TicketStatus } from '../domain/ticket'
import { prisma } from './prisma'

type Count<T> = { value: T; total: number }

export interface StatsRepository {
  countByStatus(): Promise<Count<TicketStatus>[]>
  countByCategory(): Promise<Count<TicketCategory | null>[]>
  countByPriority(): Promise<Count<TicketPriority | null>[]>
}

export const statsRepository: StatsRepository = {
  async countByStatus() {
    const rows = await prisma.ticket.groupBy({ by: ['status'], _count: { _all: true } })
    return rows.map((row) => ({ value: row.status, total: row._count._all }))
  },

  async countByCategory() {
    const rows = await prisma.ticket.groupBy({ by: ['category'], _count: { _all: true } })
    return rows.map((row) => ({ value: row.category, total: row._count._all }))
  },

  async countByPriority() {
    const rows = await prisma.ticket.groupBy({ by: ['priority'], _count: { _all: true } })
    return rows.map((row) => ({ value: row.priority, total: row._count._all }))
  },
}
