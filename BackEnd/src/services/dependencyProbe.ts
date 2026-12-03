// Coalesce concurrent health requests and bound response time during dependency
// outages. A short cache avoids turning monitoring into a connection storm.
export function createDependencyProbe(check: () => Promise<unknown>, ttlMs = 2000, timeoutMs = 4000) {
  let cached = false
  let checkedAt = -Infinity
  let pending: Promise<boolean> | undefined
  return async (): Promise<boolean> => {
    if (pending) return pending
    if (Date.now()-checkedAt < ttlMs) return cached
    pending = (async () => {
      let timer: ReturnType<typeof setTimeout> | undefined
      try {
        cached = await Promise.race([
          check().then(() => true, () => false),
          new Promise<false>(resolve => {timer=setTimeout(() => resolve(false),timeoutMs)}),
        ])
        return cached
      } finally {
        if(timer)clearTimeout(timer)
        checkedAt=Date.now()
        pending=undefined
      }
    })()
    return pending
  }
}
