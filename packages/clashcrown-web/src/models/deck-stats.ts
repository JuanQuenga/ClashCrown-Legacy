import { Document, model, Model, Schema } from 'mongoose';

export interface IDeckStats {
  deck: string;
  battleType: string;
  singlePlayerDeck?: boolean;
  gameModeId: number;
  arenaId?: number;
  challengeId?: number;
  wins: number;
  threeCrownWins: number;
  draws: number;
  losses: number;
  totalGames: number;
  date: Date;
}

export interface IDeckStatsModel extends IDeckStats, Document { }

/**
 * Weekly Deck Stats Schema
 */
const deckStatsSchema: Schema = new Schema({
  hash: { type: String, required: true, index: true },
  deck: { type: String, required: true, index: true },
  battleType: { type: String, required: true, index: true },
  singlePlayerDeck: { type: Boolean, required: true, index: true, default: true },
  arenaId: { type: Number, index: true },
  gameModeId: { type: Number, index: true, required: true },
  challengeId: { type: Number, index: true },
  wins: { type: Number, default: 0 },
  threeCrownWins: { type: Number, default: 0 },
  draws: { type: Number, default: 0 },
  losses: { type: Number, default: 0 },
  totalGames: { type: Number, default: 0, index: true },
  date: { type: Date, index: true, required: true, expires: 2629747 }
});

// tslint:disable-next-line:variable-name
export const DeckStats: Model<IDeckStatsModel> = model<IDeckStatsModel>('DeckStats', deckStatsSchema);
