/**
 * Request Manager Microservice (via AMQP / RabbitMQ)
 * 1. Receives jobs
 * 2. Sends them to the request worker
 * 3. Upserts the returned data from the request worker into the database
 * 4. Returns the job
 */
import { MongooseThenable } from 'mongoose';
import { cassandra } from '../../config/cassandra';
import { config } from '../../config/config';
import { mongooseConnect } from '../../config/mongodb';
import { logger } from '../../config/winston';
import { CRBattleLogModel } from '../../models/cr-battle-log';
import { RequestManager } from './request-manager';

/**
 * Cassandra setup
 */
cassandra.connect((err: Error) => {
  if (err) {
    logger.error(`Cassandra Error: ${err}`);

    return;
  }
  logger.info('Connected to Cassandra');
});

const p2: MongooseThenable = mongooseConnect;

const manager: RequestManager = new RequestManager(config.rabbit.username, config.rabbit.password, config.rabbit.host, config.redisUrl,
                                                   config.requestManager.concurrency);
const p3: Promise<void> = manager.connect();

Promise.all([p2, p3])
  .then(() => CRBattleLogModel.initTables())
  .then(() => {
    logger.info('Request manager is ready');
  })
  .catch((err: Error) => {
    logger.error(`Request manager initialization failed: ${err}`);
  });
setInterval(() => null, 99999);
