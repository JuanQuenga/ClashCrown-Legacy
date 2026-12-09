import * as Bluebird from 'bluebird';
import { QueryCursor } from 'mongoose';
import { RequestScheduler } from '../../api/request-scheduler';
import { mongooseConnect } from '../../config/mongodb';
import { logger } from '../../config/winston';
import { ClanProfile, IClanProfileModel } from '../../models/clan-profile-model';
import { Leaderboards } from './leaderboards';

const minute: number = 60 * 1000;
let scheduler: RequestScheduler;
mongooseConnect
  .then(async () => await RequestScheduler.INITIALIZE())
  .then(async () => {
    scheduler = RequestScheduler.scheduler;

    // Setup repeating jobs
    // Clan leaderboards
    await Bluebird.resolve(Leaderboards.upsertLeaderboards(scheduler)).reflect();
    setInterval(Leaderboards.upsertLeaderboards.bind(null, scheduler), minute * 5);

    await Bluebird.resolve(refreshClanProfiles()).reflect();
    // await Bluebird.resolve(findNewClans()).reflect();
    setInterval(refreshClanProfiles, 30 * minute);
    // setInterval(findNewClans, 120 * minute);
  });

let refreshClanProfilesRunning: boolean = false;
/**
 * Refreshes clanProfiles which have been last crawled 24h+ ago
 */
async function refreshClanProfiles(): Promise<void> {
  const modPrefix: string = '[Refresh Profiles]';
  if (refreshClanProfilesRunning) {
    logger.debug(`${modPrefix} Module is still running, gonna retry later.`);

    return Promise.resolve();
  }

  refreshClanProfilesRunning = true;
  logger.info(`${modPrefix} Starting to look for clantags which need to get refreshed`);

  try {
    // Find all Clanprofiles which have been last crawled 24h+ ago
    const snapDate: Date = new Date();
    const oneHour: number = 60 * 60 * 1000;
    const filter: {} = { profileRefreshedAt: { $lt: new Date(snapDate.valueOf() - 24 * oneHour) } };
    const projection: {} = { tag: 1 };
    const profileCursor: QueryCursor<IClanProfileModel> = ClanProfile.find(filter, projection).lean().cursor();

    const outdatedClanTags: string[] = [];
    await profileCursor.eachAsync(
      (clanProfile: IClanProfileModel) => {
        outdatedClanTags.push(clanProfile.tag);
      },
      { parallel: 50 }
    );

    // ReCrawl outdated clan profiles
    logger.info(`${modPrefix} ${outdatedClanTags.length} clan profiles have to be refreshed, starting to crawl them now.`);
    await Bluebird.map(
      outdatedClanTags,
      async (tag: string) => {
        await scheduler.getClanProfile(tag, true, 1).reflect();

        return Promise.resolve();
      },
      { concurrency: 500 }
    );
  } catch (err) {
    logger.error(err);
  } finally {
    refreshClanProfilesRunning = false;
  }

  return Promise.resolve();
}

// let findNewClansRunning: boolean = false;
/*
 * Finds new clan profiles by checking all players' current clan
 */
/*async function findNewClans(): Promise<void> {
  const modPrefix: string = '[Find Clans]';
  if (findNewClansRunning) {
    logger.debug(`${modPrefix} Module is still running, gonna retry later.`);

    return Promise.resolve();
  }
  logger.info(`${modPrefix} Starting to look for new clans`);
  findNewClansRunning = true;

  try {
    // First get all clantags from clan database
    const existingClanTags: Map<string, boolean> = new Map();
    const clanProjection: {} = { tag: 1 };
    const clanCursor: QueryCursor<IClanProfileModel> = ClanProfile.find({}, clanProjection).lean().cursor();
    await clanCursor.eachAsync(
      (profile: IClanProfileModel) => {
        existingClanTags.set(profile.tag, true);
      },
      { parallel: 200 }
    );

    // Now iterate through players and check if players are in a clan which we haven't got yet
    const filter: {} = { clan: { $exists: true }};
    const projection: {} = { tag: 1, clan: 1 };
    const playerCursor: QueryCursor<IPlayerProfileModel> = PlayerProfile.find(filter, projection).lean().cursor();
    const newClanTags: string[] = [];
    await playerCursor.eachAsync(
      (profile: IPlayerProfileModel) => {
        if (profile.clan == null) { return; }

        // Already checked this clan? Then return
        if (existingClanTags.has(profile.clan.tag)) { return; }

        // Add to new clan tags list if we couldn't find a clan with that profile
        newClanTags.push(profile.clan.tag);

        // Since we have added this tag to the newClanTags array, we need to make sure that we won't add it again!
        existingClanTags.set(profile.clan.tag, true);
      },
      { parallel: 200 }
    );

    logger.info(`${modPrefix} Found ${newClanTags.length} new clans. Going to crawl them now.`);

    await Bluebird.map(
      newClanTags,
      async (clanTag: string) => {
        await scheduler.getClanProfile(clanTag, true, 1, false).reflect();
      },
      { concurrency: 500 }
    );

    logger.info(`${modPrefix} Successfully crawled ${newClanTags.length} new clans.`);
  } catch (err) {
    logger.error(err);
  } finally {
    findNewClansRunning = false;
  }
}*/
