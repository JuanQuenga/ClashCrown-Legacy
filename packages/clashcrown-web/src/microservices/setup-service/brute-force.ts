import * as Bluebird from 'bluebird';
import { HashtagHelper } from 'wrap-royale';
import { RequestScheduler } from '../../api/request-scheduler';
import { logger } from '../../config/winston';

/**
 * Brute Force class
 */
export class BruteForce {
  private scheduler: RequestScheduler;

  constructor(scheduler: RequestScheduler) {
    this.scheduler = scheduler;
  }

  public async bruteforcePlayers(startHighId: number, endHighId: number = 54): Promise<void> {
    const maxHi: number = endHighId; // 54 is max
    const maxLo: number = parseInt('0xFFFFFF', 16);
    const loRange: number[] = this.getRange(maxLo);
    for (let i: number = startHighId; i <= maxHi; i += 1) {
      logger.info(`Starting to brute force for playerprofiles with high id ${i}`);
      await Bluebird.map(
        loRange,
        async (lo: number) => {
          const tag: string = HashtagHelper.getHashtagFromHiLo(i, lo);
          if (tag.length < 3) { return; }
          await this.scheduler.getPlayerProfile(tag, false, 1).reflect();

          return Promise.resolve();
        },
        { concurrency: 300 }
      );
    }
  }

  private getRange(limiter: number): number[] {
    return Array.from(Array(limiter).keys());
  }
}
