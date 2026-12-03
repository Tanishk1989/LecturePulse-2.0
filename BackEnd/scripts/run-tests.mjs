import {readdirSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
const files = readdirSync(new URL('./',import.meta.url))
  .filter(file => /^test-.*\.mjs$/.test(file) && file !== 'test-db.mjs')
  .map(file => `scripts/${file}`)
const result = spawnSync(process.execPath,['--test',...files],{stdio:'inherit',env:{
  ...process.env,
  // Unit tests must never inherit a developer's production database by default.
  DATABASE_URL: process.env.TEST_DATABASE_URL || 'postgresql://test:test@127.0.0.1:5432/test?sslmode=disable',
  FIREBASE_PROJECT_ID: 'demo-lecturepulse-test',
}})
process.exitCode = result.status ?? 1
