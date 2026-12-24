import { connect } from 'amqplib';
import { requireEnv } from '../config/env';
import { QUEUES, Topology } from '../messaging/topology';

/** Đưa tin lỗi trở lại queue chính, sau khi đã sửa nguyên nhân. */
async function main(): Promise<void> {
  const topology = new Topology();
  const connection = await connect(requireEnv('RABBITMQ_URL'));
  const channel = await connection.createConfirmChannel();
  await topology.declare(channel);
  for (const { consumer } of QUEUES) {
    // Chỉ lấy số tin đang có lúc này, để tin lỗi lại không bị đưa vòng mãi.
    const { messageCount } = await channel.checkQueue(topology.deadQueue(consumer));
    for (let i = 0; i < messageCount; i++) {
      const message = await channel.get(topology.deadQueue(consumer));
      if (!message) break;
      const { messageId, type } = message.properties as { messageId: string; type: string };
      const options = { messageId, type, persistent: true };
      channel.sendToQueue(topology.queue(consumer), message.content, options);
      await channel.waitForConfirms();
      channel.ack(message);
    }
    console.log(`${consumer}: đã đưa lại ${messageCount} tin`);
  }
  await connection.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
