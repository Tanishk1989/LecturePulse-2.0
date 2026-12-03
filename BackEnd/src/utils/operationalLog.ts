export function operationalLog(event: string, fields: {jobId?: string; state?: string; elapsedMs?: number; retryAfter?: number} = {}) {
  // Allow-list fields; never pass provider errors, secrets or transcript content.
  console.log(JSON.stringify({event, timestamp: new Date().toISOString(), ...fields}))
}
