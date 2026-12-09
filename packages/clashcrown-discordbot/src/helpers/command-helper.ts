import { Message } from 'discord.js';
import { CommandMessage } from 'discord.js-commando';

/**
 * Helper class for Discord commands
 */
export module CommandHelper {
  // tslint:disable-next-line:variable-name
  export function sendWrongHashtagResponse(receivedMessage: CommandMessage, _wrongHashtag: string): Promise<Message | Message[]> {
    return receivedMessage.reply('Invalid hashtag provided.');
  }

  export function sendApiErrorResponse(message: CommandMessage, statusCode: number): Promise<Message | Message[]> {
    switch (statusCode) {
      case 400:
        return message.reply('We sent an invalid request to the Supercell API. Try again later!');
      case 404:
        return message.reply('This profile does not exist!');
      case 429:
        return message.reply('Request was rejected because we exceeded the limit of lookups. Try again in a few seconds!');
      case 500:
        return message.reply('An unknown server error occured on Supercell\'s API server! A Supercell developer has been informed.');
      case 503:
        return message.reply('Supercell\'s api is under maintenace. Please try again later.');
      default:
        return message.reply(`Unknown http response code ${statusCode}`);
    }
  }
}
