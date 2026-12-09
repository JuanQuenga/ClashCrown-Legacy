import * as Bluebird from 'bluebird';
import { Router } from 'express';
import { Request, Response } from 'express-serve-static-core';
import { IRandomFact } from '../common/types';
import { redis } from '../config/redis';
import { DeckOfTheDay, deserializeDecksOfTheDay, IDeckOfTheDayModel } from '../models/deck-of-the-day';

export const pagesRouter: Router = Router();

/**
 * Setup Pages route handlers.
 */
pagesRouter.get('/', home);

/**
 * Implement route handlers
 */
// tslint:disable-next-line:variable-name
async function home(_req: Request, res: Response): Promise<void> {
  const p1: Bluebird<IDeckOfTheDayModel[]> = DeckOfTheDay.find({}).sort({ day: -1 }).limit(5).exec();
  const p2: Promise<IRandomFact[]> = redis.getAllFacts(3);
  const [decksOfTheDay, randomFacts] = await Promise.all([p1, p2]);
  res.render('pages/home', {
    title: 'Clash Royale Statistics - ClashCrown.com',
    randomFacts,
    decksOfTheDay: deserializeDecksOfTheDay(decksOfTheDay)
  });
}
