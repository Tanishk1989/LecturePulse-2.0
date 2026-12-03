import type { Prisma, PrismaClient } from '@prisma/client'

export interface ProcessingLease { lectureId: string; userId: string; token: string }
const mutations = new Set(['create', 'createMany', 'update', 'updateMany', 'upsert', 'delete', 'deleteMany'])

// Lock ownership and perform the write in the SAME transaction. A replacement
// worker cannot claim the job between validation and commit.
export async function lockProcessingLease(tx: Prisma.TransactionClient, lease: ProcessingLease) {
  const rows = await tx.$queryRaw<Array<{lecture_id: string}>>`
    SELECT lecture_id FROM processing_jobs WHERE lecture_id=${lease.lectureId}
      AND user_id=${lease.userId} AND lease_token=${lease.token}
      AND state='running' AND lease_until>clock_timestamp() FOR UPDATE`
  if (!rows.length) throw new Error('Processing lease expired.')
}

export function fencedProcessingClient(client: PrismaClient, lease?: ProcessingLease): PrismaClient {
  if (!lease) return client
  const transaction = <T>(work: (tx: Prisma.TransactionClient) => Promise<T>) => client.$transaction(async tx => {
    await lockProcessingLease(tx, lease)
    return work(tx)
  }, {timeout: 20_000})
  return new Proxy(client, {
    get(target, key) {
      if (key === '$transaction') return transaction
      const delegate = Reflect.get(target, key)
      if (typeof key === 'string' && !key.startsWith('$') && delegate && typeof delegate === 'object') {
        return new Proxy(delegate, {get(model, operation) {
          if (mutations.has(String(operation))) return (args: unknown) => transaction(tx =>
            (tx as any)[key][operation](args))
          const method = Reflect.get(model, operation)
          return typeof method === 'function' ? method.bind(model) : method
        }})
      }
      return typeof delegate === 'function' ? delegate.bind(target) : delegate
    },
  })
}
