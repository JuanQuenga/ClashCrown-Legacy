import * as Bluebird from 'bluebird';
import { NextFunction, Response, Router } from 'express';
import { Request } from 'express-serve-static-core';
import { Moment } from 'moment';
import * as moment from 'moment';
import { HashtagHelper, ILocationDetails, LocationHelper } from 'wrap-royale';
import { RequestScheduler } from '../api/request-scheduler';
import { RestErrorCodes, SearchTypes } from '../common/types';
import { logger } from '../config/winston';
import { AutocompleteHelper, IAutocompleteResponse } from '../helpers/autocomplete';
import { IHistoricalTrophiesChartist, PreProcessHelper } from '../helpers/pre-processor';
import { ClanProfile, IClanProfileModel } from '../models/clan-profile-model';

export const clansRouter: Router = Router();
const scheduler: RequestScheduler = RequestScheduler.scheduler;

/**
 * Setup Players route handlers.
 */
clansRouter.get('/:hashtag', validateHashtag, checkIfProfileExists, clanProfile);
clansRouter.get('/refresh/:hashtag', refreshClanProfile);
clansRouter.post('/autocomplete', autocomplete);

/**
 * Normalizes the passed hashtag and checks if the given Hashtag is valid. Renders an error page if not.
 */
async function validateHashtag(req: Request, res: Response, next: NextFunction): Promise<void> {
  // Validate hashtag
  const hashtag: string = HashtagHelper.normalizeHashtag(req.params.hashtag);
  if (!HashtagHelper.isValidHashtag(hashtag)) {
    return res.status(404).render('clans/clan-not-found', {
      title: 'Invalid hashtag provided',
      reason: RestErrorCodes.InvalidHashtag,
      hashtag
    });
  }
  req.params.hashtag = hashtag;

  return next();
}

/**
 * Checks if the given profile exists in our database and renders an error if page if not.
 */
async function checkIfProfileExists(req: Request, res: Response, next: NextFunction): Promise<void> {
  const hashtag: string = req.params.hashtag;

  // Get clan profile and battlelogs
  const filter: {} = { tag: hashtag };
  const p1: Bluebird<IClanProfileModel> = <Bluebird<IClanProfileModel>>ClanProfile.findOne(filter).lean().exec();

  const [profile] = await Promise.all([p1]);
  if (profile == null) {
    return res.status(404).render('clans/clan-not-found', {
      title: 'Clan does not exist in our database yet',
      reason: RestErrorCodes.UnknownProfile,
      hashtag
    });
  }
  req.params.profile = profile;
  req.params.refreshedAgo = moment(profile.profileRefreshedAt).fromNow();
  req.params.clanName = /\S/.test(profile.name) ? profile.name : '<No name set>';

  return next();
}

/**
 * A clan's profile page with all it's subpages / tabs
 */
async function clanProfile(req: Request, res: Response): Promise<void> {
  const profile: IClanProfileModel = req.params.profile;
  const refreshedAgo: string = req.params.refreshedAgo;
  const clanName: string = req.params.clanName;
  const location: ILocationDetails = LocationHelper.getLocationById(profile.location.id);
  let trophyProgress: IHistoricalTrophiesChartist = null;
  if (profile.historical != null && profile.historical.trophies != null) {
    trophyProgress = PreProcessHelper.prepareHistoricalTrophiesForChartist(profile.historical.trophies);
  }

  // Everything is ok, render profile page
  return res.render('clans/clan-profile', {
    title: `${profile.name}'s Clash Royale profile`,
    profile,
    refreshedAgo,
    trophyProgress,
    clanName,
    location
  });
}

/**
 * Performs a profile refresh (fetch new data from API). *
 * We got to check if the user is allowed to refresh this profile again.
 */
async function refreshClanProfile(req: Request, res: Response): Promise<Response> {
  const hashtag: string = HashtagHelper.normalizeHashtag(req.params.hashtag);

  // Check if given hashtag is valid
  if (!HashtagHelper.isValidHashtag) {
    return res.status(403).json({ errorMessage: 'Invalid hashtag provided.', errorCode: 'invalidHashtag' });
  }

  // Check in our database if last refresh is long enough ago
  const filter: {} = { tag: hashtag };
  const projection: {} = { profileRefreshedAt: 1 };
  const profile: IClanProfileModel = <IClanProfileModel>await ClanProfile.findOne(filter, projection).lean();
  if (profile != null) {
    const minRefreshDate: Moment = moment().subtract(1, 'hours');
    if (minRefreshDate.isBefore(profile.profileRefreshedAt)) {
      // Profile has been already refreshed within the past hour
      return res.status(403).json({ errorMessage: 'Profiles can be updated only once an hour!', errorCode: 'refreshLimitExceeded' });
    }
  }

  // Valid refresh, let's request a refresh
  try {
    await scheduler.getClanProfile(hashtag, true, 9);

    return res.status(200).json({});
  } catch (err) {
    logger.error('Error while refreshing a player profile: ', err);

    return res.status(500).json({ errorMessage: 'Unknown server error while refreshing the profile', errorCode: 'refreshProfileFailed' });
  }
}

/**
 * Returns autocomplete suggestions for player search by name (or tag)
 */
async function autocomplete(req: Request, res: Response): Promise<Response> {
  // Parse and validate request
  const searchQuery: string = req.body.query;
  const searchType: string = req.body.searchType != null ? req.body.searchType : 'hashtag';
  if (searchQuery == null) {
    return res.status(403).json({ error: 'Missing search query object', errorCode: 'missingSearchParam' });
  }
  if (searchQuery.length > 255) {
    return res.status(403).json({ error: 'Request exceeds max size', errorCode: 'invalidSearchParam' });
  }

  // Expose as little as possible
  const projection: {} = { clanScore: 1, name: 1, tag: 1, badgeId: 1, membersCount: 1 };

  // If passed string is a player tag
  if (searchType === SearchTypes.Hashtag) {
    const playerTag: string = HashtagHelper.normalizeHashtag(searchQuery);

    try {
      const playerTagquery: {} = { tag: playerTag };
      const profiles: IClanProfileModel[] = <IClanProfileModel[]>await ClanProfile.find(playerTagquery, projection)
        .sort({ clanScore: -1 }).lean().limit(25);
      const responseJson: IAutocompleteResponse = AutocompleteHelper.convertProfilesToAutocompleteResponse(profiles);

      return res.json(responseJson);
    } catch (err) {
      logger.error('Exception while querying PlayerProfile in autocompletePlayer function: ', err);

      return res.status(500).json({ error: 'Unknown server error while fetching player profiles', errorCode: 'unknownDatabaseError' });
    }
  }

  /**
   * Search term is apparently a playername
   */
  const searchName: string = `${searchQuery.normalize('NFD').toLowerCase()}`;
  const searchNameEscaped: string = AutocompleteHelper.escapeRegExp(searchName);
  const query: {} = { nameNormalized: new RegExp(`^${searchNameEscaped}`) }; // 'Starts with' regex expression

  try {
    const profiles: IClanProfileModel[] = <IClanProfileModel[]>await ClanProfile.find(query, projection)
      .sort({ clanScore: -1 }).lean().limit(25);
    const responseJson: IAutocompleteResponse = AutocompleteHelper.convertProfilesToAutocompleteResponse(profiles);

    return res.json(responseJson);
  } catch (err) {
    logger.error('Exception while querying PlayerProfile in autocompletePlayer function: ', err);

    return res.status(500).json({ error: 'Unknown server error while fetching player profile' });
  }
}
