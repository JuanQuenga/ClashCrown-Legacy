/**
 * Export redis and it's getters / setters
 */
import { Emoji } from 'discord.js';
import * as Redis from 'ioredis';
import { config } from './config';

class RedisWrapper extends Redis {
  /**
   * Call Parent class constructor
   */
  constructor(redisUrl: string) {
    super(redisUrl);
  }

  /**
   * Upserts the emojis into redis.
   * @param emojis All emojis from the emoji servers which are available for our bot.
   */
  public async setEmojis(emojis: Emoji[]): Promise<void> {
    return this.set('emojis', JSON.stringify(emojis));
  }

  /**
   * Returns a list of all available emojis.
   */
  public async getEmojis(): Promise<Emoji[]> {
    const response: string = await this.get('emojis');
    if (response == null || response.length === 0) { return []; }

    return <Emoji[]>JSON.parse(response);
  }

  /**
   * Set an announcement text along with a predefined time to live
   * @param text The announcement message
   * @param durationSeconds For how long the announcement message shall be shown
   */
  public async setAnnouncement(text: string, durationSeconds: number): Promise<void> {
    await this.set('announcement', text);
    if (durationSeconds > 0) {
      await this.expire('announcement', durationSeconds);
    }

    return;
  }

  public async getAnnouncement(): Promise<string> {
    return this.get('announcement');
  }
}

export const redis: RedisWrapper = new RedisWrapper(config.redis.url);
