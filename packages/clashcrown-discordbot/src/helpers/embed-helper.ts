/**
 * Helper functions to save us writing/updating code everywhere for embeds.
 */
import { MessageEmbed } from 'discord.js';
import { PlayerProfile } from 'wrap-royale';

export module EmbedHelper {
  /**
   * Sets the MessageEmbed footer.
   * @param { MessageEmbed } embed The MessageEmbed to add fields to.
   * @param { string } info Small info text for the footer.
   * @return { void }
   */
  export function setCommonFooter(embed: MessageEmbed, info: string): void {
    embed.setFooter(
      `Powered by clashcrown.com - ${info}`,
      'https://www.clashcrown.com/img/clashcrown-circle.png'
    );
  }

  /**
   * Sets the MessageEmbed author.
   * @param { MessageEmbed } embed The MessageEmbed to add fields to.
   * @param { profile } PlayerProfile The player profile instance.
   * @return { void }
   */
  export function setCommonAuthor(embed: MessageEmbed, profile: PlayerProfile): void {
    embed.setAuthor(
      `${profile.name} #${profile.tag}`, // Player Username & #Tag
      profile.arena.getArenaDetails().iconUrls.small, // Arena Icon
      `https://www.clashcrown.com/players/${profile.tag}`); // ClashCrown URL
  }

  /**
   * Sets the MessageEmbed color.
   * @param { MessageEmbed } embed The MessageEmbed to add fields to.
   * @return { void }
   */
  export function setCommonColor(embed: MessageEmbed): void {
    embed.setColor(0xE19EFF);
  }

  /**
   * Adds announcement to the MessageEmbed. (if there is one)
   * @param { MessageEmbed } embed The MessageEmbed to add fields to.
   * @param { string } announcement Announcement message to be displayed.
   * @return { void }
   */
  export function setCommonAnnouncement(embed: MessageEmbed, announcement: string): void {
    if (announcement != null && announcement.length > 0) {
      embed.addField('Announcement', announcement);
    }
  }
}
