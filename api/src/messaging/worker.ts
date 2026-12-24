import { Logger } from '@nestjs/common';
import { Channel, ChannelModel, connect, ConsumeMessage } from 'amqplib';
import { setTimeout as sleep } from 'timers/promises';
import { DataSource } from 'typeorm';
import { isConnectionError } from '../common/postgres-error';
import { handleOnce } from './event-handler';
import { publishPending } from './outbox-publisher';
import { QUEUES, Topology } from './topology';

export interface WorkerOptions {
  rabbitUrl: string;
  topology?: Topology;
  /** Nghỉ bao lâu khi không có sự kiện mới. */
  pollMs?: number;
  /** Nghỉ bao lâu trước khi thử lại một tin lỗi hoặc kết nối lại. */
  retryMs?: number;
}

const MAX_ATTEMPTS = 3;
const PREFETCH = 10;
const CLEANUP_EVERY_MS = 3600_000;
const KEEP_DAYS = 30;

/**
 * Tiến trình chạy nền, tách khỏi API: gửi sự kiện từ outbox sang RabbitMQ và xử lý hai queue.
 * Mất kết nối thì tự kết nối lại. API vẫn lập phiếu bình thường khi worker hoặc RabbitMQ dừng.
 */
export class Worker {
  private readonly logger = new Logger(Worker.name);
  private readonly topology: Topology;
  private readonly pollMs: number;
  private readonly retryMs: number;
  private readonly inFlight = new Set<Promise<void>>();
  private running: Promise<void> | null = null;
  private stopping = false;
  private lastCleanup = 0;
  private connection: ChannelModel | null = null;

  constructor(
    private readonly dataSource: DataSource,
    private readonly options: WorkerOptions,
  ) {
    this.topology = options.topology ?? new Topology();
    this.pollMs = options.pollMs ?? 500;
    this.retryMs = options.retryMs ?? 2000;
  }

  start(): void {
    this.stopping = false;
    this.running = this.run();
  }

  /** Dừng nhận tin mới, chờ các tin đang xử lý xong rồi mới thoát. */
  async stop(): Promise<void> {
    this.stopping = true;
    await this.running;
  }

  private async run(): Promise<void> {
    while (!this.stopping) {
      try {
        await this.session();
      } catch (error) {
        this.logger.warn(`Mất kết nối, thử lại sau ${this.retryMs} ms: ${messageOf(error)}`);
      }
      if (!this.stopping) await sleep(this.retryMs);
    }
  }

  /** Một phiên làm việc với RabbitMQ, kết thúc khi mất kết nối hoặc khi được yêu cầu dừng. */
  private async session(): Promise<void> {
    const connection = await connect(this.options.rabbitUrl);
    this.connection = connection;
    let lost: Error | null = null;
    connection.on('error', (error: Error) => (lost = error));
    connection.on('close', () => (lost ??= new Error('Kết nối RabbitMQ đã đóng')));

    try {
      const publisher = await connection.createConfirmChannel();
      const receiver = await connection.createChannel();
      for (const channel of [publisher, receiver]) {
        channel.on('error', (error: Error) => (lost = error));
        channel.on('close', () => (lost ??= new Error('Kênh RabbitMQ đã đóng')));
      }
      await this.topology.declare(receiver);
      await receiver.prefetch(PREFETCH);
      const tags = await this.subscribe(receiver);
      this.logger.log('Đã kết nối RabbitMQ');

      while (!this.stopping && !lost) {
        const sent = await publishPending(this.dataSource, publisher, this.topology.exchange);
        if (sent === 0) {
          await this.cleanUp();
          await sleep(this.pollMs);
        }
      }
      if (lost) throw lost as Error;

      await Promise.all(tags.map((tag) => receiver.cancel(tag)));
      await Promise.all(this.inFlight);
    } finally {
      await connection.close().catch(() => undefined);
    }
  }

  private subscribe(channel: Channel): Promise<string[]> {
    return Promise.all(
      QUEUES.map(async ({ consumer }) => {
        const { consumerTag } = await channel.consume(this.topology.queue(consumer), (message) => {
          if (!message) return;
          const task = this.receive(channel, consumer, message)
            // Kênh đã đóng thì không xác nhận được nữa, RabbitMQ sẽ tự giao lại tin này.
            .catch((error) => this.logger.warn(`Chưa xác nhận được tin: ${messageOf(error)}`))
            .finally(() => this.inFlight.delete(task));
          this.inFlight.add(task);
        });
        return consumerTag;
      }),
    );
  }

  private async receive(
    channel: Channel,
    consumer: string,
    message: ConsumeMessage,
  ): Promise<void> {
    const result = await this.process(consumer, message);
    if (result === 'done') channel.ack(message);
    // requeue = false: tin chuyển sang queue ".dead".
    if (result === 'failed') channel.nack(message, false, false);
  }

  private async process(
    consumer: string,
    { properties, content }: ConsumeMessage,
  ): Promise<'done' | 'failed' | 'interrupted'> {
    const eventId = String(properties.messageId);
    let failures = 0;
    while (true) {
      try {
        const payload: unknown = JSON.parse(content.toString());
        await handleOnce(this.dataSource, consumer, eventId, payload);
        return 'done';
      } catch (error) {
        if (isConnectionError(error)) {
          // Database đang chết, lỗi không nằm ở tin này: chờ, không tính vào số lần thử.
          if (this.stopping) return 'interrupted';
          this.logger.warn(`Database chưa sẵn sàng, tin ${eventId} đang chờ`);
        } else {
          failures += 1;
          this.logger.warn(`Tin ${eventId} (${consumer}) lỗi lần ${failures}: ${messageOf(error)}`);
          if (failures === MAX_ATTEMPTS) return 'failed';
        }
        await sleep(this.retryMs);
      }
    }
  }

  /** Xóa sự kiện cũ đã gửi, để hai bảng không lớn mãi. */
  private async cleanUp(): Promise<void> {
    if (Date.now() - this.lastCleanup < CLEANUP_EVERY_MS) return;
    this.lastCleanup = Date.now();
    // Chỉ xóa sự kiện mà phần báo cáo đã cộng, để không làm sai số "chưa cộng" của báo cáo.
    await this.dataSource.query(
      `DELETE FROM outbox_events o
       WHERE o.published_at < now() - $1 * interval '1 day'
         AND (o.type <> 'stock.posted' OR EXISTS (
               SELECT 1 FROM processed_events p
               WHERE p.consumer = 'reports' AND p.event_id = o.event_id))`,
      [KEEP_DAYS],
    );
    await this.dataSource.query(
      `DELETE FROM processed_events p
       WHERE p.processed_at < now() - $1 * interval '1 day'
         AND NOT EXISTS (SELECT 1 FROM outbox_events o WHERE o.event_id = p.event_id)`,
      [KEEP_DAYS * 2],
    );
  }
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
