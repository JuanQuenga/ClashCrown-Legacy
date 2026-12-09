import { Document, model, Model, Schema } from 'mongoose';
import { CardHelper, ICardDetails } from 'wrap-royale';

export interface IDeckOfTheDay {
  day: Date;
  dayFormatted: string;
  totalCrowns: number;
  gamesTracked: number;
  wins: number;
  losses: number;
  deck: string;
}

export interface IDeckOfTheDayModel extends IDeckOfTheDay, Document { }

/**
 * Deck of the day Schema
 */
const deckOfTheDaySchema: Schema = new Schema({
  day: { type: Date, required: true, index: true },
  dayFormatted: { type: String, required: true },
  totalCrowns: { type: Number, required: true },
  gamesTracked: { type: Number, required: true },
  wins: { type: Number, required: true },
  losses: { type: Number, required: true },
  deck: { type: String, required: true }
});

// tslint:disable-next-line:variable-name
export const DeckOfTheDay: Model<IDeckOfTheDayModel> = model<IDeckOfTheDayModel>('DeckOfTheDay', deckOfTheDaySchema);

/**
 * Parses the concatenated card id array and replaces it with an array with CardDetails
 * @param decks Deck of the day array returned from the database
 */
export function deserializeDecksOfTheDay(decks: IDeckOfTheDayModel[]): IDeckOfTheDayDeserialized[] {
  const preparedDecks: IDeckOfTheDayDeserialized[] = [];
  decks.forEach((deck: IDeckOfTheDayModel) => {
    const cardIds: number[] = deck.deck.split(',').map(Number);
    const deckDetails: ICardDetails[] = CardHelper.getCardsByIds(cardIds);
    const cardElixirCosts: number[] = deckDetails.map((x: ICardDetails) => x.elixir);
    const totalElixirCosts: number = cardElixirCosts.reduce((a: number, b: number) => a + b, 0);
    const averageElixir: string = (totalElixirCosts / deckDetails.length).toFixed(1);

    preparedDecks.push({
      day: deck.day,
      dayFormatted: deck.dayFormatted,
      totalCrowns: deck.totalCrowns,
      averageCrowns: (deck.totalCrowns / deck.gamesTracked).toFixed(2),
      gamesTracked: deck.gamesTracked,
      wins: deck.wins,
      losses: deck.losses,
      winRatio: ((deck.wins / (deck.wins + deck.losses)) * 100).toFixed(2),
      deck: deckDetails,
      averageElixir,
      deckLink: `https://link.clashroyale.com/deck/en?deck=${cardIds.join(';')}`
    });
  });

  return preparedDecks;
}

export interface IDeckOfTheDayDeserialized {
  day: Date;
  dayFormatted: string;
  totalCrowns: number;
  averageCrowns: string;
  gamesTracked: number;
  wins: number;
  losses: number;
  winRatio: string;
  deck: ICardDetails[];
  averageElixir: string;
  deckLink: string;
}
