/**
 * Express.js Middleware + Router setup
 */

import * as bodyParser from 'body-parser';
import * as express from 'express';
import * as helmet from 'helmet';
import * as createError from 'http-errors';
import * as path from 'path';
import { cardsRouter } from '../cards/router';
import { clansRouter } from '../clans/router';
import { decksRouter } from '../decks/router';
import { errorHandler } from '../errors/handler';
import { leaderboardsRouter } from '../leaderboards/router';
import { pagesRouter } from '../pages/router';
import { playersRouter } from '../players/router';
import { config } from './config';

/**
 * Create Express Server.
 */
export const app: express.Express = express(); // tslint:disable-line:export-name

/**
 * Express configuration.
 */
// tslint:disable:no-backbone-get-set-outside-model
app.set('view engine', 'pug');
app.set('views', path.join(config.appRoot, 'src'));
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(helmet({
  frameguard: false
}));

// Application wide variables which should be available in templates
app.use((_req: express.Request, res: express.Response, next: express.NextFunction) => { // tslint:disable-line:variable-name
  res.locals = {
    title: 'Clash Royale statistics - ClashCrown.com'
  };

  return next();
});

/**
 * Setup express routes.
 */
app.use('/', pagesRouter);
app.use('/leaderboards', leaderboardsRouter);
app.use('/players', playersRouter);
app.use('/clans', clansRouter);
app.use('/decks', decksRouter);
app.use('/cards', cardsRouter);
// tslint:enable:no-backbone-get-set-outside-model

const wwwRootPath: string = path.join(__dirname, '..', 'wwwroot');
app.use(express.static(wwwRootPath, { maxAge: '4h' }));

/**
 * Error handlers
 */
// tslint:disable-next-line:variable-name
app.use((req: express.Request, _res: express.Response, next: express.NextFunction) => {
  next(new createError.NotFound(req.path));
});
app.use(errorHandler);
