import type { Reply } from '../domain/ticket'
import { prisma } from './prisma'

export interface ReplyRepository {
  create(data: Pick<Reply, 'ticketId' | 'authorId' | 'body'>): Promise<Reply>
}

export const replyRepository: ReplyRepository = {
  create(data) {
    return prisma.reply.create({
      data,
      include: { author: { select: { id: true, name: true, role: true } } },
    })
  },
}
