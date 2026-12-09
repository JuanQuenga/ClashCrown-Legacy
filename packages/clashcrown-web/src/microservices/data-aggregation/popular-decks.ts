import { List } from 'linqts';
import * as moment from 'moment';
import { ArenaHelper, BattleType, IArenaDetails, ChallengeMode } from 'wrap-royale';
import { redis } from '../../config/redis';
import { logger } from '../../config/winston';
import { IPopularDecksResponseEnriched, PreProcessHelper } from '../../helpers/pre-processor';
import { DeckStats, IDeckStats } from '../../models/deck-stats';

/**
 * Used for aggregating deck statistics
 */
export module PopularDecks {
  const modPrefix: string = '[Get Most Popular Decks]';
  let moduleRunning: boolean = false;

  /**
   * Call all upserting methods and catch errors properly.
   */
  export async function upsertDeckStatistics(): Promise<void> {
    if (moduleRunning) {
      logger.debug(`${modPrefix} Module is still running, please retry later.`);

      return;
    }
    moduleRunning = true;

    // Upsert all stats
    await upsertBestArenaDecksByCard().catch((err: Error) => {
      logger.error(`${modPrefix} Error while upserting arena deck stats by card: ${err}`);
    });

    await upsertBestChallengeDecksByCard().catch((err: Error) => {
      logger.error(`${modPrefix} Error while upserting challenge deck stats by card: ${err}`);
    });

    await arenaStatisticsGeneral().catch((err: Error) => {
      logger.error(`${modPrefix} Error while upserting general arena stats: ${err}`);
    });
    await arenaStatisticsGrouped().catch((err: Error) => {
      logger.error(`${modPrefix} Error while upserting grouped arena stats: ${err}`);
    });
    await challengeStatisticsGeneral().catch((err: Error) => {
      logger.error(`${modPrefix} Error while upserting general challenge stats: ${err}`);
    });
    await challengeStatisticsGrouped().catch((err: Error) => {
      logger.error(`${modPrefix} Error while upserting grouped challenge stats: ${err}`);
    });
    await twoVsTwoArenaStatisticsGeneral().catch((err: Error) => {
      logger.error(`${modPrefix} Error while upserting 2v2 stats: ${err}`);
    });

    moduleRunning = false;
  }

  /**
   * Finds the best arena deck for a specific card
   */
  async function upsertBestArenaDecksByCard(): Promise<void> {
    const highArenas: IArenaDetails[] = ArenaHelper.getAllArenas().filter((x: IArenaDetails) => x.arena != null && x.arena >= 12);
    const highArenaIds: number[] = highArenas.map((x: IArenaDetails) => x.id);
    const popularDecksLadder: List<IDeckStats> = await aggregateDeckStats(BattleType.PvP, highArenaIds, null, 14, 200, 5000);

    // Insert deck stats for each used cards
    const deckStatsByCardId: Map<number, List<IDeckStats>> = new Map();
    popularDecksLadder.ForEach((stats: IDeckStats) => {
      const cardIds: number[] = stats.deck.split(',').map((x: string) => parseInt(x, 10));
      cardIds.forEach((id: number) => {
        let existingStats: List<IDeckStats> = deckStatsByCardId.get(id);
        if (existingStats == null) {
          existingStats = new List();
        }
        existingStats.Add(stats);
        deckStatsByCardId.set(id, existingStats);
      });
    });

    // Find best deck for each card
    logger.info(`${modPrefix} Found arena deckstats for ${deckStatsByCardId.size} cards`);
    deckStatsByCardId.forEach(async (stats: List<IDeckStats>, cardId: number) => {
      const bestDeck: IDeckStats = stats.OrderByDescending(
        (deckStats: IDeckStats) => deckStats.wins / deckStats.totalGames
      ).FirstOrDefault();
      await redis.setBestDeckByCardId(cardId, BattleType.PvP, bestDeck);
    });
  }

