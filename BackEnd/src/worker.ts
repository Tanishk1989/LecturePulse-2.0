import 'dotenv/config'
import {prisma} from './config/db'
import {recoverProcessingJobs, startProcessingWorker} from './services/processingQueue'
import {initializePushKeys, startPushWorker} from './services/pushService'
import {initializeStorage} from './config/storage'

async function start() {
  await initializeStorage()
  await prisma.$queryRaw`SELECT 1`
  await initializePushKeys()
  await recoverProcessingJobs()
  const stopProcessing = startProcessingWorker()
  const stopPush = startPushWorker()
  const stop = () => {
    stopProcessing()
    stopPush()
    setTimeout(() => {void prisma.$disconnect().finally(() => process.exit(0))}, 20_000).unref()
  }
  process.once('SIGTERM', stop)
  process.once('SIGINT', stop)
  console.log('Dedicated worker ready.')
}
void start().catch(() => {console.error('Worker startup failed.');process.exitCode = 1;void prisma.$disconnect()})
