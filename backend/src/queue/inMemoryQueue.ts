import { DispatchEvent, DispatchEventHandler, EventQueue } from './types';

interface QueueState {
  readonly buffer: readonly DispatchEvent[];
  readonly handlers: readonly DispatchEventHandler[];
  readonly processing: boolean;
  readonly started: boolean;
  readonly closed: boolean;
}

export class InMemoryEventQueue implements EventQueue {
  private state: QueueState = {
    buffer: [],
    handlers: [],
    processing: false,
    started: false,
    closed: false
  };

  async publish(event: DispatchEvent): Promise<void> {
    if (this.state.closed) {
      throw new Error('Cannot publish to a closed InMemoryEventQueue');
    }
    this.state = {
      ...this.state,
      buffer: [...this.state.buffer, event]
    };
    if (this.state.started) {
      this.scheduleDrain();
    }
  }

  subscribe(handler: DispatchEventHandler): void {
    this.state = {
      ...this.state,
      handlers: [...this.state.handlers, handler]
    };
  }

  start(): void {
    this.state = {
      ...this.state,
      started: true
    };
    this.scheduleDrain();
  }

  async close(): Promise<void> {
    this.state = {
      ...this.state,
      closed: true
    };
  }

  private scheduleDrain(): void {
    if (this.state.processing) {
      return;
    }
    queueMicrotask(() => {
      void this.drain();
    });
  }

  private async drain(): Promise<void> {
    if (this.state.processing || this.state.closed) {
      return;
    }
    this.state = { ...this.state, processing: true };
    try {
      while (this.state.buffer.length > 0 && !this.state.closed) {
        const [event, ...remaining] = this.state.buffer;
        this.state = { ...this.state, buffer: remaining };
        if (!event) {
          continue;
        }
        for (const handler of this.state.handlers) {
          try {
            await handler(event);
          } catch (error) {
            console.error(
              '[InMemoryEventQueue] Consumer error handling event',
              event.eventId,
              error
            );
          }
        }
      }
    } finally {
      this.state = { ...this.state, processing: false };
    }
  }
}
