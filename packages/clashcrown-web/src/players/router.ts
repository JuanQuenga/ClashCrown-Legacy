import * as Bluebird from 'bluebird';
import { NextFunction, Response, Router } from 'express';
import { Request } from 'express-serve-static-core';
import { Moment } from 'moment';
import * as moment from 'moment';
import { ArenaHelper,
  BattleType,
  ChallengeMode,
  HashtagHelper,
  ICardDetails,
  IPlayerProfileCard,
  IPlayerProfileCardDetails,
  PlayerBattleLog,
  PlayerProfile as CRPlayerProfile,
  PlayerProfileCard,
  UpcomingChests
} from 'wrap-royale';
import { RequestScheduler } from '../api/request-scheduler';
import { RestErrorCodes, SearchTypes } from '../common/types';
import { redis } from '../config/redis';
import { logger } from '../config/winston';
import { AutocompleteHelper, IAutocompleteResponse } from '../helpers/autocomplete';
import { IHistoricalTrophiesChartist,
  IPlayerBattleLogEnriched,
  IPlayerProfileCardEnriched,
  IPlayersDeckStatistics,
  IPopularDecksResponseEnriched,
  IUpcomingChestEnriched,
  PreProcessHelper
} from '../helpers/pre-processor';
import { CRBattleLogModel } from '../models/cr-battle-log';
import { IPlayerProfileModel,
  PlayerProfile
} from '../models/player-profile-model';

export const playersRouter: Router = Router();
const scheduler: RequestScheduler = RequestScheduler.scheduler;

/**
 * Setup Players route handlers.
 */
playersRouter.get('/:hashtag/get-cards', getCards);
playersRouter.get('/:hashtag/cards', validateHashtag, checkIfProfileExists, playerCards);
playersRouter.get('/:hashtag/decks', validateHashtag, checkIfProfileExists, playerDecks);
playersRouter.get('/:hashtag/battles', validateHashtag, checkIfProfileExists, playerBattles);
playersRouter.get('/:hashtag', validateHashtag, checkIfProfileExists, playerProfile);
playersRouter.get('/refresh/:hashtag', refreshPlayerProfile);
playersRouter.post('/autocomplete', autocomplete);

/**
 * Normalizes the passed hashtag and checks if the given Hashtag is valid. Renders an error page if not.
 */
