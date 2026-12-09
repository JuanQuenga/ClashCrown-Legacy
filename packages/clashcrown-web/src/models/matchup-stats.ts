import { Document, Model, model, Schema } from 'mongoose';
import { BattleType } from 'wrap-royale';

export interface IMatchupStats {
  matchupHash: string;
  deckTeam: string;
  deckOpponent: string;
  gameType: BattleType;
  teamWins: number;
  teamLosses: number;
  draws: number;
  totalGames: number;
  battleDate: Date;
}

export interface IMatchupStatsModel extends IMatchupStats, Document { }

/**
 * Weekly Deck Stats Schema
 */
const matchupStatsSchema: Schema = new Schema({
  matchupHash: { type: String, required: true, index: true },
  deckTeam: { type: String, required: true },
  deckOpponent: { type: String, required: true },
  gameType: { type: String, required: true, index: true },
  teamWins: { type: Number, default: 0 },
  teamLosses: { type: Number, default: 0 },
  draws: { type: Number, default: 0 },
  totalGames: { type: Number, default: 0, index: true },
  battleDate: { type: Date, required: true, index: true }
});

// tslint:disable-next-line:variable-name
export const MatchupStats: Model<IMatchupStatsModel> = model<IMatchupStatsModel>('MatchupStats', matchupStatsSchema);