  /**
   * Finds the best challenge deck for a specific card
   */
  async function upsertBestChallengeDecksByCard(): Promise<void> {
    const grandChallengeId: number = ChallengeMode.Grand;
    const popularDecksChallenge: List<IDeckStats> = await aggregateDeckStats(BattleType.Challenge, null, [grandChallengeId], 14, 200, 5000);

    // Insert deck stats for each used cards
    const deckStatsByCardId: Map<number, List<IDeckStats>> = new Map();
    popularDecksChallenge.ForEach((stats: IDeckStats) => {
      const cardIds: number[] = stats.deck.split(',').map((x: string) => parseInt(x, 10));
      cardIds.forEach((id: number) => {
        let existingStats: List<IDeckStats> = deckStatsByCardId.get(id);
        if (existingStats == null) {
          existingStats = new List();
        }
        existingStats.Add(stats);
        deckStatsByCardId.set(id, existingStats);
      });
    });

    // Find best deck for each card
    logger.info(`${modPrefix} Found challenge deckstats for ${deckStatsByCardId.size} cards`);
    deckStatsByCardId.forEach(async (stats: List<IDeckStats>, cardId: number) => {
      const bestDeck: IDeckStats = stats.OrderByDescending(
        (deckStats: IDeckStats) => deckStats.wins / deckStats.totalGames
      ).FirstOrDefault();
      await redis.setBestDeckByCardId(cardId, BattleType.Challenge, bestDeck);
    });
  }

  /**
   * Aggregate deck stats for all arenas together
   */
  async function arenaStatisticsGeneral(): Promise<void> {
    logger.info(`${modPrefix} Starting to upsert general arena deck stats`);

    // Get deckstats for ALL ladder matches (no matter what arena)
    const popularDecksLadder: List<IDeckStats> = await aggregateDeckStats(BattleType.PvP, null, null, 14, 1000, 100);
    const topDecks: List<IDeckStats> = findTopDecks(popularDecksLadder, 30);

    const preProcessedDecksLadder: IPopularDecksResponseEnriched[] = PreProcessHelper.preProcessPopularDecks(topDecks.ToArray());
    redis.setPopularDecks(preProcessedDecksLadder, BattleType.PvP);
    logger.info(`${modPrefix} Upserted general arena statistics`);
  }

  /**
   * Aggregate deck stats for arenas by arena id
   */
  async function arenaStatisticsGrouped(): Promise<void> {
    logger.info(`${modPrefix} Starting to upsert arena stats grouped by arena ids`);

    // Get deckstats for all valid PvP arenas < Arena 12
    const allArenas: IArenaDetails[] = ArenaHelper.getAllArenas();
    const lowArenas: IArenaDetails[] = allArenas.filter((x: IArenaDetails) => x.arena != null && x.arena < 12);
    for (const arena of lowArenas) {
      const popularDecks: List<IDeckStats> = await aggregateDeckStats(BattleType.PvP, [arena.id], null, 14, 400, 100);
      const topDecks: List<IDeckStats> = findTopDecks(popularDecks, 30);
      const preProcessedDecks: IPopularDecksResponseEnriched[] = PreProcessHelper.preProcessPopularDecks(topDecks.ToArray());
      redis.setPopularDecks(preProcessedDecks, BattleType.PvP, arena.id);
    }

    // Deckstats for all high arenas (>= Arena 12)
    const highArenas: IArenaDetails[] = allArenas.filter((x: IArenaDetails) => x.arena != null && x.arena >= 12);
    const highArenaIds: number[] = highArenas.map((x: IArenaDetails) => x.id);
    const popularDecksHighLadder: List<IDeckStats> = await aggregateDeckStats(BattleType.PvP, highArenaIds, null, 14, 1000, 100);
    const topDecksHigh: List<IDeckStats> = findTopDecks(popularDecksHighLadder, 30);
    const preProcessedDecksHighLadder: IPopularDecksResponseEnriched[] = PreProcessHelper.preProcessPopularDecks(topDecksHigh.ToArray());
    redis.setPopularDecks(preProcessedDecksHighLadder, BattleType.PvP, ArenaHelper.getArenaByNumber(12).id);
    logger.info(`${modPrefix} Upserted grouped arena statistics`);
  }

  /**
   * Two vs Two statistics for all arenas
   */
  async function twoVsTwoArenaStatisticsGeneral(): Promise<void> {
    logger.info(`${modPrefix} Starting to upsert general 2v2 arena single player deck stats`);

    // Get deckstats for ALL 2v2 ladder matches (no matter what arena)
    // Single player decks (8 cards, the full 2v2 deck with 16 cards)
    const popularDecksTwoVsTwo: List<IDeckStats> = await aggregateDeckStats(BattleType.TwoVsTwo, null, null, 14, 1000, 100, false, true);
    const topDecks: List<IDeckStats> = findTopDecks(popularDecksTwoVsTwo, 30);

    const preProcessedDecksLadder: IPopularDecksResponseEnriched[] = PreProcessHelper.preProcessPopularDecks(topDecks.ToArray());
    redis.setPopularDecks(preProcessedDecksLadder, BattleType.TwoVsTwo);
    logger.info(`${modPrefix} Upserted general 2v2 arena single player statistics`);

    // Full 2v2 decks
    // Get deckstats for ALL 2v2 ladder matches (no matter what arena)
    // Single player decks (8 cards, the full 2v2 deck with 16 cards)
    const popularDecksTwoVsTwoFull: List<IDeckStats> = await aggregateDeckStats(BattleType.TwoVsTwo, null, null, 14, 1000, 100,
                                                                                false, false);
    const topDecksFull: List<IDeckStats> = findTopDecks(popularDecksTwoVsTwoFull, 30);

    const preProcessedDecksLadderFull: IPopularDecksResponseEnriched[] = PreProcessHelper.preProcessPopularDecks(topDecksFull.ToArray());
    redis.setPopularDecks(preProcessedDecksLadderFull, BattleType.TwoVsTwo, null, null, false, false);
    logger.info(`${modPrefix} Upserted general full 2v2 arena single player statistics`);
  }

