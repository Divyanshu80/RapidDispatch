import { createApp } from './app';
import { loadConfig } from './config';
import { initializeDatabase } from './db/init';
import { PgDatabase } from './db/pool';
import { InMemoryEventQueue } from './queue/inMemoryQueue';
import { registerNotificationConsumer } from './queue/notificationConsumer';
import { SqsEventQueue } from './queue/sqsQueue';
import { EventQueue } from './queue/types';

function createQueueFromConfig(config: ReturnType<typeof loadConfig>): EventQueue {
  if (config.queueDriver === 'sqs') {
    if (!config.sqsQueueUrl) {
      throw new Error('SQS_QUEUE_URL must be set when QUEUE_DRIVER=sqs');
    }
    return new SqsEventQueue({
      queueUrl: config.sqsQueueUrl,
      region: config.awsRegion,
      endpointUrl: config.awsEndpointUrl
    });
  }
  return new InMemoryEventQueue();
}

async function main(): Promise<void> {
  const config = loadConfig();
  const db = new PgDatabase(config.databaseUrl);

  await initializeDatabase(db);

  const queue = createQueueFromConfig(config);
  registerNotificationConsumer(queue);
  queue.start();

  const app = createApp({
    db,
    queue,
    corsOrigin: config.corsOrigin
  });

  const server = app.listen(config.port, () => {
    console.log(
      `RapidDispatch API listening on http://localhost:${config.port} (queue=${config.queueDriver})`
    );
  });

  const shutdown = async (signal: string) => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await queue.close();
      await db.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void main().catch((error) => {
  console.error('Failed to start RapidDispatch backend:', error);
  process.exit(1);
});
