import 'dotenv/config'
import {initializePersistenceSchema} from './services/persistenceSchema'
import {prisma} from './config/db'

initializePersistenceSchema().then(() => console.log('Deployment schema verified.'))
  .catch(() => {
    console.error('Migration failed. Check connectivity and duplicate transcript/note records; no records were deleted.')
    process.exitCode = 1
  }).finally(() => prisma.$disconnect())
