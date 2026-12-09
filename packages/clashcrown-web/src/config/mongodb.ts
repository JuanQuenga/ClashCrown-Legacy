/**
 * MongoDB configuration (event handler + connection properties)
 */
import * as Bluebird from 'bluebird';
import mongoose = require('mongoose'); // tslint:disable-line:no-require-imports
import * as util from 'util';
import { config } from './config';
import { logger } from './winston';

/**
 * MongoDB setup.
 */
const mongoUri: string = config.mongo.host;
mongoose.Promise = Bluebird;
export const mongooseConnect: mongoose.MongooseThenable = mongoose.connect(mongoUri, {
  useMongoClient: true,
  poolSize: 10,
  autoReconnect: true,
  reconnectTries: Number.MAX_VALUE,
  reconnectInterval: 1000,
  socketTimeoutMS: 6 * 60 * 1000,
  connectTimeoutMS: 0
});

mongoose.connection.on('error', () => {
  logger.error(`Unable to connect to database: ${mongoUri}`);
});

mongoose.connection.on('disconnected', () => {
  logger.warn('Lost MongoDB connection.');
});

mongoose.connection.on('connected', () => {
  logger.info('Connected to MongoDb.');
});

if (config.mongooseDebug) {
  // tslint:disable-next-line:no-backbone-get-set-outside-model
  mongoose.set('debug', (collectionName: string, method: string, query: {}, doc: {}) => {
    logger.debug(`${collectionName}.${method}`, util.inspect(query, false, 20), doc);
  });
}
