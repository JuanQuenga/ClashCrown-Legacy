/**
 * Deck related routes
 */
import * as Joi from 'joi';
import { Next, Request, RequestHandler, Response } from 'restify';
import * as errors from 'restify-errors';
import { BattleType } from 'wrap-royale';
import { logger } from '../../../config/winston';
import { DeckOfTheDay, IDeckOfTheDay } from '../../../models/deck-of-the-day';
import { DeckStats, IDeckStats } from '../../../models/deck-stats';

/**
 * Validates bad params and sets defaults for the handler.
 * @param req Restify request object
 * @param res Restify response object
 * @param next Restify next callback
 */
// tslint:disable-next-line:variable-name
export const validateDailyBestDecks: RequestHandler = async (req: Request, _res: Response, next: Next): Promise<void> => {
  const dailyBestDeckSchema: Joi.ObjectSchema = Joi.object({
    limit: Joi.number().max(100).integer().min(1).default(5)
  }).required();

  const { error, value: validatedParams } = Joi.validate(req.query, dailyBestDeckSchema);
  if (error) {
    next(new errors.BadRequestError(error));

    return;
  }
  req.query = <IDeckOfTheDayOptions>validatedParams;

  return next();
};

/**
 * Best deck of the day for a given date.
 * @param req Restify request object
 * @param res Restify response object
 * @param next Restify next callback
 */
export const dailyBestDecks: RequestHandler = async (req: Request, res: Response, next: Next): Promise<void> => {
  const loggerPrefix: string = '[Daily Best Decks]';
  try {
    const decks: IDeckOfTheDay[] = <IDeckOfTheDay[]>await DeckOfTheDay.find().lean().sort({ day: -1 }).limit(req.query.limit);
    res.json(200, decks);
  } catch (err) {
    logger.error(`${loggerPrefix} Error occured while trying to get decks of the day`, err);

    return next(new errors.InternalServerError('Exception while trying to get decks of the day from database.'));
  }

  return next();
};

/**
 * Validates bad params and sets defaults for the handler.
 * @param req Restify request object
 * @param res Restify response object
 * @param next Restify next callback
 */
// tslint:disable-next-line:variable-name
export const validateMostPopularDecks: RequestHandler = async (req: Request, _res: Response, next: Next): Promise<void> => {
  const validBattleTypes: string[] = <string[]>Object.keys(BattleType).map((k: string) => BattleType[k]);
  const mostPopularDecksSchema: Joi.ObjectSchema = Joi.object({
    limit: Joi.number().max(100).integer().min(1).default(4),
    battleType: Joi.string().valid(validBattleTypes).default('challenge'),
    arenaId: Joi.number().min(54000000)
  }).required();

  const { error, value: validatedParams } = Joi.validate(req.query, mostPopularDecksSchema);
  if (error) {
    next(new errors.BadRequestError(error));

    return;
  }
  req.query = <IMostPopularDeckOptions>validatedParams;

  return next();
};

/**
 * Access the most popular decks for a given game type (and arena if PvP).
 *
 * Notes: Filters for decks with more than 100 recorded games first. Always returns the result
 * from the latest week.
 * @param req Restify request object
 * @param res Restify response object
 * @param next Restify next callback
 */
export const mostPopularDecks: RequestHandler = async (req: Request, res: Response, next: Next): Promise<void> => {
  const loggerPrefix: string = '[Daily Best Decks]';
  try {
    const filter: {} = { gameType: req.query.battleType, totalGames: { $gt: 100 } };
    const sortOptions: {} = { battleDate: -1, totalGames: -1 };
    const deckStats: IDeckStats = <IDeckStats>await DeckStats.find(filter).lean().sort(sortOptions).limit(req.query.limit);
    res.json(200, deckStats);
  } catch (err) {
    logger.error(`${loggerPrefix} Error occured while trying to get deck stats`, err);
    next(new errors.InternalServerError('Exception while trying to get deckstats from database.'));

    return;
  }

  return next();
};

interface IDeckOfTheDayOptions {
  limit: string;
}

interface IMostPopularDeckOptions {
  limit: string;
  battleType: string;
  arenaId: string;
}
