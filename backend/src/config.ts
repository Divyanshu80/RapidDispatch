import dotenv from 'dotenv';

dotenv.config();

export interface AppConfig {
  port: number;
  databaseUrl: string;
  queueDriver: 'memory' | 'sqs';
  sqsQueueUrl: string | undefined;
  awsRegion: string;
  awsEndpointUrl: string | undefined;
  corsOrigin: string;
}

export function loadConfig(): AppConfig {
  const queueDriver = process.env.QUEUE_DRIVER === 'sqs' ? 'sqs' : 'memory';

  return {
    port: Number(process.env.PORT ?? 4000),
    databaseUrl:
      process.env.DATABASE_URL ??
      'postgres://postgres:postgres@localhost:5432/rapiddispatch',
    queueDriver,
    sqsQueueUrl: process.env.SQS_QUEUE_URL,
    awsRegion: process.env.AWS_REGION ?? 'ap-south-1',
    awsEndpointUrl: process.env.AWS_ENDPOINT_URL,
    corsOrigin: process.env.CORS_ORIGIN ?? '*'
  };
}
