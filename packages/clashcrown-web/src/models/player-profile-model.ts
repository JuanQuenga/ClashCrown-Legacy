import { Document, Model, model, Schema } from 'mongoose';
import { IPlayerProfile, IUpcomingChest } from 'wrap-royale';
import { IHistoricalTrophies } from '../common/types';
import { ArenaSchema, CardSchema, ClanSchema, HiLoSchema,
  UpcomingChestSchema } from './shared-schemas';

export interface IPlayerProfileModel extends IPlayerProfile, Document {
  upcomingChests: IUpcomingChest[];
  battleLogMonitorFrequency: number;
  battleLogUpdatedAt: Date;
  profileRefreshedAt: Date;
  createdAt: Date;
  updatedAt: Date;
  historical?: IPlayerProfileHistorical;
}

export interface IPlayerProfileHistorical {
  trophies: IHistoricalTrophies[];
}

/**
 * League statistics Schema
 */
const leagueStatisticsSchema: Schema = new Schema(
  {
    currentSeason: {
      trophies: { type: Number },
      bestTrophies: { type: Number }
    },
    previousSeason: {
      id: { type: String },
      rank: { type: Number },
      trophies: { type: Number },
      bestTrophies: { type: Number }
    },
    bestSeason: {
      id: { type: String },
      rank: { type: Number },
      trophies: { type: Number }
    }
  },
  { _id: false }
);

/**
 * League statistics Schema
 */
const currentFavouriteCardSchema: Schema = new Schema(
  {
    id: { type: Number }
  },
  { _id: false }
);

/**
 * Historical data
 */
const historicalPlayerSchema: Schema = new Schema(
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
const playerProfileSchema: Schema = new Schema(
  {
    tag: { type: String, required: true, index: true },
    accountId: { type: HiLoSchema, required: true },
    name: { type: String },
    nameNormalized: { type: String, index: true },
    expLevel: { type: Number, required: true, index: true },
    trophies: { type: Number, required: true, index: true },
    bestTrophies: { type: Number, required: true, index: true },
    wins: { type: Number, required: true },
    losses: { type: Number, required: true },
    battleCount: { type: Number, required: true },
    threeCrownWins: { type: Number, required: true },
    challengeCardsWon: { type: Number, required: true, index: true },
    challengeMaxWins: { type: Number, required: true, index: true },
    tournamentCardsWon: { type: Number, required: true },
    tournamentBattleCount: { type: Number, required: true },
    donations: { type: Number, required: true },
    donationsReceived: { type: Number, required: true },
    totalDonations: { type: Number, required: true, index: true },
    role: { type: String },
    clan: { type: ClanSchema },
    arena: { type: ArenaSchema },
    leagueStatistics: { type: leagueStatisticsSchema },
    cards: { type: [CardSchema], required: true },
    currentDeck: { type: [CardSchema] },
    currentFavouriteCard: { type: currentFavouriteCardSchema },
    upcomingChests: { type: [UpcomingChestSchema] },
    battleLogMonitorFrequency: {
      type: Number,
      default: 12,
      enum: [-1, 12, 24, 48, 72, 504, 336, 2160, 8760],
      index: true,
      required: true
    },
    battleLogUpdatedAt: { type: Date, index: true },
    profileRefreshedAt: { type: Date, index: true, required: true },
    historical: { type: historicalPlayerSchema }
  },
  { timestamps: true }
);

playerProfileSchema.index({ battleLogMonitorFrequency: 1, profileRefreshedAt: 1, trophies: -1 });
playerProfileSchema.index({ battleLogMonitorFrequency: 1, trophies: -1, profileRefreshedAt: 1 });
playerProfileSchema.index({ expLevel: 1, trophies: -1 });

// tslint:disable-next-line:variable-name
export const PlayerProfile: Model<IPlayerProfileModel> = model<IPlayerProfileModel>('PlayerProfile', playerProfileSchema);
