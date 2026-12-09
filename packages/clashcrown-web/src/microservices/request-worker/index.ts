/**
 * Request worker microservice
 */
import { config } from '../../config/config';
import { logger } from '../../config/winston';
import { RequestWorker } from './request-worker';

const worker: RequestWorker = new RequestWorker(config.rabbit.username, config.rabbit.password, config.rabbit.host,
                                                config.api.baseUrl, config.api.jwt);

worker.connect().then(() => {
  logger.info('Created Request Worker');
});
setInterval(() => null, 99999);