async function validateHashtag(req: Request, res: Response, next: NextFunction): Promise<void> {
  // Validate hashtag
  const hashtag: string = HashtagHelper.normalizeHashtag(req.params.hashtag);
  if (!HashtagHelper.isValidHashtag(hashtag)) {
    return res.status(404).render('players/player-not-found', {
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

  // Get player profile and battlelogs
  const filter: {} = { tag: hashtag };
  const p1: Bluebird<IPlayerProfileModel> = <Bluebird<IPlayerProfileModel>>PlayerProfile.findOne(filter).lean().exec();

  const [profile] = await Promise.all([p1]);
  if (profile == null) {
    return res.status(404).render('players/player-not-found', {
      title: 'Player does not exist in our database yet',
      reason: RestErrorCodes.UnknownProfile,
      hashtag
    });
  }
  req.params.profile = profile;
  req.params.refreshedAgo = moment(profile.profileRefreshedAt).fromNow();
  req.params.badgeId = profile.clan ? profile.clan.badgeId : 0;
  req.params.clanName = profile.clan != null && profile.clan.name.length > 0 ? profile.clan.name : '<No name set>';
  req.params.playerName = /\S/.test(profile.name) ? profile.name : '<No name set>';

  return next();
}

async function getCards(req: Request, res: Response): Promise<void> {
  const hashtag: string = HashtagHelper.normalizeHashtag(req.params.hashtag);
  const upgradeCards: boolean = req.query.upgradeCards === 'true';

  // Check if player profile exists in our database
  if (!HashtagHelper.isValidHashtag(hashtag)) {
    res.status(404).json({ errorMessage: 'Invalid playertag', errorCode: RestErrorCodes.InvalidHashtag });

    return;
  }
  const filter: {} = { tag: hashtag };
  const projection: {} = { cards: 1 };
  const profile: { cards: IPlayerProfileCard[] } = <{ cards: IPlayerProfileCard[] }>await PlayerProfile.findOne(filter, projection)
    .lean().exec();
  if (profile == null) {
    res.status(404).json({ errorMessage: 'Profile does not exist in our database', errorCode: RestErrorCodes.UnknownProfile });

    return;
  }

  if (upgradeCards) {
    const parsedCards: PlayerProfileCard[] = profile.cards.map((x: IPlayerProfileCard) => PlayerProfileCard.FROM_JSON(x));
    profile.cards = parsedCards.map((x: PlayerProfileCard) => {
      x.level = x.getMaxUpgradeableCardLevel();

      return x.toJson();
    });
  }

  // Enrich cards with card details
  const enrichedCards: IPlayerProfileCardEnriched[] = profile.cards.map(PreProcessHelper.enrichPlayerCardWithDetails);

  // Get best decks for arena and challenge
  const arenaDecks: IPopularDecksResponseEnriched[] = await redis.getPopularDecks(BattleType.PvP, ArenaHelper.getArenaByNumber(12).id);
  const challengeDecks: IPopularDecksResponseEnriched[] = await redis.getPopularDecks(BattleType.Challenge, null, ChallengeMode.Grand);

  // Return cards
  res.status(200).json({ cards: enrichedCards, arenaDecks, challengeDecks });

  return;
}

async function playerCards(req: Request, res: Response): Promise<void> {
  const profile: IPlayerProfileModel = req.params.profile;
  const deserializedProfile: CRPlayerProfile = CRPlayerProfile.FROM_JSON(profile);
  const playerProfileCards: IPlayerProfileCardDetails[] = deserializedProfile.getCardsDetails();
  const toBeFoundCards: ICardDetails[] = deserializedProfile.getToBeFoundCards();

  // Everything is ok, render profile page
  const badgeId: number = req.params.badgeId;
  const clanName: string = req.params.clanName;
  const playerName: string = req.params.playerName;
  const leagueName: string = ArenaHelper.getArenaById(profile.arena.id).subtitle.en;
  const refreshedAgo: string = req.params.refreshedAgo;

  return res.render('players/player-cards', {
    profile: deserializedProfile,
    playerCards: playerProfileCards,
    toBeFoundCards,
    badgeId,
    clanName,
    playerName,
    leagueName,
    refreshedAgo
  });
}

/**
 * A player's profile page with all it's subpages / tabs
 */
async function playerProfile(req: Request, res: Response): Promise<void> {
  const profile: IPlayerProfileModel = req.params.profile;
  const deserializedProfile: CRPlayerProfile = CRPlayerProfile.FROM_JSON(profile);
  const deserializedUpcomingChests: UpcomingChests = UpcomingChests.FROM_JSON({ items: profile.upcomingChests });
  const regularChests: IUpcomingChestEnriched[] = PreProcessHelper.preProcessUpcomingChests(deserializedUpcomingChests.regularChests);
  const specialChests: IUpcomingChestEnriched[] = PreProcessHelper.preProcessUpcomingChests(deserializedUpcomingChests.specialChests);
  const currentDeck: IPlayerProfileCardDetails[] = deserializedProfile.currentDeck
    .map((x: PlayerProfileCard) => x.getPersonalizedCardDetails());
  const refreshedAgo: string = req.params.refreshedAgo;

  // Everything is ok, render profile page
  const badgeId: number = req.params.badgeId;
  const clanName: string = req.params.clanName;
  const playerName: string = req.params.playerName;
  const leagueName: string = ArenaHelper.getArenaById(profile.arena.id).subtitle.en;
  let trophyProgress: IHistoricalTrophiesChartist = null;
  if (profile.historical != null && profile.historical.trophies != null) {
    trophyProgress = PreProcessHelper.prepareHistoricalTrophiesForChartist(profile.historical.trophies);
  }

  return res.render('players/player-profile', {
    title: `${profile.name}'s Clash Royale profile`,
    profile: deserializedProfile,
    regularChests,
    specialChests,
    badgeId,
    clanName,
    playerName,
    leagueName,
    trophyProgress,
    refreshedAgo,
    currentDeck
  });
}

/**
 * A player's battle page (battle log)
 */
async function playerBattles(req: Request, res: Response): Promise<void> {
  const hashtag: string = req.params.hashtag;
  const profile: IPlayerProfileModel = req.params.profile;
  const clanName: string = req.params.clanName;
  const playerName: string = req.params.playerName;
  const refreshedAgo: string = req.params.refreshedAgo;
  const badgeId: number = req.params.badgeId;
  const battleLogs: PlayerBattleLog[] = await CRBattleLogModel.getPlayersBattleLogs(hashtag);
  const preparedLogs: IPlayerBattleLogEnriched[] = PreProcessHelper.preProcessBattleLogs(battleLogs);

  return res.render('players/player-battle-logs', {
    title: `${profile.name}'s Clash Royale battle logs`,
    profile,
    battleLogs: preparedLogs,
    badgeId,
    clanName,
    playerName,
    refreshedAgo
  });
}

async function playerDecks(req: Request, res: Response): Promise<void> {
  const hashtag: string = req.params.hashtag;
  const profile: IPlayerProfileModel = req.params.profile;
  const clanName: string = req.params.clanName;
  const playerName: string = req.params.playerName;
  const refreshedAgo: string = req.params.refreshedAgo;
  const badgeId: number = req.params.badgeId;
  const battleLogs: PlayerBattleLog[] = await CRBattleLogModel.getPlayersBattleLogs(hashtag);
  const groupedDeckStats: IPlayersDeckStatistics[] = PreProcessHelper.preProcessPlayerDecks(battleLogs);

  return res.render('players/player-decks', {
    title: `${profile.name}'s Clash Royale battle decks`,
    profile,
    battleLogs,
    badgeId,
    clanName,
    deckStats: groupedDeckStats,
    playerName,
    refreshedAgo
  });
}

/**
 * Performs a profile refresh (fetch new data from API).
 * We got to check if the user is allowed to refresh this profile.
 */
async function refreshPlayerProfile(req: Request, res: Response): Promise<Response> {
  const hashtag: string = HashtagHelper.normalizeHashtag(req.params.hashtag);

  // Check if given hashtag is valid
  if (!HashtagHelper.isValidHashtag) {
    return res.status(403).json({ errorMessage: 'Invalid hashtag provided.', errorCode: RestErrorCodes.InvalidHashtag });
  }

  // Check in our database if last refresh is long enough ago
  const filter: {} = { tag: hashtag };
  const projection: {} = { profileRefreshedAt: 1 };
  const profile: IPlayerProfileModel = <IPlayerProfileModel>await PlayerProfile.findOne(filter, projection).lean();
  if (profile != null) {
    const minRefreshDate: Moment = moment().subtract(1, 'hours');
    if (minRefreshDate.isBefore(profile.profileRefreshedAt)) {
      // Profile has been already refreshed within the past hour
      return res.status(403).json({
        errorMessage: 'Profiles can be updated only once an hour!',
        errorCode: RestErrorCodes.RefreshLimitExceeded
      });
    }
  }

  // Valid refresh, let's request a refresh
  try {
    await scheduler.getFullPlayerProfile(hashtag, true, 9);

    return res.status(200).json({});
  } catch (err) {
    // logger.error('Error while refreshing a player profile: ', err);

    return res.status(500).json({
      errorMessage: 'Unknown server error while refreshing the profile',
      errorCode: RestErrorCodes.RefreshProfilefailed
    });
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
  const projection: {} = { trophies: 1, name: 1, tag: 1, clan: 1 };

  // If passed string is a player tag
  if (searchType === SearchTypes.Hashtag) {
    const playerTag: string = HashtagHelper.normalizeHashtag(searchQuery);

    try {
      const playerTagquery: {} = { tag: playerTag };
      const profiles: IPlayerProfileModel[] = <IPlayerProfileModel[]>await PlayerProfile.find(playerTagquery, projection).lean().limit(40);
      const responseJson: IAutocompleteResponse = AutocompleteHelper.convertProfilesToAutocompleteResponse(profiles);

      return res.json(responseJson);
    } catch (err) {
      logger.error('Exception while querying PlayerProfile in autocompletePlayer function: ', err);

      return res.status(500).json({
        error: 'Unknown server error while fetching player profiles',
        errorCode: RestErrorCodes.UnknwonDatabaseError
      });
    }
  }

  // Passed string is a player name
  const searchName: string = `${searchQuery.normalize('NFD').toLowerCase()}`;
  const searchNameEscaped: string = AutocompleteHelper.escapeRegExp(searchName);
  const query: {} = { nameNormalized: new RegExp(`^${searchNameEscaped}`) }; // 'Starts with' regex expression

  try {
    const profiles: IPlayerProfileModel[] = <IPlayerProfileModel[]>await PlayerProfile.find(query, projection).lean().limit(40);
    const responseJson: IAutocompleteResponse = AutocompleteHelper.convertProfilesToAutocompleteResponse(profiles);

    return res.json(responseJson);
  } catch (err) {
    logger.error('Exception while querying PlayerProfile in autocompletePlayer function: ', err);

    return res.status(500).json({
      error: 'Unknown server error while fetching player profile',
      errorCode: RestErrorCodes.UnknwonDatabaseError
    });
  }
}
