import * as Bluebird from 'bluebird';
import { IPlayerLeaderboards } from 'common/types';
import { RequestScheduler } from '../../api/request-scheduler';
import { redis } from '../../config/redis';
import { logger } from '../../config/winston';
import { IPlayerProfileModel, PlayerProfile } from '../../models/player-profile-model';

/**
 * Maintaining important profiles (e. g. making sure to regularly update them)
 *
 * Important profiles can be:
 * - Profiles used in special/custom leaderboards (e. g. level one leaderboards)
 * - Popular player profiles
 */
export module ImportantProfiles {
  const modPrefix: string = '[Important profiles]';
  let moduleRunning: boolean = false;

  /**
   * Upsert all needed leaderboards related to players
   * @param scheduler The Request scheduler for sending requests via RabbitMQ
   */
  export async function refresh(scheduler: RequestScheduler): Promise<void> {
    if (moduleRunning) {
      logger.debug(`${modPrefix} Module is still running, please retry later.`);

      return;
    }
    moduleRunning = true;

    await refreshImportantProfiles(scheduler);

    moduleRunning = false;
  }

  /**
   * Refresh player leaderboards in all countries and regions
   */
  async function refreshImportantProfiles(scheduler: RequestScheduler): Promise<void> {
    try {
      logger.info(`${modPrefix} Starting to refresh important player profiles`);

      // Add level one player tags
      const projection: {} = { tag: 1 };
      const topLevelOnePlayers: { tag: string }[] = <{ tag: string }[]>await PlayerProfile.find({ expLevel: 1 }, projection)
        .sort({ trophies: -1 }).limit(1000).lean();
      const levelOnePlayerTags: string[] = topLevelOnePlayers.map((x: { tag: string }) => x.tag);
      const importantTags: Set<string> = new Set(levelOnePlayerTags);

      // Add challenge cards player tags
      const challengeTopPlayers: { tag: string }[] = <{ tag: string }[]>await PlayerProfile.find({}, projection)
        .sort({ challengeCardsWon: -1 }).limit(1000).lean();
      const challengeLeaderboard: string[] = challengeTopPlayers.map((x: { tag: string }) => x.tag);
      challengeLeaderboard.map((x: string) => {
        importantTags.add(x);
      });

      // Refresh the profiles
      await Bluebird.map(
        importantTags.values(),
        (tag: string) => {
          return scheduler.getFullPlayerProfile(tag, true, 2);
        },
        { concurrency: 100 }
      );
      logger.info(`${modPrefix} Successfully refreshed important profiles!`);
    } catch (err) {
      logger.error(`${modPrefix} Error while refreshing important profiles: `, err);
    }
  }
}
