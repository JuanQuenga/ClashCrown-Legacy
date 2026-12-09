/**
 * MongoDB provider for discord.-js-commando
 */

// tslint:disable:no-any
import { Command, CommandGroup, CommandoClient, GuildExtension, SettingProvider } from 'discord.js-commando';
import { Connection, Model, ModelFindOneAndUpdateOptions } from 'mongoose';
import { guildSettings, ISettingsModel } from '../models/guild-settings-model';

export class MongoProvider extends SettingProvider {
  private settings: Map<string, {}>;
  private listeners: Map<string, ListenerFn>;
  private client: CommandoClient;
  private model: Model<ISettingsModel>;

  // tslint:disable-next-line:variable-name
  constructor(_db: Connection) {
    super();

    this.settings = new Map<string, any>();
    this.listeners = new Map<string, ListenerFn>();
    this.model = guildSettings;
  }

  public async init(client: CommandoClient): Promise<void> {
    this.client = client;

    const rows: ISettingsModel[] = await this.model.find();
    for (const row of rows) {
      let settings: {};
      try {
        settings = JSON.parse(row.settings);
      } catch (err) {
        client.emit('warn', `MongoProvider couldn't parse the settings stored for guild ${row.guild}.`);
        continue;
      }

      const guild: string = row.guild !== '0' ? row.guild : 'global';

      this.settings.set(guild, settings);
      if (guild !== 'global' && !client.guilds.has(row.guild)) { continue; }
      this.setupGuild(guild, settings);
    }

    this.setupListener('commandPrefixChange', this.setPrefix);
    this.setupListener('commandStatusChange', this.changeCommandStatus);
    this.setupListener('groupStatusChange', this.changeGroupStatus);
    this.setupListener('guildCreate', this.createGuild);
    this.setupListener('commandRegister', this.createGuild);
    this.setupListener('groupRegister', this.createGroup);

    for (const [event, listener] of this.listeners) { client.on(event, listener); }
  }

  public setupListener = (eventName: string, handlerFn: ListenerFn): Map<string, Function> => {
    return this.listeners.set(eventName, handlerFn);
  }

  public setPrefix = async (guild: string, prefix: string): Promise<void> => {
    await this.set(guild, 'prefix', prefix);
  }

  public changeCommandStatus = async (guild: string, command: Command, enabled: boolean): Promise<void> => {
    await this.set(guild, `cmd-${command.name}`, enabled);
  }

  public changeGroupStatus = async (guild: string, group: CommandGroup, enabled: boolean): Promise<void> => {
    await this.set(guild, `grp-${group.id}`, enabled);
  }

  public createGuild = async (guild: GuildExtension): Promise<void> => {
    const settings: {} = this.settings.get(guild.id);
    if (!settings) { return; }
    this.setupGuild(guild.id, settings);
  }

  public registerCommand = async (guild: string, group: CommandGroup, enabled: boolean): Promise<void> => {
    await this.set(guild, `grp-${group.id}`, enabled);
  }

  public createGroup = async (group: CommandGroup): Promise<void> => {
    for (const [guild, settings] of this.settings) {
      if (guild !== 'global' && !this.client.guilds.has(guild)) { continue; }
      this.setupGuildGroup(<GuildExtension>this.client.guilds.get(guild), group, settings);
    }
  }

  /**
   * Destroys the provider, removing any event listeners.
   */
  public async destroy(): Promise<void> {
    for (const [event, listener] of this.listeners) { this.client.removeListener(event, listener); }
    this.listeners.clear();
  }

  /**
   * Obtains a setting for a guild
   * @param guild Guild the setting is associated with (or 'global')
   * @param key The name of the setting
   * @param defVal Value to default to if the setting isn't set on the guild
   */
  // tslint:disable-next-line:no-reserved-keywords
  public get(guild: string | GuildExtension, key: string, defVal?: any): any {
    const settings: {} = this.settings.get(<string>SettingProvider.getGuildID(guild));

    return settings && settings[key] !== undefined ? settings[key] : defVal;
  }

