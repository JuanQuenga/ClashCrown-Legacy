/**
 * Sends token into token queue. Needed for the rate limiting. Without tokens there won't be any requests.
 */
import { Channel, connect, Connection } from 'amqplib';
import { config } from '../../config/config';

/**
 * Sends tokens regularly for rate limiter implementation
 */
export class TokenSender {
  public channel: Channel = null;
  public connection: Connection;
  public rabbitUsername: string;
  public rabbitPassword: string;
  public tokenQueueName: string = 'tokens';
  public rabbitHost: string;
  public requestPerSecond: number;

  constructor() {
    this.rabbitUsername = config.rabbit.username;
    this.rabbitPassword = config.rabbit.password;
    this.rabbitHost = config.rabbit.host;
    this.requestPerSecond = config.api.reqsPerSecond;
  }

  public async connect(): Promise<void> {
    this.connection = await connect(`amqp://${this.rabbitUsername}:${this.rabbitPassword}@${this.rabbitHost}:5672`);
    this.channel = await this.connection.createChannel();
    await this.channel.assertQueue(this.tokenQueueName, {
      durable: true,
      messageTtl: 1000
    });
    // Divided by 20 because we are going to add tokens every 50ms
    const batchSize: number = this.requestPerSecond / 20;
    setInterval(() => { this.addToken(batchSize); }, 50);
  }

  private addToken = (batchSize: number): void => {
    while (batchSize > 0) {
      this.channel.sendToQueue(this.tokenQueueName, Buffer.from(''));
      // tslint:disable-next-line:no-parameter-reassignment
      batchSize -= 1;
    }
  }
}

const sender: TokenSender = new TokenSender();
async function bootstrap(): Promise<void> {
  await sender.connect();
}

bootstrap();
