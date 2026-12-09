import * as Bluebird from 'bluebird';
import { QueryCursor } from 'mongoose';
import { setInterval } from 'timers';
import { IPlayerProfile } from 'wrap-royale';
import { RequestScheduler } from '../../api/request-scheduler';
import { mongooseConnect } from '../../config/mongodb';
import { logger } from '../../config/winston';
import { ClanProfile, IClanProfileModel } from '../../models/clan-profile-model';
import { PlayerProfile } from '../../models/player-profile-model';
import { ImportantProfiles } from './important-profiles';
import { Leaderboards } from './leaderboards';
import { RefreshProfiles } from './refresh-profiles';

process.on('uncaughtException', (exception: Error) => {
  logger.error('[Players-Jobs] Process has crashed: ', exception);
});

const minute: number = 60 * 1000;
let scheduler: RequestScheduler;
mongooseConnect
  .then(async () => {
    scheduler = await RequestScheduler.INITIALIZE();

    // Setup repeating jobs
    await Bluebird.resolve(Leaderboards.upsertLeaderboards(scheduler)).reflect();
    setInterval(Leaderboards.upsertLeaderboards.bind(null, scheduler), minute * 5);

    await Bluebird.resolve(ImportantProfiles.refresh(scheduler)).reflect();
    setInterval(ImportantProfiles.refresh.bind(null, scheduler), minute * 60 * 3);

    await Bluebird.resolve(RefreshProfiles.run(scheduler)).reflect();
    setInterval(RefreshProfiles.run.bind(null, scheduler), minute * 1);

    await Bluebird.resolve(findNewPlayers()).reflect();
    setInterval(findNewPlayers, minute * 45);
  });

/**
 * Finds new players by checking for intersecting player tags from Clan + PlayerProfile collection
 */
let findNewPlayersRunning: boolean = false;
async function findNewPlayers(): Promise<void> {
  const modPrefix: string = '[Find Players]';
  if (findNewPlayersRunning) {
    logger.debug(`${modPrefix} Module is still running, gonna retry later.`);

    return Promise.resolve();
  }

  try {
    findNewPlayersRunning = true;
    logger.info(`${modPrefix} Starting to find new player tags`);

    // Promise 1: Collect Player tags from all clans in one array
    const pipeline: {}[] = [];
    pipeline.push({ $project: { 'memberList.accountId': 1 } });
    const clanProfileCursor: QueryCursor<IClanProfileModel> = ClanProfile.find({}, { 'memberList.tag': 1 }).lean().cursor();

    const newPlayerTags: string[] = [];
    let clanCrawlCounter: number = 0;

    await clanProfileCursor.eachAsync(
      (clanProfile: IClanProfileModel) => {
        clanCrawlCounter += 1;
        const membersPlayerTags: string[] = [];
        const membersMap: Map<string, boolean> = new Map();
        const memberCount: number = clanProfile.memberList.length;
        for (const member of clanProfile.memberList) {
          const playerTag: string = member.tag;
          membersMap.set(playerTag, true);
          membersPlayerTags.push(playerTag);
        }
        const filter: {} = { tag: { $in: membersPlayerTags } };
        const projection: {} = { tag: 1 };

        return PlayerProfile.find(filter, projection).lean()
          .then((playerProfiles: IPlayerProfile[]) => {
            // If we have got a playerprofile for all clan members, return!
            if (playerProfiles.length === memberCount) { return; }

            // Remove all returned tags from our Map
            for (const profile of playerProfiles) {
              const tag: string = profile.tag;
              membersMap.delete(tag);
            }

            // All left tags in Map are new tags which we want to crawl
            for (const tag of membersMap.keys()) {
              newPlayerTags.push(tag);
            }
          });
      },
      { parallel: 50 }
    );
    logger.info(`${modPrefix} Found ${newPlayerTags.length} new player profiles!`);
    logger.info(`${modPrefix} Successfully crawled for new members of ${clanCrawlCounter} clans!`);

    await Bluebird.map(
      newPlayerTags,
      async (playerTag: string) => {
        return scheduler.getFullPlayerProfile(playerTag, true, 0, false).reflect()
          .then(() => {
            return Promise.resolve();
          });
      },
      { concurrency: 100 }
    );
    logger.info(`${modPrefix} ${newPlayerTags.length} profiles have been processed!`);
  } catch (err) {
    logger.error(err);
  } finally {
    findNewPlayersRunning = false;
  }
}
