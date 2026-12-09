import * as Bluebird from 'bluebird';
import { ILocationDetails, LocationHelper } from 'wrap-royale';
import { RequestScheduler } from '../../api/request-scheduler';
import { IPlayerLeaderboards } from '../../common/types';
import { redis } from '../../config/redis';
import { logger } from '../../config/winston';
import { IPlayerProfileModel, PlayerProfile } from '../../models/player-profile-model';

/**
 * Used for aggregating leaderboards
 */
export module Leaderboards {
  const modPrefix: string = '[Refresh PlayerLeaderboards]';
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

    await playerLeaderboards(scheduler);
    await challengeCardsLeaderboards();
    await levelOnePlayerLeaderboard();

    moduleRunning = false;
  }

  /**
   * Refresh player leaderboards in all countries and regions
   */
  async function playerLeaderboards(scheduler: RequestScheduler): Promise<void> {
    try {
      logger.info(`${modPrefix} Starting to refresh player leaderboards`);

      // Refresh player leaderboards in all countries
      const locations: IterableIterator<ILocationDetails> = LocationHelper.getAllLocations();
      await Bluebird.map(
        locations,
        (location: ILocationDetails) => {
          if (!location.isCountry) { return; }

          return scheduler.getPlayerRankingsByLocation(location.id.toString(), true).reflect();
        },
        { concurrency: 50 }
      );

      // Refresh global player leaderboard
      await scheduler.getPlayerRankingsByLocation('global', true).reflect();
      logger.info(`${modPrefix} Successfully refreshed Player leaderboards!`);
    } catch (err) {
      logger.error(`${modPrefix} Error while refreshing player leaderboards: `, err);
    }
  }

  /**
   * Upsert leaderboard with players who have won the most challenge cards
   */
  async function challengeCardsLeaderboards(): Promise<void> {
    try {
      logger.info(`${modPrefix} Starting to refresh challenge cards leaderboards`);
      const projection: {} = { tag: 1, name: 1, expLevel: 1, trophies: 1, challengeCardsWon: 1, challengeMaxWins: 1, clan: 1, arena: 1 };
      const topChallengePlayers: IPlayerProfileModel[] = await PlayerProfile.find({}, projection).sort({ challengeCardsWon: -1 })
        .limit(200).exec();
      const today: Date = new Date();

      const challengeLeaderboard: IPlayerLeaderboards = {
        date: today,
        players: topChallengePlayers
      };
      await redis.setChallengeCardsLeaderboard(challengeLeaderboard);
      logger.info(`${modPrefix} Successfully refreshed challenge cards leaderboards`);
    } catch (err) {
      logger.error(`${modPrefix} Error while refreshing challenge cards leaderboards: `, err);
    }
  }

  /**
   * Upsert leaderboard by trophies for level 1 players in our database
   */
  async function levelOnePlayerLeaderboard(): Promise<void> {
    try {
      logger.info(`${modPrefix} Starting to refresh level 1 player leaderboards`);
      const filter: {} = { expLevel: 1 };
      const projection: {} = { tag: 1, name: 1, expLevel: 1, trophies: 1, clan: 1, arena: 1 };
      const topChallengePlayers: IPlayerProfileModel[] = await PlayerProfile.find(filter, projection).sort({ trophies: -1 })
        .limit(200).hint({ expLevel: 1, trophies: -1 }).exec();
      const today: Date = new Date();

      const levelOneLeaderboard: IPlayerLeaderboards = {
        date: today,
        players: topChallengePlayers
      };
      await redis.setLevelOnePlayerLeaderboard(levelOneLeaderboard);
      logger.info(`${modPrefix} Successfully refreshed level 1 player leaderboards`);
    } catch (err) {
      logger.error(`${modPrefix} Error while refreshing level 1 player leaderboards: `, err);
    }
  }
}
