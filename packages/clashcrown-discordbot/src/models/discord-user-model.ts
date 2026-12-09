/**
 * Guild settings model for SettingsProvider
 */
import { Document, Model, model, Schema } from 'mongoose';

export interface IDicordUserSettings {
  userId: string;
  crProfileTag: string;
}

export interface IDiscordUserSettingsModel extends IDicordUserSettings, Document { }

export const userSettingsSchema: Schema = new Schema(
  {
    userId: { type: String, required: true, unique: true, index: true },
    crProfileTag: { type: String, required: false }
  },
  { timestamps: true }
);

export const userSettings: Model<IDiscordUserSettingsModel> = model<IDiscordUserSettingsModel>('discorduser', userSettingsSchema);
