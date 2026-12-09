import { IDeckStats } from 'models/deck-stats';
import * as moment from 'moment';
import { BattleParticipant,
  Card,
  CardHelper,
  HashtagHelper,
  IBattleParticipant,
  ICard,
  ICardDetails,
  IChestDetails,
  IClanLeaderboard,
  ILocalClanRanking,
  ILocationDetails,
  IPlayerBattleLog,
  IPlayerProfileCard,
  LocationHelper,
  PlayerBattleLog,
  UpcomingChest
} from 'wrap-royale';
import { IHistoricalTrophies } from '../common/types';

/**
 * Preprocess data before passing it to the pug renderer
 */
export module PreProcessHelper {
  /**
   * Enrich battlelogs with card details and other properties
   * @param battleLogs A players battlelog
   */
  export function preProcessBattleLog(battleLog: PlayerBattleLog): IPlayerBattleLogEnriched {
    // Enrich battle participants
    const enrichedTeamParticipants: IBattleParticipantEnriched[] = [];
    for (const participant of battleLog.team) {
      enrichedTeamParticipants.push(enrichBattleParticipant(participant));
    }

    const enrichedOpponentParticipants: IBattleParticipantEnriched[] = [];
    for (const participant of battleLog.opponent) {
      enrichedOpponentParticipants.push(enrichBattleParticipant(participant));
    }

    // Add date properties
    const battleTime: moment.Moment = moment(battleLog.battleTime);
    const battleTimeAgo: string = battleTime.fromNow();
    const battleTimeFormatted: string = battleTime.format('MMM D, YYYY');

    return {
      ...battleLog.toJson(),
      battleTimeAgo,
      battleTimeFormatted,
      teamEnriched: enrichedTeamParticipants,
      opponentEnriched: enrichedOpponentParticipants
    };
  }

  /**
   * Enrich battlelogs with card details and other properties needed for rendering
   * @param battleLogs Player battle logs
   */
  export function preProcessBattleLogs(battleLogs: PlayerBattleLog[]): IPlayerBattleLogEnriched[] {
    return battleLogs.map(preProcessBattleLog);
  }

  /**
   * Enriches the cards objects of a participant with all card details
   * @param participant A participant in a battle (either from the team or opponent side)
   */
  function enrichBattleParticipant(participant: BattleParticipant): IBattleParticipantEnriched {
    // Enrich all cards with card details
    const enrichedCards: ICardEnriched[] = [];
    for (const card of participant.cards) {
      const enrichedCard: ICardEnriched = enrichCardWithDetails(card);
      enrichedCards.push(enrichedCard);
    }

    return {
      ...participant.toJson(),
      cards: enrichedCards
    };
  }

  /**
   * Returns an object which contains the given card information along with it's card details
   * @param card The card without card details
   */
  function enrichCardWithDetails(card: Card): ICardEnriched {
    return {
      ...card,
      ...card.getCardDetails()
    };
  }

  /**
   * Returns an object which contains the given card information along with it's card details
   * @param card The card without card details
   */
  export function enrichPlayerCardWithDetails(card: IPlayerProfileCard): IPlayerProfileCardEnriched {
    return {
      ...card,
      ...CardHelper.getCardById(card.id)
    };
  }

  /**
   * Returns the upcoming chest along with chest details. It also replaces the name node with the localized name.
   * @param chest The upcoming chest without chest details
   */
  export function preProcessUpcomingChest(chest: UpcomingChest): IUpcomingChestEnriched {
    return {
      index: chest.index,
      ...chest.getChestDetails()
    };
  }

  /**
   * Returns the upcoming chests along with chest details. It also replaces the name node with the localized name.
   * @param chests The upcoming chests without chest details
   */
  export function preProcessUpcomingChests(chests: UpcomingChest[]): IUpcomingChestEnriched[] {
    if (chests == null || chests.length === 0) { return []; }

    return chests.map(preProcessUpcomingChest);
  }

  /**
   * Enriches the clan leaderboard items with location details
   * @param leaderboards Leaderboard with all clan rankings in a specific region
   */
  export function preProcessClanLeaderboards(leaderboards: IClanLeaderboard): IClanLeaderboardEnriched {
    const enrichedLeaderboards: IClanLeaderboardEnriched = { items: [] };
    enrichedLeaderboards.items = leaderboards.items.map(enrichLocalClanRanking);

    return enrichedLeaderboards;
  }