  // tslint:disable-next-line:no-reserved-keywords
  public async set(guild: string | GuildExtension, key: string, val: {}): Promise<void> {
    guild = <string>SettingProvider.getGuildID(guild);
    let settings: {} = this.settings.get(guild);
    if (!settings) {
      settings = {};
      this.settings.set(guild, settings);
    }

    settings[key] = val;
    await this.updateGuild(guild, settings);
    if (guild === 'global') { this.updateOtherShards(key, val); }
  }

  public async remove(guild: string | GuildExtension, key: string): Promise<string> {
    guild = <string>SettingProvider.getGuildID(guild);
    const settings: {} = this.settings.get(guild);
    if (!settings || settings[key] === undefined) { return undefined; }

    const val: any = settings[key];
    settings[key] = undefined;
    await this.updateGuild(guild, settings);
    if (guild === 'global') { this.updateOtherShards(key, undefined); }

    return val;
  }

  /**
   * Removes all settings in a guild
   * @param guild Guild to clear the settings of
   */
  public async clear(guild: string | GuildExtension): Promise<void> {
    guild = <string>SettingProvider.getGuildID(guild);
    if (!this.settings.has(guild)) { return; }
    this.settings.delete(guild);
    await this.model.findOneAndRemove({ guild: guild !== 'global' ? guild : '0' });
  }

  /**
   *
   * @param guild Guild ID to load the settings of (or 'global')
   * @param settings Settings to load
   */
  public setupGuild(guild: string, settings: { [key: string]: any }): void {
    if (typeof guild !== 'string') { throw new TypeError('The guild must be a guild ID or "global".'); }
    const guildObj: GuildExtension = <GuildExtension>this.client.guilds.get(guild) || null;

    if (settings.prefix !== undefined) {
      if (guildObj) { guildObj._commandPrefix = settings.prefix; } else { this.client._commandPrefix = settings.prefix; }
    }

    for (const command of this.client.registry.commands.values()) { this.setupGuildCommand(guildObj, command, settings); }
    for (const group of this.client.registry.groups.values()) { this.setupGuildGroup(guildObj, group, settings); }
  }

  public setupGuildCommand(guild: GuildExtension | undefined, command: Command, settings: {}): void {
    if (settings[`cmd-${command.name}`] === undefined) { return; }
    if (guild) {
      if (!guild._commandsEnabled) { guild._commandsEnabled = {}; }
      guild._commandsEnabled[command.name] = settings[`cmd-${command.name}`];
    } else {
      command._globalEnabled = settings[`cmd-${command.name}`];
    }
  }

  public setupGuildGroup(guild: GuildExtension, group: CommandGroup, settings: {}): void {
    if (settings[`grp-${group.id}`] === undefined) { return; }
    if (guild) {
      if (!guild._groupsEnabled) { guild._groupsEnabled = {}; }
      guild._groupsEnabled[group.id] = settings[`grp-${group.id}`];
    } else {
      group._globalEnabled = settings[`grp-${group.id}`];
    }
  }

  public updateOtherShards(key: string, val: {}): void {
    if (!this.client.shard) { return; }
    key = JSON.stringify(key);
    val = val !== undefined ? JSON.stringify(val) : 'undefined';
    this.client.shard.broadcastEval(`
      if(this.shard.id !== ${this.client.shard.id} && this.provider && this.provider.settings) {
        this.provider.settings.global[${key}] = ${val};
      }
    `);
  }

  private async updateGuild(guildId: string, settings: {}): Promise<void> {
    const filter: {} = { guild: guildId !== 'global' ? guildId : '0' };
    const updateDoc: {} = { settings: JSON.stringify(settings) };
    const options: ModelFindOneAndUpdateOptions = { upsert: true };
    await this.model.findOneAndUpdate(filter, updateDoc, options);
  }
}

type ListenerFn = (...args: any[]) => void;
// tslint:enable:no-any
