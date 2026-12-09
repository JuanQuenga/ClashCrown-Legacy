import { RequestScheduler } from 'api/request-scheduler';
import * as Bluebird from 'bluebird';
import { QueryCursor } from 'mongoose';
import { logger } from '../../config/winston';
import { IPlayerProfileModel, PlayerProfile } from '../../models/player-profile-model';

/**
 * Used for aggregating leaderboards
 */
export module RefreshProfiles {
  const modPrefix: string = '[Refresh Player Profiles]';
  let moduleRunning: boolean = false;

  export async function run(scheduler: RequestScheduler): Promise<void> {
    if (moduleRunning) {
      logger.debug(`${modPrefix} Module is still running, please retry later.`);

      return;
    }
    moduleRunning = true;

    await refreshPlayerProfiles(scheduler).catch((err: Error) => {
      logger.error('Error while refreshing player profiles: ', err);
    });

    moduleRunning = false;
  }

  /**
   * Refreshes outdated playerprofiles if last crawl is older than monitorFrequency.
   * It crawls interval by interval for performance reason in the find query.
   */
  async function refreshPlayerProfiles(scheduler: RequestScheduler): Promise<void> {
    logger.info(`${modPrefix} Starting to look for playertags which need to get refreshed`);

    // Start crawling interval by interval
    const intervals: number[] = [12, 24, 48, 72, 504, 336, 2160, 8760];
    const snapDate: Date = new Date();
    let counter: number = 0;
    await Bluebird.map(
      intervals,
      async (interval: number) => {
        logger.info(`${modPrefix} Starting to crawl interval '${interval}'`);
        const profileCount: number = await crawlOutdatedPlayers(snapDate, interval, scheduler);
        logger.info(`${modPrefix} For interval '${interval}' ${profileCount} profiles have been refreshed`);
        counter += profileCount;

        return Promise.resolve();
      },
      { concurrency: 1 }
    );
    logger.info(`${modPrefix} Refreshed ${counter} profiles successfully`);

    return Promise.resolve();
  }

  /**
   * Checks for player profiles which need to get refreshed and enqueues these in case they are
   * outdated. For performance reasons it will scan interval by interval
   *
   * @param monitorFrequncy The monitor interval to check
   */
  async function crawlOutdatedPlayers(snapDate: Date, interval: number, scheduler: RequestScheduler): Promise<number> {
    try {
      const oneHour: number = 1000 * 60 * 60;
      const projection: {} = { tag: 1 };
      const filter: {} = {
        battleLogMonitorFrequency: interval,
        profileRefreshedAt: { $lt: new Date(snapDate.valueOf() - interval * oneHour) }
      };

      const outDatedProfileTags: string[] = [];
      // 500k outdated profiles with highest trophies
      // Mix most outdated profiles with outdated highest trophies because of the many inactive players who have no battle logs at all
      const profileCursorTrophies: QueryCursor<IPlayerProfileModel> = PlayerProfile.find(filter, projection).sort({ trophies: -1 })
        .limit(500000).hint({ battleLogMonitorFrequency: 1, trophies: -1, profileRefreshedAt: 1 }).lean().cursor();
      await profileCursorTrophies.eachAsync(
        (profile: IPlayerProfileModel) => {
          outDatedProfileTags.push(profile.tag);
        },
        { parallel: 100 }
      );

      logger.debug(`${modPrefix} Added ${outDatedProfileTags.length} outdated player profiles sorted by trophies asc ` +
        'to the to be refreshed list');

      // 500k most outdated profiles
      const profileCursor: QueryCursor<IPlayerProfileModel> = PlayerProfile.find(filter, projection).sort({ profileRefreshedAt: 1 })
        .limit(500000).hint({ battleLogMonitorFrequency: 1, profileRefreshedAt: 1, trophies: -1 }).lean().cursor();
      await profileCursor.eachAsync(
        (profile: IPlayerProfileModel) => {
          outDatedProfileTags.push(profile.tag);
        },
        { parallel: 100 }
      );

      logger.info(`${modPrefix} Found ${outDatedProfileTags.length} for interval '${interval}' outdated players profiles. ` +
        'Going to crawl these now.');

      // Now crawl outdated tags
      await Bluebird.map(
        outDatedProfileTags,
        async (tag: string) => {
          await scheduler.getFullPlayerProfile(tag, true, 1, false).reflect();
        },
        { concurrency: 300 }
      );

      return outDatedProfileTags.length;
    } catch (err) {
      logger.error(err);

      return Promise.resolve(0);
    }
  }
}