  /**
   * Aggregate deck stats for all challenges (no matter what kind of challenge)
   */
  async function challengeStatisticsGeneral(): Promise<void> {
    logger.info(`${modPrefix} Starting to upsert general challenge deck stats`);

    const popularDecksChallenge: List<IDeckStats> = await aggregateDeckStats(BattleType.Challenge, null, null, 14, 1000, 100);
    const topDecks: List<IDeckStats> = findTopDecks(popularDecksChallenge, 30);

    const preProcessedDecksChallenge: IPopularDecksResponseEnriched[] = PreProcessHelper.preProcessPopularDecks(topDecks.ToArray());
    redis.setPopularDecks(preProcessedDecksChallenge, BattleType.Challenge);
    logger.info(`${modPrefix} Upserted general challenge statistics`);
  }

  /**
   * Aggregates deck stats for all challenges grouped by Id
   */
  async function challengeStatisticsGrouped(): Promise<void> {
    logger.info(`${modPrefix} Starting to upsert grouped challenge deck stats`);

    // Get all challenge decks grouped by deck, battletype and challengeId
    const challengeDecksGrouped: List<IDeckStats> = await aggregateDeckStats(BattleType.Challenge, null, null, 14,
                                                                             1000, null, true);
    const challengeDeckList: IDeckStatisticsGrouped = challengeDecksGrouped.GroupBy(
      (x: IDeckStats) => x.challengeId,
      (x: IDeckStats) => x);

    Object.keys(challengeDeckList).forEach((key: string) => {
      const popularDecks: List<IDeckStats> = new List<IDeckStats>(challengeDeckList[key]);
      const topDecks: List<IDeckStats> = findTopDecks(popularDecks, 30);
      const topDecksEnriched: IPopularDecksResponseEnriched[] = PreProcessHelper.preProcessPopularDecks(topDecks.ToArray());
      redis.setPopularDecks(topDecksEnriched, BattleType.Challenge, null, parseInt(key, 10));
    });
    logger.info(`${modPrefix} Upserted grouped challenge statistics`);
  }

  /**
   * Find the actual top decks (not just the most popular ones) of a given array.
   *
   * Assuming one has 500 decks with more than 1000 games, we would just show the 30 most popular decks.
   * However there is a chance that the 400th most popular deck has a very good winrate, so we want to catch
   * such decks as well. Hence we add 5 decks with the best winrate.
   * @param decks All decks whose actual top decks shall be retrieved
   * @param limit The maximum number of top decks to be returned
   */
  function findTopDecks(decks: List<IDeckStats>, limit: number = 30): List<IDeckStats> {
    const topWinRateDecks: List<IDeckStats> = decks
      .OrderByDescending((x: IDeckStats) => x.wins / x.totalGames).Take(5);

    // Remove topWinRateDecks to prevent duplicate decks
    decks.RemoveAll((x: IDeckStats) => topWinRateDecks.Contains(x));
    const mostPopularDecks: List<IDeckStats> = decks
      .OrderByDescending((x: IDeckStats) => x.totalGames).Take(limit - 5);

    return mostPopularDecks.Union(topWinRateDecks).OrderByDescending((x: IDeckStats) => x.totalGames);
  }

