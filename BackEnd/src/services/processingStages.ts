import {createHash} from 'node:crypto'
import type {PrismaClient} from '@prisma/client'

export async function runProcessingStage(db: PrismaClient, lectureId: string, userId: string,
  stage: string, source: string, work: () => Promise<void>) {
  const revision = createHash('sha256').update(source).digest('hex')
  const existing = await db.$queryRaw<Array<{state: string; revision: string}>>`
    SELECT state,revision FROM processing_stages WHERE lecture_id=${lectureId} AND stage=${stage} AND user_id=${userId}`
  if (existing[0]?.state === 'completed' && existing[0].revision === revision) return
  await db.$transaction(async tx => {
    await tx.$executeRaw`INSERT INTO processing_stages(lecture_id,user_id,stage,revision,state)
      VALUES (${lectureId},${userId},${stage},${revision},'running')
      ON CONFLICT(lecture_id,stage) DO UPDATE SET revision=EXCLUDED.revision,state='running',updated_at=clock_timestamp()
      WHERE processing_stages.user_id=EXCLUDED.user_id`
  })
  try {
    await work()
    await db.$transaction(async tx => {
      await tx.$executeRaw`UPDATE processing_stages SET state='completed',updated_at=clock_timestamp()
        WHERE lecture_id=${lectureId} AND user_id=${userId} AND stage=${stage} AND revision=${revision}`
    })
  } catch (error) {
    await db.$transaction(async tx => {
      await tx.$executeRaw`UPDATE processing_stages SET state='failed',updated_at=clock_timestamp()
        WHERE lecture_id=${lectureId} AND user_id=${userId} AND stage=${stage} AND revision=${revision}`
    })
    throw error
  }
}
