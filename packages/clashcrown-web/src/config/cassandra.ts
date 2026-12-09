/**
 * Cassandra driver initialization
 */
import { Client, types } from 'cassandra-driver';
import { config } from './config';

const distance: typeof types.distance = types.distance;

export const cassandra: Client = new Client({
  contactPoints: [config.cassandra.host],
  pooling: {
    coreConnectionsPerHost: {
      [distance.local]: 2,
      [distance.remote]: 1
    },
    warmup: true,
    heartBeatInterval: 30000
  }
});