  /**
   * Aggregate Deck statistics on MongoDB. Should be carefully used as it's computationally very expensive.
   *
   * @param battleType Consider only deck stats for a specific battle type. Defaults to all BattleTypes allowed.
   * @param arenaIds Consider only deck stats for specific arena ids. Defaults to all arenaIds allowed.
   * @param challengeIds Consider only deck stats for specific challenge ids. Defaults to all challengeIds allowed.
   * @param daysAgo Consider only deckstats from within the past {daysAgo} days. Defaults to 14 days. Only full weeks!
   * @param minTotalGames Filter results which have at least {minTotalGames} games recorded. Defaults to 100
   * @param limit Limit the number of returned results (ordered by games recorded descending). Defaults to 30.
   * @param groupedChallengeIds Group results not only by BattleType and it's deck, but also by challengeId.
   */
  async function aggregateDeckStats(battleType: BattleType = null, arenaIds: number[] = null, challengeIds: number[] = null,
                                    daysAgo: number = 14, minTotalGames: number = 100, limit: number = 30,
                                    groupedChallengeIds: boolean = false,
                                    singlePlayerDeck: boolean = null): Promise<List<IDeckStats>> {
    const weeksToConsider: number = Math.ceil(daysAgo / 7.0);

    try {
      const pipeline: {}[] = [];
      // Filter min total games
      pipeline.push({ $match: { totalGames: { $gt: 140 } }});

      // Filter start date
      if (daysAgo != null) {
        // Get Decks from at least past 14 days
        const startDate: Date = moment().utc().subtract(daysAgo, 'day').startOf('week').toDate();
        pipeline.push({ $match: { date: { $gte: startDate } }});
      }

      // Filter battle type
      if (battleType != null) {
        pipeline.push({ $match: { battleType } });
      }

      // Filter arenaId
      if (arenaIds != null) {
        pipeline.push({ $match: { arenaId: { $in: arenaIds }} });
      }

      // Filter challengeId
      if (challengeIds != null) {
        pipeline.push({ $match: { challengeId: { $in: challengeIds } } });
      }

      // Filter min total games
      if (minTotalGames != null) {
        pipeline.push({ $match: { totalGames: { $gt: minTotalGames } } });
      }

      if (singlePlayerDeck != null && singlePlayerDeck) {
        pipeline.push({ $match: { singlePlayerDeck: true } });
      }

      pipeline.push({ $sort: { totalGames: -1 } });

      if (limit == null) {
        limit = 100000;
      }
      pipeline.push({
        $limit: limit * weeksToConsider
      });

      // Query Database for filtered Decks and put it into a List
      const decks: IDeckStats[] = <IDeckStats[]>await DeckStats.aggregate(pipeline).allowDiskUse(true).exec();
      const decksList: List<IDeckStats> = new List<IDeckStats>(decks);

      // First group by challengeIds if necessary
      const groupedByChallengeId: Map<string, List<IDeckStats>> = new Map();
      if (groupedChallengeIds) {
        const groupedByChallenge: {} = decksList.GroupBy((key: IDeckStats) => key.challengeId, (key: IDeckStats) => key);

        Object.keys(groupedByChallenge).forEach((challengeId: string) => {
          groupedByChallengeId.set(challengeId, new List<IDeckStats>(groupedByChallenge[challengeId]));
        });
      } else {
        // tslint:disable-next-line:no-backbone-get-set-outside-model
        groupedByChallengeId.set('-1', new List<IDeckStats>(decks));
      }

      // For each challenge - Group deckstats by deck string
      const resultDecks: List<IDeckStats> = new List<IDeckStats>();
      groupedByChallengeId.forEach((deckStatsByChallenge: List<IDeckStats>) => {
        const grouped: IDeckStatisticsGrouped = deckStatsByChallenge.GroupBy((key: IDeckStats) => key.deck, (key: IDeckStats) => key);

        // Merge array values (summing wins, draws and so on) of grouped deckstats
        for (const key of Object.keys(grouped)) {
          const currentDeckStats: List<IDeckStats> = new List<IDeckStats>(grouped[key]);
          const summedDeckStats: IDeckStats = currentDeckStats.First();

          if (currentDeckStats.Count() > 1) {
            summedDeckStats.draws = currentDeckStats.Select((x: IDeckStats) => x.draws).Sum();
            summedDeckStats.losses = currentDeckStats.Select((x: IDeckStats) => x.losses).Sum();
            summedDeckStats.wins = currentDeckStats.Select((x: IDeckStats) => x.wins).Sum();
            summedDeckStats.totalGames = currentDeckStats.Select((x: IDeckStats) => x.totalGames).Sum();
          }
          resultDecks.Add(summedDeckStats);
        }
      });

      return resultDecks.Take(limit);
    } catch (e) {
      logger.error('Exception while getMostPopularDecks(): ', e);

      return null;
    }
  }
}

interface IDeckStatisticsGrouped {
  [key: string]: IDeckStats[];
}
