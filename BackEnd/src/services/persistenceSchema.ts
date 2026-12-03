import { readFileSync } from 'node:fs'
import path from 'node:path'
import { prisma } from '../config/db'
import {createHash} from 'node:crypto'

// Additive, idempotent migration; no existing application tables or records are removed.
export async function initializePersistenceSchema() {
  await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(74136921)::text`
    await tx.$executeRawUnsafe('CREATE TABLE IF NOT EXISTS app_schema_migrations (name TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())')
    await tx.$executeRawUnsafe('ALTER TABLE app_schema_migrations ENABLE ROW LEVEL SECURITY')
    await tx.$executeRawUnsafe('REVOKE ALL ON app_schema_migrations FROM PUBLIC, anon, authenticated')
    for (const file of ['durable_jobs_and_sync.sql', 'push_and_ai_limits.sql', 'production_integrity.sql']) {
      const sql = readFileSync(path.join(__dirname, '../../prisma/migrations', file), 'utf8')
      const checksum = createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex')
      const applied = await tx.$queryRaw<Array<{checksum: string}>>`SELECT checksum FROM app_schema_migrations WHERE name=${file}`
      if (applied.length) {
        if (applied[0].checksum !== checksum) throw new Error('Applied migration checksum changed.')
        continue
      }
      for (const statement of sql.split(';').map(part => part.trim()).filter(Boolean)) await tx.$executeRawUnsafe(statement)
      await tx.$executeRaw`INSERT INTO app_schema_migrations(name,checksum) VALUES (${file},${checksum})`
    }
  }, { timeout: 60_000 })
}