  /**
   * Enriches the Local clan ranking with Location details
   * @param clan The local clan ranking from a leaderboard
   */
  function enrichLocalClanRanking(clan: ILocalClanRanking): ILocalClanRankingEnriched {
    return {
      ...clan,
      location: LocationHelper.getLocationById(clan.location.id)
    };
  }

  /**
   * Returns the average elixir costs of a given deck.
   * @param cards The deck whose average elixir shall be calculated
   */
  function calculateAverageElixirCosts(cards: { elixir: number }[]): string {
    const totalElixir: number = cards.map((x: ICardEnriched) => x.elixir).reduce((a: number, b: number) => a + b);

    return (totalElixir / cards.length).toFixed(1);
  }

  /**
   * Creates a url to copy a deck
   * @param cards The deck whose decklink is requested
   */
  function getDecklink(cards: { id: number }[]): string {
    const deckIds: string = cards.map((x: { id: number }) => x.id.toString()).join(';');

    return `https://link.clashroyale.com/deck/en?deck=${deckIds}`;
  }

  /**
   * Prepare player's battlelogs. Statistics grouped by deck.
   * @param battleLogs The player's battlelogs
   */
  export function preProcessPlayerDecks(battleLogs: PlayerBattleLog[]): IPlayersDeckStatistics[] {
    // Group battle logs by deck and stats like winRate for each used deck
    const deckStats: IPlayersDeckStatisticsGrouped = {};
    let totalMatches: number = 0;
    for (const log of battleLogs) {
      totalMatches += 1;
      const deckCardIds: string = log.getTeamDeckString();

      // Initialize this deck stats object
      if (deckStats[deckCardIds] == null) {
        const teamDeckDetails: ICardEnriched[] = log.getTeamDeck().map(enrichCardWithDetails);
        deckStats[deckCardIds] = {
          deck: teamDeckDetails,
          averageElixir: calculateAverageElixirCosts(teamDeckDetails),
          deckLink: getDecklink(teamDeckDetails),
          lastBattleAt: moment(log.battleTime),
          lastPlayedAgo: moment(log.battleTime).fromNow(),
          wins: 0,
          losses: 0,
          draws: 0,
          threeCrownWins: 0,
          matches: 0,
          pickRate: '0',
          winRate: '0',
          threeCrownRate: '0'
        };
      }

      deckStats[deckCardIds].wins += log.teamCrowns > log.opponentCrowns ? 1 : 0;
      deckStats[deckCardIds].losses += log.teamCrowns < log.opponentCrowns ? 1 : 0;
      deckStats[deckCardIds].draws += log.teamCrowns === log.opponentCrowns ? 1 : 0;
      deckStats[deckCardIds].threeCrownWins += log.teamCrowns === 3 ? 1 : 0;
      deckStats[deckCardIds].matches += 1;

      // Check if log is the most recent one
      const battleAt: moment.Moment = moment(log.battleTime);
      if (battleAt.isAfter(deckStats[deckCardIds].lastBattleAt)) {
        deckStats[deckCardIds].lastBattleAt = battleAt;
        deckStats[deckCardIds].lastPlayedAgo = battleAt.fromNow();
      }
    }

    // Now we've collected all stats from the logs, let's calculate all percentaged rates for each object
    const numericStatsArray: IPlayersDeckStatistics[] = [];
    for (const key of Object.keys(deckStats)) {
      const deckStatsObj: IPlayersDeckStatistics = deckStats[key];
      deckStatsObj.pickRate = ((deckStatsObj.matches / totalMatches) * 100).toFixed(2);
      deckStatsObj.winRate = ((deckStatsObj.wins / (deckStatsObj.wins + deckStatsObj.losses)) * 100).toFixed(2);
      deckStatsObj.threeCrownRate = ((deckStatsObj.threeCrownWins / deckStatsObj.matches) * 100).toFixed(2);
      numericStatsArray.push(deckStatsObj);
    }

    return numericStatsArray;
  }

