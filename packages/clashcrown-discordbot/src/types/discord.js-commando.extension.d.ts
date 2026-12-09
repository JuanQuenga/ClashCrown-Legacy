import { GuildSettingsHelper } from 'discord.js-commando'
import { CommandMessage } from 'discord.js-commando';
import { Message, Guild } from 'discord.js';

declare module 'discord.js' {
  interface Guild {
    commandPrefix: string;
  }
}
