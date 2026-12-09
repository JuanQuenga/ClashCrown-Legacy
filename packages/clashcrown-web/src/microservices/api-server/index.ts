/**
 * Restify starting point
 */
import { MongooseThenable } from 'mongoose';
import { Server } from 'restify';
// tslint:disable-next-line:no-duplicate-imports
import * as restify from 'restify';
import * as corsMiddleware from 'restify-cors-middleware';
// tslint:disable-next-line:no-duplicate-imports
import { CorsMiddleware } from 'restify-cors-middleware';
import { config } from '../../config/config';
import { mongooseConnect } from '../../config/mongodb';
import { logger } from '../../config/winston';
import { dailyBestDecks, mostPopularDecks, validateDailyBestDecks, validateMostPopularDecks } from './routes/decks';
import { getFacts } from './routes/facts';
import { health } from './routes/health';
import { isAuthenticated } from './security/jwt-authentication';

const server: Server = restify.createServer({
  name: config.apiServer.name,
  version: '1.0.0'
});

const cors: CorsMiddleware = corsMiddleware({
  origins: ['*'],
  allowHeaders: ['*'],
  exposeHeaders: ['*']
});

// Remove duplicate / trailing slashes for internal routing
server.pre(restify.plugins.pre.sanitizePath());

server.pre(cors.preflight);
server.use(cors.actual);
server.use(restify.plugins.authorizationParser());
server.use(restify.plugins.bodyParser({ mapParams: false }));
server.use(restify.plugins.queryParser());
server.use(restify.plugins.gzipResponse());

// Util Routes
server.get('/v1/health', isAuthenticated, health);
server.get('/v1/facts', isAuthenticated, getFacts);

// Deck Routes
server.get('/v1/decks/daily-bests', isAuthenticated, validateDailyBestDecks, dailyBestDecks);
server.get('/v1/decks/most-popular', isAuthenticated, validateMostPopularDecks, mostPopularDecks);

const p1: MongooseThenable = mongooseConnect;

Promise.all([p1]).then(() => {
  logger.info('Initialization done. Starting RESTify Api Server');
  server.listen(config.apiServer.port);
});
