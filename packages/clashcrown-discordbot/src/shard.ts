/**
 * Discord bot for ClashRoyale - Shard File
 */
import * as Bluebird from 'bluebird';
import { CommandMessage, CommandoClient } from 'discord.js-commando';
import mongoose = require('mongoose'); // tslint:disable-line:no-require-imports
import * as path from 'path';
import { DiscordGuildSettings } from './common/types';
import { config } from './config/config';
import { logger } from './config/winston';
import { EmojiHelper } from './helpers/emoji-helper';
import { MongoProvider } from './providers/mongodb';

/**
 * Initialization
 * 1. Connect to MongoDB
 * 2. Send discord client login
 */
mongoose.Promise = Bluebird;
const connectOptions: mongoose.ConnectionOptions = {
  useMongoClient: true,
  poolSize: 10,
  autoReconnect: true,
  reconnectTries: Number.MAX_VALUE,
  reconnectInterval: 1000
};

mongoose.connection.on('error', () => {
  logger.error(`Unable to connect to database: ${config.mongo.uri}`);
});

mongoose.connection.on('disconnected', () => {
  logger.warn('Lost MongoDB connection.');
});

mongoose.connection.on('connected', () => {
  logger.info('Connected to MongoDb.');
});

/**
 * Creates a Promise which connects to mongodb and then initializes the MongoProvider
 * @param mongoUri Connection URI for MongoDB
 * @param opts Mongoose connection options
 */
async function createProvider(mongoUri: string, opts: mongoose.ConnectionOptions): Promise<void> {
  await mongoose.connect(mongoUri, opts);
  const provider: MongoProvider = new MongoProvider(mongoose.connection);
  client.setProvider(provider);

  return null;
}

/**
 * Set up the client.
 */
const client: CommandoClient = new CommandoClient({
  owner: [
    '228781414986809344' // Harmiox
  ],
  commandPrefix: '!',
  invite: 'https://discord.gg/E8GBRf5',
  unknownCommandResponse: false,
  disableEveryone: true // Better to be safe!
});

const shardId: number = client.shard !== null ? client.shard.id : 0;
client.on('ready', onReady);
logger.info(`[Shard: ${shardId}] Setting up...`);

// Setup Plugins
client.registry
  .registerGroups([
    ['util', 'Util commands'],
    ['clashroyale', 'Clash Royale commands'],
    ['owner', 'Bot administration commands for the bot owner(s)'],
    ['administration', 'Bot administration commands within a guild']
  ])
  .registerDefaultGroups()
  .registerDefaultTypes()
  .registerDefaultCommands({ help: false })
  .registerCommandsIn(path.join(__dirname, 'commands'));

// Setup MongoDB provider for storing guild settings
const p1: Promise<void> = createProvider(config.mongo.uri, connectOptions);

const p2: Promise<void> = EmojiHelper.init(client);

// Login when ready
Promise.all([p1, p2]).then(() => {
  // Restrict bot to specific channels if channels have been set
  client.dispatcher.addInhibitor((message: CommandMessage): boolean | string | [string, Promise<string> | null] => {
    if (message.command) { if (message.command.name === 'channel') { return false; } }
    const allowedChannels: string[] = message.client.provider.get(message.guild, DiscordGuildSettings.AllowedChannels, []);
    if (allowedChannels.length === 0) { return false; }
    if (allowedChannels.indexOf(message.channel.id) > -1 ) { return false; }

    return 'Not allowed';
  });

  logger.info(`[Shard: ${shardId}] Initialization done. Logging in.`);
  client.login(config.discord.token);
});

async function onReady(): Promise<void> {
  logger.info(`[Shard: ${shardId}] Bot is ready.`);
  client.user.setPresence({ activity: { name: 'Message me for help!', type: 'PLAYING' } });
  client.user.setUsername(config.discord.username);
}
