import { NextFunction, Request, Response, Router } from 'express';
import { ArenaHelper,
  BattleType,
  CardHelper,
  gameTypes,
  IArenaDetails,
  ICardDetails,
  Locales } from 'wrap-royale';
import { redis } from '../config/redis';
import { IPopularDecksResponseEnriched, PreProcessHelper } from '../helpers/pre-processor';
import { IDeckStats } from '../models/deck-stats';

export const cardsRouter: Router = Router();

/**
 * Setup Pages route handlers.
 */
cardsRouter.get('/', cardsIndex);
cardsRouter.get('/:cardName', cardPage);

/**
 * Renders popular decks for a given battle type (and arena)
 */
async function cardsIndex(req: Request, res: Response, next: NextFunction): Promise<void> {
  const cardsMap: Map<number, ICardDetails> = CardHelper.cardsById;
  const cards: ICardDetails[] = Array.from(cardsMap.values());

  return res.render('cards/cards', { cards });
}

/**
 * Renders popular decks for a given battle type (and arena)
 */
async function cardPage(req: Request, res: Response, next: NextFunction): Promise<void> {
  // Make sure the card exists
  const cardSlug: string = req.params.cardName;
  let cardDetails: ICardDetails;
  try {
    cardDetails = CardHelper.getCardBySlug(cardSlug, Locales.En);
  } catch {
    return next();
  }

  // Arena details
  const arenaDetails: IArenaDetails = ArenaHelper.getArenaByCSVName(cardDetails.unlockArena);

  // Fetch the best ladder & challenge deck for the card
  const bestLadderDeckStats: IDeckStats = await redis.getBestDeckByCardId(cardDetails.id, BattleType.PvP);
  const bestChallengeDeckStats: IDeckStats = await redis.getBestDeckByCardId(cardDetails.id, BattleType.Challenge);

  // Enrich the deck stats for templating
  let bestLadderDeck: IPopularDecksResponseEnriched;
  if (bestLadderDeckStats) { bestLadderDeck = PreProcessHelper.preProcessPopularDecks([bestLadderDeckStats])[0]; }
  let bestChallengeDeck: IPopularDecksResponseEnriched;
  if (bestChallengeDeckStats) { bestChallengeDeck = PreProcessHelper.preProcessPopularDecks([bestChallengeDeckStats])[0]; }

  return res.render('cards/card', {
    bestLadderDeck,
    bestChallengeDeck,
    gameTypes,
    cardDetails,
    arenaDetails
  });
}
