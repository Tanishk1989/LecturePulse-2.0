import { Router, Response } from 'express'
import { prisma } from '../config/db'
import { AuthenticatedRequest, requireAuth } from '../middleware/auth'
import { sendRouteError } from '../utils/apiError'
import { requireLectureOwner } from '../middleware/lectureOwner'
import {validateStatus} from '../middleware/statusValidation'

const router = Router()
router.use(validateStatus(['processing', 'completed', 'failed']))

// GET /api/transcripts - Get all transcripts for the authenticated user
router.get('/', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.uid
  if (!userId) return res.status(401).json({ error: 'Unauthorized' })

  try {
    const transcripts = await prisma.transcript.findMany({
      where: { userId, lecture: { userId } },
      select: { lectureId: true, fullText: true },
    })
    res.json(transcripts)
  } catch (error) {
    return sendRouteError(res, error, 'Failed to retrieve transcripts.')
  }
})

// GET /api/transcripts/lecture/:lectureId - Get transcript by lectureId
router.get('/lecture/:lectureId', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.uid
  const { lectureId } = req.params
  if (!userId) return res.status(401).json({ error: 'Unauthorized' })

  try {
    const transcript = await prisma.transcript.findFirst({
      where: { lectureId, userId, lecture: { userId } },
    })

    if (!transcript) {
      return res.status(404).json({ error: 'Transcript not found.' })
    }

    res.json(transcript)
  } catch (error) {
    return sendRouteError(res, error, 'Failed to retrieve transcript.')
  }
})

// PUT /api/transcripts - Save or update transcript metadata manually
router.post('/', requireAuth, requireLectureOwner(), async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.uid
  if (!userId) return res.status(401).json({ error: 'Unauthorized' })

  const {
    lectureId,
    text,
    language,
    durationSeconds,
    segments,
    status,
  } = req.body

  if (!lectureId) {
    return res.status(400).json({ error: 'lectureId is required.' })
  }

  try {
    const existing = await prisma.transcript.findFirst({
      where: { lectureId, userId },
    })

    const payload = {
      lectureId,
      userId,
      fullText: text || '',
      language: language || null,
      durationSeconds: durationSeconds ? parseInt(durationSeconds, 10) : null,
      segments: segments || [],
      status: status || 'completed',
    }

    const saved = await prisma.transcript.upsert({
      where: {lectureId_userId: {lectureId, userId}}, create: payload, update: payload,
    })
    return res.status(existing ? 200 : 201).json(saved)
  } catch (error) {
    return sendRouteError(res, error, 'Failed to save transcript.')
  }
})

// PATCH /api/transcripts/lecture/:lectureId - Update transcript by lectureId
router.patch('/lecture/:lectureId', requireAuth, requireLectureOwner('params'), async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user?.uid
  const { lectureId } = req.params
  if (!userId) return res.status(401).json({ error: 'Unauthorized' })

  const {
    text,
    fullText,
    language,
    durationSeconds,
    segments,
    status,
    errorMessage,
  } = req.body

  try {
    const existing = await prisma.transcript.findFirst({
      where: { lectureId, userId },
    })

    if (!existing) {
      return res.status(404).json({ error: 'Transcript not found.' })
    }

    const textValue = text !== undefined ? text : fullText
    const updated = await prisma.transcript.update({
      where: { id: existing.id },
      data: {
        fullText: textValue !== undefined ? textValue : undefined,
        language: language !== undefined ? language : undefined,
        durationSeconds: durationSeconds !== undefined ? (durationSeconds ? parseInt(durationSeconds, 10) : null) : undefined,
        segments: segments !== undefined ? segments : undefined,
        status: status !== undefined ? status : undefined,
        errorMessage: errorMessage !== undefined ? errorMessage : undefined,
      },
    })

    res.json(updated)
  } catch (error) {
    return sendRouteError(res, error, 'Failed to update transcript.')
  }
})

export default router
