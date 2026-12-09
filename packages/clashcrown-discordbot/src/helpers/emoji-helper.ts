import { Client, Emoji } from 'discord.js';
import { ILocationDetails, Location } from 'wrap-royale';
import { redis } from '../config/redis';
import { logger } from '../config/winston';

/**
 * Helper class for Emojis in Discord
 */
export module EmojiHelper {
  const emojiMap: Map<string, Emoji> = new Map();

  export async function init(client: Client): Promise<void> {
    const emojis: Emoji[] = await redis.getEmojis();
    for (const emoji of emojis) {
      const emojiObject: Emoji = new Emoji(client, emoji, emoji.guild);
      emojiMap.set(emoji.name, emojiObject);
    }
  }

  export function getEmojiString(emojiName: string): string {
    try {
      return emojiMap.get(emojiName).toString();
    } catch (err) {
      logger.error(`Failed to lookup emoji ${emojiName}: ${err.stack}`);

      return '[N/A]';
    }
  }

  /**
   * Returns the emoji string for the given badge id.
   * @param badgeId Sueprcell's badge id (e. g. 16000000)
   */
  export function getBadgeEmoji(badgeId: number): string {
    return getEmojiString(badgeId.toString());
  }

  export function getCardEmojiByName(cardName: string): string {
    const normalizedCardName: string = cardName.toLowerCase()
      .replace(/\./g, '') // Remove all dots
      .replace(/-/g, '') // Remove all dashes
      .replace(/\s/g, ''); // Remove all whitespaces

    return getEmojiString(normalizedCardName);
  }

  export function getChestEmojiByName(chestName: string): string {
    const chestEmojiName: string = chestName.toLowerCase()
      .replace(/\s/g, '') // Remove all whitespaces
      .replace('goldenchest', 'goldchest');

    return getEmojiString(chestEmojiName);
  }

  export function getCountryEmoji(location: Location): string {
    const locationDetails: ILocationDetails = location.getLocationDetails();

    // Special handling for continents
    let emojiString: string;
    if (locationDetails.countryCode != null) {
      emojiString = `:flag_${locationDetails.countryCode.toLowerCase()}:`;
    } else if (locationDetails.regionCode) {
      emojiString = `:flag_${locationDetails.regionCode.toLowerCase()}:`;
    } else if (locationDetails.name === 'International') {
      emojiString = ':earth_americas:';
    } else {
      // For instance continents like North America or Africa which don't have a continent flag
      emojiString = ':earth_americas:';
    }

    return emojiString;
  }
}
