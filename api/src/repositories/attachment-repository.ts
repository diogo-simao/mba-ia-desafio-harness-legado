import type { Attachment } from '../domain/ticket'
import { prisma } from './prisma'

type NewAttachment = Omit<Attachment, 'id' | 'createdAt'>

export interface AttachmentRepository {
  create(data: NewAttachment): Promise<Attachment>
  findById(id: string): Promise<Attachment | null>
}

export const attachmentRepository: AttachmentRepository = {
  create(data) {
    return prisma.attachment.create({ data })
  },

  findById(id) {
    return prisma.attachment.findUnique({ where: { id } })
  },
}
