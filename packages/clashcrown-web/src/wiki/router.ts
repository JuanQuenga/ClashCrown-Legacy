import { NextFunction, Response, Router } from 'express';
import { Request } from 'express-serve-static-core';
import { ArenaHelper, BaseCard, Cards, CRApi, IArenaDetails, ICardDetails  } from 'wrap-royale';
import { config } from '../config/config';
const baseUri: string = config.api.baseUrl;
const apiToken: string = config.api.jwt;
const api: CRApi = new CRApi(baseUri, apiToken);

export const wikiRouter: Router = Router();

/**
 * Setup Wiki route handlers.
 */
wikiRouter.get('/cards/:card', validateCard, cardWikiPage);

/**
 * Finds the given card. Renders an error page if not found.
 * @param req Requst
 * @param res Response
 * @param next NextFunction
 */
async function validateCard(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const cardId: number = parseInt(req.params.card, 10);
    const cards: Cards = await api.cards();
    const card: BaseCard = cards.items.find((c: BaseCard) => c.id === cardId);
    const cardDetails: ICardDetails = await card.getCardDetails();
    req.params.card = cardDetails;

    const arenas: IArenaDetails[] = ArenaHelper.getAllArenas();
    const arenaDetails: IArenaDetails = arenas.find((a: IArenaDetails) => a.name.en.replace(' ', '') === cardDetails.unlockArena);
    req.params.arena = arenaDetails;

    return next();
  } catch (err) {
    return res.status(404).render('wiki/wiki-not-found', {
      title: 'Invalid Card Provided'
    });
  }
}

/**
 * Render the wiki page for a card.
 * @param req Request
 * @param res Response
 * @param next NextFunction
 */
// tslint:disable-next-line:variable-name
async function cardWikiPage(req: Request, res: Response, _next: NextFunction): Promise<void> {

  return res.render('wiki/wiki-card-page', {
    card: req.params.card,
    arena: req.params.arena
  });
}
