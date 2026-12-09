/**
 * Random Clash Royale Facts
 */
import { Next, Request, RequestHandler, Response } from 'restify';
import * as errors from 'restify-errors';
import { IRandomFact } from '../../../common/types';
import { redis } from '../../../config/redis';
import { logger } from '../../../config/winston';

// tslint:disable-next-line:variable-name
export const getFacts: RequestHandler = async (_req: Request, res: Response, next: Next): Promise<void> => {
  let facts: IRandomFact[] = [];
  try {
    facts = await redis.getAllFacts(50);
    res.json(200, facts);
  } catch (err) {
    logger.error('Error occured while trying to get random facts from redis', err);

    return next(new errors.InternalServerError('Exception while trying to get random facts from database.'));
  }

  return next();
};
