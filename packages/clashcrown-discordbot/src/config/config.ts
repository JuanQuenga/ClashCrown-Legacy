import * as appRoot from 'app-root-path';
import * as dotenv from 'dotenv';
import * as Joi from 'joi';
import { LogLevel } from '../common/types';

dotenv.config();
dotenv.config({ path: '../.env' });

/**
 * Joi Validation Schema for passed env variables
 */
const envVarsSchema: Joi.ObjectSchema = Joi.object({
  // Node environment
  NODE_ENV: Joi.string()
    .allow(['development', 'production', 'test', 'provision'])
    .default('development'),

  // Winston config
  LOGGER_LEVEL_FILE: Joi.string()
    .allow(['trace', 'debug', 'info', 'warn', 'error', 'fatal'])
    .default('debug'),
  LOGGER_LEVEL_CONSOLE: Joi.string()
    .allow(['trace', 'debug', 'info', 'warn', 'error', 'fatal'])
    .default('info'),

  // Discord
  DISCORD_TOKEN: Joi.string().required(),
  DISCORD_USERNAME: Joi.string().required(),

  // Redis
  REDIS_URL: Joi.string().required(),

  // CR API
  CR_API_TOKEN: Joi.string().required(),
  CR_API_BASEURL: Joi.string().required(),

  // Github
  OAUTH_TOKEN: Joi.string().required(),

  // MongoDB
  MONGOOSE_DEBUG: Joi.boolean()
    .when('NODE_ENV', {
      is: Joi.string().equal('development'),
      then: Joi.boolean().default(true),
      otherwise: Joi.boolean().default(false)
    }),
  MONGO_HOST: Joi.string().required()
    .description('Mongo DB host url'),
  MONGO_PORT: Joi.number()
    .default(27017),
  MONGO_DATABASE: Joi.string().required()
    .default('clashcrown-discordbot')

  // End
  }).unknown()
    .required();

/**
 * Validate the enviroment variables by applying the Joi schema
 */
const { error, value: envVars } = Joi.validate(process.env, envVarsSchema);
if (error) {
  throw new Error(`Config validation error: ${error.message}`);
}

const mongoUri: string = `mongodb://${envVars.MONGO_HOST}:${envVars.MONGO_PORT}/${process.env.MONGO_DATABASE}`;

export const config: IAppConfig = {
  // General
  env: envVars.NODE_ENV,
  appRoot: appRoot.toString(),

  // Winston
  logger: {
    fileLoglevel: <LogLevel>envVars.LOGGER_LEVEL_FILE,
    consoleLoglevel: <LogLevel>envVars.LOGGER_LEVEL_CONSOLE
  },

  // Discord
  discord: {
    token: envVars.DISCORD_TOKEN,
    username: envVars.DISCORD_USERNAME
  },

  // Redis
  redis: {
    url: envVars.REDIS_URL
  },

  // API
  api: {
    token: envVars.CR_API_TOKEN,
    baseUrl: envVars.CR_API_BASEURL
  },

  // Github
  github: {
    token: envVars.OAUTH_TOKEN
  },

  // MongoDB
  mongooseDebug: envVars.MONGOOSE_DEBUG,
  mongo: {
    host: envVars.MONGO_HOST,
    port: envVars.MONGO_PORT,
    database: process.env.MONGO_DATABASE,
    uri: mongoUri
  }
};

interface IAppConfig {
  env: string;
  appRoot: string;
  logger: {
    fileLoglevel: LogLevel;
    consoleLoglevel: LogLevel;
  };
  discord: {
    token: string;
    username: string;
  };
  redis: {
    url: string;
  };
  api: {
    token: string;
    baseUrl: string;
  };
  github: {
    token: string;
  };
  mongooseDebug: string;
  mongo: {
    host: string;
    port: string;
    database: string;
    uri: string;
  };
}
