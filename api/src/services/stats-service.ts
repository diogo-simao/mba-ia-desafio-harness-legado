import type { StatsRepository } from '../repositories/stats-repository'

export class StatsService {
  constructor(private stats: StatsRepository) {}

  async summary() {
    const [statusRows, categoryRows, priorityRows] = await Promise.all([
      this.stats.countByStatus(),
      this.stats.countByCategory(),
      this.stats.countByPriority(),
    ])

    const byStatus = { open: 0, in_progress: 0, resolved: 0 }
    for (const row of statusRows) byStatus[row.value] = row.total

    const byCategory = { billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 }
    for (const row of categoryRows) byCategory[row.value ?? 'untriaged'] = row.total

    const byPriority = { low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 }
    for (const row of priorityRows) byPriority[row.value ?? 'untriaged'] = row.total

    return { byStatus, byCategory, byPriority }
  }
}
