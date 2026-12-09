/**
 * All shared schemas
 */
import { Schema } from 'mongoose';

/**
 * Clan Schema
 */
// tslint:disable-next-line:variable-name
export const ClanSchema: Schema = new Schema(
  {
    tag: { type: String, required: true },
    name: { type: String },
    badgeId: { type: Number, required: true }
  },
  { _id: false }
);

/**
 * Arena Schema
 */
// tslint:disable-next-line:variable-name
export const ArenaSchema: Schema = new Schema(
  {
    id: { type: Number, required: true }
  },
  { _id: false }
);

/**
 * Location Schema
 */
// tslint:disable-next-line:variable-name
export const LocationSchema: Schema = new Schema(
  {
    id: { type: Number, required: true }
  },
  { _id: false }
);

/**
 * Long IDs splitted into HiLo (2x Int32)
 */
// tslint:disable-next-line:variable-name
export const HiLoSchema: Schema = new Schema(
  {
    high: { type: Number, required: true },
    low: { type: Number, required: true }
  },
  { _id: false }
);

/**
 * Clan Member Schema
 */
// tslint:disable-next-line:variable-name
export const ClanMemberSchema: Schema = new Schema(
  {
    tag: { type: String, required: true },
    accountId: { type: HiLoSchema, required: true },
    name: { type: String },
    role: { type: String, required: true },
    expLevel: { type: Number, required: true },
    trophies: { type: Number, required: true },
    arena: { type: ArenaSchema, required: true },
    clanRank: { type: Number, required: true },
    previousClanRank: { type: Number, required: true },
    donations: { type: Number, required: true },
    donationsReceived: { type: Number, required: true },
    clanChestPoints: { type: Number, required: true }
  },
  { _id: false }
);

/**
 * Achievement Schema
 */
// tslint:disable-next-line:variable-name
export const AchievementSchema: Schema = new Schema(
  {
    name: { type: String, required: true },
    stars: { type: Number, required: true },
    value: { type: Number, required: true },
    target: { type: Number, required: true },
    info: { type: String, required: true }
  },
  { _id: false }
);

/**
 * Card Schema
 */
// tslint:disable-next-line:variable-name
export const CardSchema: Schema = new Schema(
  {
    id: { type: Number, required: true },
    level: { type: Number, required: true },
    count: { type: Number, required: true }
  },
  { _id: false }
);

/**
 * Upcoming Chests Schema
 */
// tslint:disable-next-line:variable-name
export const UpcomingChestSchema: Schema = new Schema(
  {
    index: { type: Number, required: true },
    name: { type: String, required: true }
  },
  { _id: false }
);
