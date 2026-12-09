/**
 * Transfer data from two databases.
 */
import * as Bluebird from 'bluebird';
import { Connection, Model, ModelFindOneAndUpdateOptions } from 'mongoose';
import mongoose = require('mongoose'); // tslint:disable-line:no-require-imports
import { logger } from './config/winston';
import { INewServerModel, INewUserModel, IOldServerModel, IOldUserModel,
  newServerSchema, newUserSchema, oldServerSchema, oldUserSchema } from './transfer-schemas';

/**
 * Setup
 */
//tslint:disable:max-line-length
mongoose.Promise = Bluebird;
const commandoUri: string = 'mongodb://localhost:27017/clashcrown-disordbot';
const statsbotUri: string = 'mongodb://localhost:27017/cr-statsbot';
export const connectOptions: mongoose.ConnectionOptions = {
  useMongoClient: true,
  poolSize: 10,
  autoReconnect: true,
  reconnectTries: Number.MAX_VALUE,
  reconnectInterval: 1000
};
mongoose.connection.on('error', () => {
  logger.error('Unable to connect to database.');
});
mongoose.connection.on('disconnected', () => {
  logger.warn('Lost MongoDB connection.');
});
mongoose.connection.on('connected', () => {
  logger.info('Connected to MongoDb.');
});
export const commandoDb: Connection = mongoose.createConnection(commandoUri, connectOptions);
export const statsbotDb: Connection = mongoose.createConnection(statsbotUri, connectOptions);
export const newServerModel: Model<INewServerModel> = commandoDb.model<INewServerModel>('guildsettings', newServerSchema);
export const oldServerModel: Model<IOldServerModel> = statsbotDb.model<IOldServerModel>('discord_servers', oldServerSchema);
export const newUserModel: Model<INewUserModel> = commandoDb.model<INewUserModel>('discorduser', newUserSchema);
export const oldUserModel: Model<IOldUserModel> = statsbotDb.model<IOldUserModel>('discord_user', oldUserSchema);

/**
 * Migrate
 */
async function init(): Promise<void> {
  logger.info('Migrating guild data...');
  await transferGuildSettings();
  logger.info('Migrating user data...');
  await transferUserSettings();
  logger.info('Done.');
  process.exit();
}
async function transferGuildSettings(): Promise<void> {
  const oldDocuments: IOldServerModel[] = await oldServerModel.find();
  for (const document of oldDocuments) {
    if (document.allowedChannels.length === 0) { continue; }
    try {
      const settings: {} = {
        allowedChannels: document.allowedChannels
      };
      const filter: {} =  { guild: document.discord_server_id };
      const updateDoc: {} = { settings: JSON.stringify(settings) };
      const options: ModelFindOneAndUpdateOptions = { upsert: true };
      await newServerModel.findOneAndUpdate(filter, updateDoc, options);
    } catch (err) {
      logger.error(`Error while upserting guild settings. ${err.stack}`);
    }
  }
}
async function transferUserSettings(): Promise<void> {
  const oldDocuments: IOldUserModel[] = await oldUserModel.find();
  for (const document of oldDocuments) {
    try {
      const filter: {} =  { userId: document.discord_user_id };
      const updateDoc: {} = { userId: document.discord_user_id, crProfileTag: document.cr_profile_tag };
      const options: ModelFindOneAndUpdateOptions = { upsert: true };
      await newUserModel.findOneAndUpdate(filter, updateDoc, options);
    } catch (err) {
      logger.error(`Error while upserting guild settings. ${err.stack}`);
    }
  }
}
init();
