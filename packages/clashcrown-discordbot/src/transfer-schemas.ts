/**
 * Schemas/Models for transfer script.
 */
import { Document, Schema } from 'mongoose';

export interface INewServer {
  guild: string;
  settings: string;
}
export interface IOldUser {
  discord_user_id: string;
  cr_profile_tag: string;
  cr_clan_tag: string;
}
export interface IOldServer {
  discord_server_id: string;
  prefix: string;
  adminRole: string;
  systemNotice: string;
  newGuildMessage: string;
  allowedChannels: string[];
}
export interface INewUser {
  userId: string;
  crProfileTag: string;
}

export interface INewServerModel extends INewServer, Document { }
export interface IOldUserModel extends IOldUser, Document {}
export interface IOldServerModel extends IOldServer, Document { }
export interface INewUserModel extends INewUser, Document { }

export const newServerSchema: Schema = new Schema({
  guild: String,
  settings: String
});
export const oldUserSchema: Schema = new Schema({
  discord_user_id: {
    type: String,
    required: true
  },
  cr_profile_tag: {
    type: String,
    required: false
  },
  cr_clan_tag: {
    type: String,
    required: false
  }
});
export const oldServerSchema: Schema = new Schema({
  discord_server_id: {
    type: String
  },
  prefix: {
    type: String
  },
  adminRole: {
    type: String
  },
  systemNotice: {
    type: String
  },
  newGuildMessage: {
    type: String
  },
  allowedChannels: [{
    type: String
  }]
});
export const newUserSchema: Schema = new Schema(
  {
    userId: { type: String, required: true, unique: true, index: true },
    crProfileTag: { type: String, required: false }
  },
  { timestamps: true }
);
