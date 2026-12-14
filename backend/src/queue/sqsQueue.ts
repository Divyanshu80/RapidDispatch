import {
  DeleteMessageCommand,
  ReceiveMessageCommand,
  SQSClient,
  SendMessageCommand
} from '@aws-sdk/client-sqs';
import { DispatchEvent, DispatchEventHandler, EventQueue } from './types';

export interface SqsQueueOptions {
  readonly queueUrl: string;
  readonly region: string;
  readonly endpointUrl?: string;
}

interface SqsState {
  readonly handlers: readonly DispatchEventHandler[];
  readonly polling: boolean;
  readonly pollTimer: NodeJS.Timeout | null;
}

export class SqsEventQueue implements EventQueue {
  private readonly client: SQSClient;
  private readonly queueUrl: string;
  private state: SqsState = {
    handlers: [],
    polling: false,
    pollTimer: null
  };

  constructor(options: SqsQueueOptions) {
    this.queueUrl = options.queueUrl;
    this.client = new SQSClient({
      region: options.region,
      ...(options.endpointUrl ? { endpoint: options.endpointUrl } : {})
    });
  }

  async publish(event: DispatchEvent): Promise<void> {
    await this.client.send(
      new SendMessageCommand({
        QueueUrl: this.queueUrl,
        MessageBody: JSON.stringify(event)
      })
    );
  }

  subscribe(handler: DispatchEventHandler): void {
    this.state = {
      ...this.state,
      handlers: [...this.state.handlers, handler]
    };
  }

  start(): void {
    if (this.state.polling) {
      return;
    }
    this.state = { ...this.state, polling: true };
    void this.pollLoop();
  }

  async close(): Promise<void> {
    if (this.state.pollTimer) {
      clearTimeout(this.state.pollTimer);
    }
    this.state = {
      ...this.state,
      polling: false,
      pollTimer: null
    };
    this.client.destroy();
  }

  private async pollLoop(): Promise<void> {
    if (!this.state.polling) {
      return;
    }

    try {
      const response = await this.client.send(
        new ReceiveMessageCommand({
          QueueUrl: this.queueUrl,
          MaxNumberOfMessages: 5,
          WaitTimeSeconds: 5
        })
      );

      for (const message of response.Messages ?? []) {
        if (!message.Body || !message.ReceiptHandle) {
          continue;
        }
        const event = JSON.parse(message.Body) as DispatchEvent;
        for (const handler of this.state.handlers) {
          await handler(event);
        }
        await this.client.send(
          new DeleteMessageCommand({
            QueueUrl: this.queueUrl,
            ReceiptHandle: message.ReceiptHandle
          })
        );
      }
    } catch (error) {
      console.error('[SqsEventQueue] Poll error:', error);
    }

    if (this.state.polling) {
      const timer = setTimeout(() => {
        void this.pollLoop();
      }, 1000);
      this.state = { ...this.state, pollTimer: timer };
    }
  }
}
