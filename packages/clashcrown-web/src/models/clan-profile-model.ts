import { Document, model, Model, Schema } from 'mongoose';
import { IClanProfile } from 'wrap-royale';
import { IHistoricalTrophies } from '../common/types';
import { ClanMemberSchema, HiLoSchema, LocationSchema } from './shared-schemas';

export interface IClanProfileModel extends IClanProfile, Document {
  profileRefreshedAt: Date;
  updatedAt: Date;
  createdAt: Date;
  historical?: IClanProfileHistorical;
}

export interface IClanProfileHistorical {
  trophies: IHistoricalTrophies[];
}

/**
 * Historical data
 */
const historicalClanSchema: Schema = new Schema(
  {
    trophies: [{
      _id: false,
      day: Date,
      trophies: Number
    }]
  },
  { _id: false }
);

/**
 * Player Profile Schema
 */
const clanProfileSchema: Schema = new Schema(
  {
    tag: { type: String, required: true, index: true },
    clanId: { type: HiLoSchema, required: true },
    name: { type: String, required: true },
    nameNormalized: { type: String, required: true, index: true },
    accessType: { type: String, required: true },
    description: { type: String },
    badgeId: { type: Number, required: true },
    clanScore: { type: Number, required: true },
    location: { type: LocationSchema, required: true },
    requiredTrophies: { type: Number, required: true },
    donationsPerWeek: { type: Number, required: true },
    clanChestStatus: { type: String, required: true },
    clanChestPoints: { type: Number, required: true },
    clanChestLevel: { type: Number, required: true },
    clanChestMaxLevel: { type: Number, required: true },
    membersCount: { type: Number, required: true },
    memberList: { type: [ClanMemberSchema] },
    profileRefreshedAt: { type: Date, required: true, index: true },
    historical: { type: historicalClanSchema }
  },
  { timestamps: true });

// tslint:disable-next-line:variable-name
export const ClanProfile: Model<IClanProfileModel> = model<IClanProfileModel>('ClanProfile', clanProfileSchema);
