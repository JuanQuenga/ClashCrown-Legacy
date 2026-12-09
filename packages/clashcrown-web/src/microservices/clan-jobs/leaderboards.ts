import * as Bluebird from 'bluebird';
import { ILocationDetails, LocationHelper } from 'wrap-royale';
import { RequestScheduler } from '../../api/request-scheduler';
import { logger } from '../../config/winston';

/**
 * Used for aggregating leaderboards
 */
export module Leaderboards {
  const modPrefix: string = '[Refresh ClanLeaderboards]';
  let moduleRunning: boolean = false;

  /**
   * Upsert all needed leaderboards related to players
   * @param scheduler The Request scheduler for sending requests via RabbitMQ
   */
  export async function upsertLeaderboards(scheduler: RequestScheduler): Promise<void> {
    if (moduleRunning) {
      logger.debug(`${modPrefix} Module is still running, please retry later.`);

      return;
    }
    moduleRunning = true;

    await clanLeaderboards(scheduler);

    moduleRunning = false;
  }

  /**
   * Refresh clan leaderboards in all countries and regions
   */
  async function clanLeaderboards(scheduler: RequestScheduler): Promise<void> {
    try {
      logger.info(`${modPrefix} Starting to refresh clan leaderboards`);

      // Refresh clan leaderboards in all countries
      const locations: IterableIterator<ILocationDetails> = LocationHelper.getAllLocations();
      await Bluebird.map(
        locations,
        (location: ILocationDetails) => {
          return scheduler.getClanRankingsByLocation(location.id.toString(), true).reflect();
        },
        { concurrency: 50 }
      );

      // Refresh global clan leaderboard
      await scheduler.getClanRankingsByLocation('global', true).reflect();
      logger.info(`${modPrefix} Successfully refreshed Clan leaderboards!`);
    } catch (err) {
      logger.error(`${modPrefix} Error while refreshing clan leaderboards: `, err);
    }
  }
}
