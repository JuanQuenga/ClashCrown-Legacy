import * as v8 from 'v8';
import { RequestScheduler } from './api/request-scheduler';
import { cassandra } from './config/cassandra';
import { config } from './config/config';
import { mongooseConnect } from './config/mongodb';
import { logger } from './config/winston';
import { CRBattleLogModel } from './models/cr-battle-log';

/**
 * Print process meta information
 */
const heapSizeBytes: number = v8.getHeapStatistics().total_available_size;
const totalHeapSizeInGB: string = (heapSizeBytes / 1024 / 1024 / 1024).toFixed(2);
logger.info(`Instance started with ${totalHeapSizeInGB} GB total heap size`);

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

/**
 * Before we start accepting requests, we have to wait for all our stuff to initialize
 * RequestScheduler needs to connect,
 * ...
 */
// tslint:disable-next-line:no-any
const promiseArray: Promise<any>[] = [];
// Initialize request scheduler
promiseArray.push(RequestScheduler.INITIALIZE());

// Connect to MongoDB
promiseArray.push(Promise.resolve(mongooseConnect));

// Initialize cassandra tables
promiseArray.push(CRBattleLogModel.initTables());

/**
 * When all our dependencies are ready, start Express server.
 *
 * App has to be imported here because the express routes implement the RequestScheduler.
 * RequestScheduler however need to be initilized asynchronously which would happen after
 * routes get initialized.
 */
Promise.all(promiseArray).then(() => {
  // tslint:disable-next-line:no-require-imports
  const app = require('./config/express').app;
  app.listen(config.port, () => {
    logger.info(`Server started on port ${config.port} (${config.env})`);
  });
});
