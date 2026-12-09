/**
 * Public interface for Command model.
 */
export interface ICommandConfig {
  enabled: boolean;
  guildOnly: boolean;
  aliases: string[];
  permLevel: string;
}