  /**
   * Enrich deck stats with card details and other meta metrics (e. g. average deck elixir, quotes)
   * @param deckRows The popular decks returned from the deckstats collection
   */
  export function preProcessPopularDecks(deckRows: IDeckStats[], daysAgo: number = 14): IPopularDecksResponseEnriched[] {
    const enriched: IPopularDecksResponseEnriched[] = [];

    deckRows.forEach((deck: IDeckStats) => {
      const cardDetails: ICardDetails[] = [];
      const cards: string[] = deck.deck.split(',');
      let totalElixir: number = 0;
      for (const card of cards) {
        const cardDetailsLocal: ICardDetails = CardHelper.getCardById(parseInt(card, 10));
        cardDetails.push(cardDetailsLocal);
        totalElixir += cardDetailsLocal.elixir;
      }

      const totalWinLosses: number = deck.wins + deck.losses;
      const enrichedPopularDeck: IPopularDecksResponseEnriched = {
        ...deck,
        cardDetails,
        winRatio: (deck.wins / totalWinLosses * 100).toFixed(2),
        threeCrownRatio: (deck.threeCrownWins / deck.wins * 100).toFixed(2),
        averageElixir: (totalElixir / cards.length).toFixed(2),
        updatedAt: moment().utc().toDate(),
        startDate: moment().utc().subtract(daysAgo, 'day').startOf('week').format('MMM Do YY'),
        endDate: moment().utc().format('MMM Do YY'),
        deckLink: getDecklink(cardDetails),
        battleTypeFriendly: HashtagHelper.getGameTypeName(deck.battleType)
      };
      enriched.push(enrichedPopularDeck);
    });

    return enriched;
  }

  /**
   * Converts historical trophy entries into the required labels + data for chartist
   * @param trophies The historical trophy entries from the database
   */
  export function prepareHistoricalTrophiesForChartist(trophies: IHistoricalTrophies[]): IHistoricalTrophiesChartist {
    if (trophies == null || trophies.length <= 1) { return null; }
    // Sort historical trophies by date ascending
    trophies.sort((a: IHistoricalTrophies, b: IHistoricalTrophies) => {
      if (moment(a.day).isBefore(b.day)) { return -1; }
      if (moment(a.day).isAfter(b.day)) { return 1; }

      return 0;
    });

    const labels: string[] = [];
    const data: number[] = [];

    for (const trophy of trophies) {
      const label: string = moment(trophy.day).format('MMM D');
      labels.push(label);
      data.push(trophy.trophies);
    }

    return { labels: labels.join(','), data: data.join(',') };
  }
}

/**
 * A serialized ClanLeaderboard
 */
export interface IClanLeaderboardEnriched {
  items: ILocalClanRankingEnriched[];
}

export interface IHistoricalTrophiesChartist {
  labels: string;
  data: string;
}

export interface ILocalClanRankingEnriched extends ILocalClanRanking {
  location: ILocationDetails;
}

export interface IPlayerBattleLogEnriched extends IPlayerBattleLog {
  battleTimeFormatted: string;
  battleTimeAgo: string;
  teamEnriched: IBattleParticipantEnriched[];
  opponentEnriched: IBattleParticipantEnriched[];
}

export interface IBattleParticipantEnriched extends IBattleParticipant {
  cards: ICardEnriched[];
}

export interface ICardEnriched extends ICard, ICardDetails {}

export interface IPlayerProfileCardEnriched extends IPlayerProfileCard, ICardDetails {}

export interface IUpcomingChestEnriched extends IChestDetails {
  index: number;
}

export interface IPlayersDeckStatistics {
  deck: ICardEnriched[];
  averageElixir: string;
  lastBattleAt: moment.Moment;
  lastPlayedAgo: string;
  deckLink: string;
  wins: number;
  losses: number;
  draws: number;
  matches: number;
  threeCrownWins: number;
  winRate: string;
  pickRate: string;
  threeCrownRate: string;
}

interface IPlayersDeckStatisticsGrouped {
  [deck: string]: IPlayersDeckStatistics;
}

export interface IPopularDecksResponseEnriched extends IDeckStats {
  averageElixir: string;
  deckLink: string;
  updatedAt: Date;
  startDate: string;
  endDate: string;
  cardDetails: ICardDetails[];
  battleTypeFriendly: string;
  winRatio: string;
  threeCrownRatio: string;
}
