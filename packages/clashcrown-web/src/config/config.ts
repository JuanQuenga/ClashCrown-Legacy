/**
 * Validates and Loads env variables into config variable
 */

import * as appRoot from 'app-root-path';
import * as dotenv from 'dotenv';
import * as Joi from 'joi';

dotenv.config();
dotenv.config({ path: '../.env' });
dotenv.config({ path: '../../../.env' });

const envVarsSchema: Joi.ObjectSchema = Joi.object({
  // General
  NODE_ENV: Joi.string()
    .allow(['development', 'development-verbose', 'production', 'test', 'provision'])
    .default('development'),
  PORT: Joi.number()
    .default(4040),

  // Cassandra
  CASSANDRA_IP: Joi.string().required()
  .description('Cassandra IP required for historical database'),
  CASSANDRA_PORT: Joi.number().required()
  .description('Cassandra PORT required for historical database'),
  CASSANDRA_KEYSPACE: Joi.string().required()
  .description('Cassandra keyspace required for historical database'),

  // Redis
  REDIS_URL: Joi.string().required()
    .description('Redis URL required for caching'),

  // RabbitMQ
  RABBIT_HOST: Joi.string().required()
    .description('RabbitMQ host required'),
  RABBIT_USERNAME: Joi.string().required()
    .description('RabbitMQ username required'),
  RABBIT_PASSWORD: Joi.string().required()
    .description('RabbitMQ password required'),

  // Request Manager
  REQUEST_MANAGER_CONCURRENCY: Joi.number().required()
  .description('Concurrency for request manager must be supplied'),

  // Logger (Winston)
  LOGGER_LEVEL_FILE: Joi.string()
    .allow(['trace', 'debug', 'info', 'warn', 'error', 'fatal'])
    .default('debug'),
  LOGGER_LEVEL_CONSOLE: Joi.string()
    .allow(['trace', 'debug', 'info', 'warn', 'error', 'fatal'])
    .default('info'),

  // MongoDB
  MONGOOSE_DEBUG: Joi.boolean()
    .when('NODE_ENV', {
      is: Joi.string().equal('development-verbose'),
      then: Joi.boolean().default(true),
      otherwise: Joi.boolean().default(false)
    }),
  MONGO_HOST: Joi.string().required()
    .description('Mongo DB host url'),
  MONGO_PORT: Joi.number()
    .default(27017),

  // API
  CR_API_TOKEN: Joi.string().required()
  .description('API token required to send requests'),
  CR_API_BASEURL: Joi.string().required()
    .description('API Baseurl required to send requests'),
  API_REQS_PER_SECOND: Joi.number().required()
    .description('You must set how many reqs per second you are allowed to run'),

  // Clashcrown API
  CC_API_NAME: Joi.string().required()
    .description('CC Api name required'),
  CC_API_VERSION: Joi.string().required(),
  CC_API_AUTH_ENABLED: Joi.boolean().required(),
  CC_API_JWT_SECRET: Joi.string().required(),
  CC_API_PORT: Joi.number().integer().required()
  }).unknown()
    .required();

const { error, value: envVars } = Joi.validate(process.env, envVarsSchema);
if (error) {
  throw new Error(`Config validation error: ${error.message}`);
}

export const config: IConfig = {
  env: envVars.NODE_ENV,
  appRoot: appRoot.toString(),
  port: envVars.PORT,
  api: {
    jwt: envVars.CR_API_TOKEN,
    baseUrl: envVars.CR_API_BASEURL,
    reqsPerSecond: Number(envVars.API_REQS_PER_SECOND)
  },
  apiServer: {
    name: envVars.CC_API_NAME,
    version: envVars.CC_API_VERSION,
    authEnabled: Boolean(envVars.CC_AUTH_ENABLED),
    jwtSecret: envVars.CC_JWT_SECRET,
    port: Number(envVars.CC_API_PORT)
  },
  rabbit: {
    host: envVars.RABBIT_HOST,
    username: envVars.RABBIT_USERNAME,
    password: envVars.RABBIT_PASSWORD
  },
  requestManager: {
    concurrency: Number(envVars.REQUEST_MANAGER_CONCURRENCY)
  },
  redisUrl: envVars.REDIS_URL,
  mongo: {
    host: envVars.MONGO_HOST,
    port: envVars.MONGO_PORT
  },
  mongooseDebug: envVars.MONGOOSE_DEBUG,
  cassandra: {
    host: envVars.CASSANDRA_IP,
    port: envVars.CASSANDRA_PORT,
    keyspace: envVars.CASSANDRA_KEYSPACE
  },
  logger: {
    fileLoglevel: envVars.LOGGER_LEVEL_FILE,
    consoleLoglevel: envVars.LOGGER_LEVEL_CONSOLE
  }
};

export interface IConfig {
    env: string;
    appRoot: string;
    port: string;
    api: {
        jwt: string;
        baseUrl: string;
        reqsPerSecond: number;
    };
    apiServer: {
      name: string;
      port: number;
      version: string;
      authEnabled: boolean;
      jwtSecret: string;
    };
    rabbit: {
        host: string;
        username: string;
        password: string;
    };
    requestManager: {
        concurrency: number;
    };
    redisUrl: string;
    mongo: {
        host: string;
        port: string;
    };
    mongooseDebug: string;
    cassandra: {
        host: string;
        port: string;
        keyspace: string;
    };
    logger: {
        fileLoglevel: string;
        consoleLoglevel: string;
    };
}
