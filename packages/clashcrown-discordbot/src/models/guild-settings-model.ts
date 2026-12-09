/**
 * Guild settings model for SettingsProvider
 */
import { Document, Model, model, Schema } from 'mongoose';

export interface ISettings {
  guild: string;
  settings: string;
}

export interface ISettingsModel extends ISettings, Document { }

export const settingsSchema: Schema = new Schema({
  guild: String,
  settings: String
});

export const guildSettings: Model<ISettingsModel> = model<ISettingsModel>('guildsettings', settingsSchema);
