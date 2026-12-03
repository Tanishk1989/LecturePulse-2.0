export function pagination(query: Record<string, unknown>) {
  const requested = Number(query.limit ?? 100)
  const take = Number.isInteger(requested) && requested > 0 ? Math.min(requested, 100) : 100
  const cursor = typeof query.cursor === 'string' && /^[a-zA-Z0-9-]{1,100}$/.test(query.cursor) ? query.cursor : undefined
  return {take, ...(cursor ? {cursor: {id: cursor}, skip: 1} : {}), orderBy: {id: 'desc' as const}}
}
