import { Message } from 'discord.js';
import { ICommandConfig } from './command-config';
import { ICommandHelp } from './command-help';

/**
 * Public interface for Command model.
 */
export interface ICommand {
  config: ICommandConfig;
  help: ICommandHelp;
  run(message: Message, args: string[]): void;
}
