import { Channel } from 'amqplib';
import { ALERTS_CONSUMER } from '../alerts/low-stock';
import { REPORTS_CONSUMER } from '../reports/daily-flows';
import { EventType } from './outbox';

export interface QueueSpec {
  /** Tên nơi nhận, cũng là khóa chống trùng trong processed_events. */
  consumer: string;
  events: EventType[];
}

export const QUEUES: QueueSpec[] = [
  { consumer: ALERTS_CONSUMER, events: ['stock.posted', 'product.updated'] },
  { consumer: REPORTS_CONSUMER, events: ['stock.posted'] },
];

/** Test dùng tiền tố riêng để không đụng queue đang chạy. */
export class Topology {
  constructor(private readonly prefix = '') {}

  get exchange(): string {
    return `${this.prefix}stock.events`;
  }
  queue(consumer: string): string {
    return `${this.prefix}stock.${consumer}`;
  }
  deadQueue(consumer: string): string {
    return `${this.queue(consumer)}.dead`;
  }

  /** Khai báo exchange và queue. Gọi lại nhiều lần không sao. */
  async declare(channel: Channel): Promise<void> {
    await channel.assertExchange(this.exchange, 'topic', { durable: true });
    for (const { consumer, events } of QUEUES) {
      await channel.assertQueue(this.deadQueue(consumer), { durable: true });
      await channel.assertQueue(this.queue(consumer), {
        durable: true,
        // Tin bị từ chối sẽ sang queue ".dead" để người vận hành xem lại.
        deadLetterExchange: '',
        deadLetterRoutingKey: this.deadQueue(consumer),
      });
      for (const event of events) {
        await channel.bindQueue(this.queue(consumer), this.exchange, event);
      }
    }
  }
}
