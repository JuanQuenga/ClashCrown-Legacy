import { IPlayerLeaderboards } from 'common/types';
import { NextFunction, Request, Response, Router } from 'express';
import * as moment from 'moment';
import { IClanLeaderboard, ILocationDetails, IPlayerLeaderboard, LocationHelper } from 'wrap-royale';
import { RequestScheduler } from '../api/request-scheduler';
import { redis } from '../config/redis';
import { logger } from '../config/winston';
import { IClanLeaderboardEnriched, PreProcessHelper } from '../helpers/pre-processor';

export const leaderboardsRouter: Router = Router();
const scheduler: RequestScheduler = RequestScheduler.scheduler;

/**
 * Setup Players route handlers.
 */
leaderboardsRouter.get('/players/:countrySlug', isValidCountryCode, playerLeaderboards);
leaderboardsRouter.get('/clans/:countrySlug', isValidCountryCode, clanLeaderboards);
leaderboardsRouter.get('/challenge-cards', challengeLeaderboards);
leaderboardsRouter.get('/level-one', levelOneLeaderboards);

/**
 * Shows top clans for a specific region
 */
// tslint:disable-next-line:variable-name
async function levelOneLeaderboards(_req: Request, res: Response, next: NextFunction): Promise<void> {
  let leaderboard: IPlayerLeaderboards = null;
  try {
    leaderboard = await redis.getLevelOnePlayerLeaderboard();
  } catch (err) {
    logger.error('Error while trying to fetch challenge leaderboards', err);

    return next(err);
  }

  return res.render('leaderboards/level-one-leaderboard', {
    title: 'Clash Royale top level one players',
    leaderboard: leaderboard,
    updatedAgo: moment(leaderboard.date).fromNow()
  });
}

// tslint:disable-next-line:variable-name
async function challengeLeaderboards(_req: Request, res: Response, next: NextFunction): Promise<void> {
  let leaderboard: IPlayerLeaderboards = null;
  try {
    leaderboard = await redis.getChallengeCardsLeaderboard();
  } catch (err) {
    logger.error('Error while trying to fetch challenge leaderboards', err);

    return next(err);
  }
  // const enrichedLeaderboard: IClanLeaderboardEnriched = PreProcessHelper.preProcessClanLeaderboards(leaderboard);

  return res.render('leaderboards/challenge-leaderboard', {
    title: 'Clash Royale top challenge players',
    leaderboard: leaderboard,
    updatedAgo: moment(leaderboard.date).fromNow()
  });
}

async function isValidCountryCode(req: Request, res: Response, next: NextFunction): Promise<void> {
  const countrySlug: string = req.params.countrySlug;
  if (countrySlug === 'global') {
    const locationDetails: ILocationDetails = {
      iconUrls: null,
      slug: 'global',
      id: -1,
      name: 'Global',
      isCountry: false
    };
    req.params.countryDetails = locationDetails;

    return next();
  }

  // Get country details
  let countryDetails: ILocationDetails;
  countryDetails = LocationHelper.getLocationBySlug(countrySlug);

  // If passed parameter is not a valid country render a 404 page
  if (countryDetails == null || !countryDetails.isCountry) {
    return res.status(404).render('errors/404');
  }

  // Valid country, let's pass the details into the next route
  req.params.countryDetails = countryDetails;

  return next();
}

/**
 * Shows top players for a specific region
 */
async function playerLeaderboards(req: Request, res: Response, next: NextFunction): Promise<void> {
  const selectedCountry: ILocationDetails = req.params.countryDetails;
  const countryCode: string | number = selectedCountry.id === -1 ? 'global' : selectedCountry.id;
  const locationList: ILocationDetails[] = Array.from(LocationHelper.getAllLocations());
  const countryList: ILocationDetails[] = locationList.filter((x: ILocationDetails) => x.isCountry);

  let leaderboard: IPlayerLeaderboard = null;
  try {
    leaderboard = await scheduler.getPlayerRankingsByLocation(countryCode.toString(), false, 9);
  } catch (err) {
    logger.error('Error while trying to fetch player leaderboards', err);

    return next(err);
  }

  return res.render('leaderboards/players-leaderboard', {
    title: `Clash Royale player leaderboard in ${countryCode}`,
    selectedCountry,
    countryList,
    leaderboard,
    updatedAgo: moment(leaderboard.fetchedAt).fromNow()
  });
}

/**
 * Shows top clans for a specific region
 */
async function clanLeaderboards(req: Request, res: Response, next: NextFunction): Promise<void> {
  const selectedCountry: ILocationDetails = req.params.countryDetails;
  const countryCode: string | number = selectedCountry.id === -1 ? 'global' : selectedCountry.id;
  const locationList: ILocationDetails[] = Array.from(LocationHelper.getAllLocations());
  const countryList: ILocationDetails[] = locationList.filter((x: ILocationDetails) => x.isCountry);

  let leaderboard: IClanLeaderboard = null;
  try {
    leaderboard = await scheduler.getClanRankingsByLocation(countryCode.toString(), false, 9);
  } catch (err) {
    logger.error('Error while trying to fetch clan leaderboards', err);

    return next(err);
  }
  const enrichedLeaderboard: IClanLeaderboardEnriched = PreProcessHelper.preProcessClanLeaderboards(leaderboard);

  return res.render('leaderboards/clans-leaderboard', {
    title: `Clash Royale clan leaderboard in ${countryCode}`,
    selectedCountry,
    countryList,
    leaderboard: enrichedLeaderboard,
    updatedAgo: moment(leaderboard.fetchedAt).fromNow()
  });
}
