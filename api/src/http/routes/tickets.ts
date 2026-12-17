import { Router } from 'express'
import multer from 'multer'
import type { Reply, Ticket } from '../../domain/ticket'
import type { AttachmentService } from '../../services/attachment-service'
import type { SuggestionService } from '../../services/suggestion-service'
import type { TicketService } from '../../services/ticket-service'
import { asyncHandler } from '../errors'
import { currentUser, requireAuth } from '../middlewares/auth'

const upload = multer({ storage: multer.memoryStorage() })

function toTicketJson(t: Ticket) {
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    status: t.status,
    category: t.category,
    priority: t.priority,
    triageStatus: t.triageStatus,
    customerId: t.customerId,
    assigneeId: t.assigneeId,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  }
}

function toReplyJson(r: Reply) {
  return {
    id: r.id,
    ticketId: r.ticketId,
    authorId: r.authorId,
    body: r.body,
    createdAt: r.createdAt.toISOString(),
    author: r.author,
  }
}

export function ticketRoutes(tickets: TicketService, attachments: AttachmentService, suggestions: SuggestionService) {
  const router = Router()

  router.use(requireAuth)

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const result = await tickets.list(currentUser(req), req.query)
      res.json({ ...result, items: result.items.map(toTicketJson) })
    }),
  )

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      res.status(201).json(toTicketJson(await tickets.create(currentUser(req), req.body)))
    }),
  )

  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      const ticket = await tickets.getDetails(currentUser(req), req.params.id)
      res.json({
        ...toTicketJson(ticket),
        replies: ticket.replies.map(toReplyJson),
        attachments: ticket.attachments,
      })
    }),
  )

  router.post(
    '/:id/assign',
    asyncHandler(async (req, res) => {
      res.json(toTicketJson(await tickets.assign(currentUser(req), req.params.id)))
    }),
  )

  router.post(
    '/:id/resolve',
    asyncHandler(async (req, res) => {
      res.json(toTicketJson(await tickets.resolve(currentUser(req), req.params.id)))
    }),
  )

  router.post(
    '/:id/replies',
    asyncHandler(async (req, res) => {
      res.status(201).json(toReplyJson(await tickets.addReply(currentUser(req), req.params.id, req.body)))
    }),
  )

  router.post(
    '/:id/attachments',
    upload.single('file'),
    asyncHandler(async (req, res) => {
      res.status(201).json(await attachments.upload(currentUser(req), req.params.id, req.file))
    }),
  )

  router.post(
    '/:id/suggest-reply',
    asyncHandler(async (req, res) => {
      res.json({ suggestion: await suggestions.suggestReply(currentUser(req), req.params.id) })
    }),
  )

  return router
}
