import * as Bluebird from 'bluebird';
import { IClanLeaderboard, ILocations } from 'wrap-royale';
import { RequestScheduler } from '../../api/request-scheduler';
import { logger } from '../../config/winston';

/**
 * Player setup class
 */
export class ClanSetup {
  private scheduler: RequestScheduler;

  constructor(scheduler: RequestScheduler) {
    this.scheduler = scheduler;
  }

  /**
   * Call that route on initial setup, it's going to find
   */
  public async setupClans(): Promise<void> {
    logger.info('Starting to setup clans');
    // 1. Collect all clan tags from global + country based leaderboards
    const clanTags: string[] = [];
    const locationIds: number[] = [];
    const locations: ILocations = await this.scheduler.getLocations(true, 0);
    logger.info(`Got ${locations.items.length} locations to check rankings for`);
    for (const location of locations.items) {
      locationIds.push(location.id);
    }

    await Bluebird.map(
      locationIds,
      async (locationId: number) => {
      try {
        const leaderboardRanking: IClanLeaderboard = await this.scheduler.getClanRankingsByLocation(locationId.toString(), true, 0);
        for (const ranking of leaderboardRanking.items) {
          clanTags.push(ranking.tag);
        }

        return Promise.resolve();
      } catch (err) {
        return Promise.resolve();
      }
      },
      { concurrency: 300 }
    );

    logger.info(`Adding ${clanTags.length} clans to the queue`);
    await Bluebird.map(
      clanTags,
      async (clanTag: string) => {
        return this.scheduler.getClanProfile(clanTag, true, 0, false).reflect();
      },
      { concurrency: 300 }
    );

    logger.info(`Finished crawling ${clanTags.length} clans`);
  }
}
