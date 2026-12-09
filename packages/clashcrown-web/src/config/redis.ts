/**
 * Export redis and it's getters / setters
 */
import * as Bluebird from 'bluebird';
import * as Redis from 'ioredis';
import { BattleType, IClanLeaderboard, ILocations, IPlayerLeaderboard } from 'wrap-royale';
import { IPlayerLeaderboards, IRandomFact } from '../common/types';
import { IPopularDecksResponseEnriched } from '../helpers/pre-processor';
import { config } from './config';
import { IDeckStats } from 'models/deck-stats';

class RedisWrapper extends Redis {
  /**
   * Call Parent class constructor
   */
  constructor(redisUrl: string) {
    super(redisUrl);
  }

  /**
   * Get leaderboard list with players having the most challenge cards won
   */
  public async getChallengeCardsLeaderboard(): Promise<IPlayerLeaderboards> {
    const response: string = await this.get('leaderboards:challengecards');
    if (response == null || response.length === 0) { return null; }

    return <IPlayerLeaderboards>JSON.parse(response);
  }

  /**
   * Set challenge cards leaderboards (players with most challenge cards won)
   */
  public async setChallengeCardsLeaderboard(rankings: IPlayerLeaderboards): Promise<void> {
    return this.set('leaderboards:challengecards', JSON.stringify(rankings));
  }

  /**
   * Get leaderboard list with best level one players (by trophies)
   */
  public async getLevelOnePlayerLeaderboard(): Promise<IPlayerLeaderboards> {
    const response: string = await this.get('leaderboards:leveloneplayers');
    if (response == null || response.length === 0) { return null; }

    return <IPlayerLeaderboards>JSON.parse(response);
  }

  /**
   * Set leaderboards for best level one players (by trophies)
   */
  public async setLevelOnePlayerLeaderboard(rankings: IPlayerLeaderboards): Promise<void> {
    return this.set('leaderboards:leveloneplayers', JSON.stringify(rankings));
  }

  /**
   * Returns player leaderboards from specific locations (doesn't work for non countries like
   * EU / Asia and so on)
   * @param locationId Location ID from Supercell's location info (only country id's or 'global' accepted)
   */
  public async getPlayerRankingsByLocation(locationId: string): Promise<IPlayerLeaderboard> {
    const response: string = await this.get(`locations:${locationId}:rankings:players`);
    if (response == null || response.length === 0) { return { items: [], fetchedAt: null }; }

    return <IPlayerLeaderboard>JSON.parse(response);
  }

  /**
   * Upserts the player leaderboards of a specific location into redis
   * @param locationId The location's identifier
   * @param rankings The leaderboard rankings as object
   */
  public async setPlayerRankingsByLocation(locationId: string, rankings: IPlayerLeaderboard): Promise<void> {
    return this.set(`locations:${locationId}:rankings:players`, JSON.stringify(rankings));
  }

  /**
   * Returns clan leaderboards from specific locations (does work for continents too)
   * @param locationId Location ID from Supercell's location info (only country id's or 'global' accepted)
   */
  public async getClanRankingsByLocation(locationId: string): Promise<IClanLeaderboard> {
    const response: string = await this.get(`locations:${locationId}:rankings:clans`);
    if (response == null || response.length === 0) { return { items: [], fetchedAt: null }; }

    return <IClanLeaderboard>JSON.parse(response);
  }

  /**
   * Upserts the player leaderboards of a specific location into redis
   * @param locationId The location's identifier
   * @param rankings The leaderboard rankings as object
   */
  public async setClanRankingsByLocation(locationId: string, rankings: IClanLeaderboard): Promise<void> {
    return this.set(`locations:${locationId}:rankings:clans`, JSON.stringify(rankings));
  }

  /**
   * Upsert popular decks into redis
   * @param popularDecks The aggregated deck stats
   * @param battleType The battle type (e. g. 'Challenge' or 'PvP')
   * @param arenaId The arena id, should only be provided for ladder battles
   */
  public async setPopularDecks(popularDecks: IPopularDecksResponseEnriched[], battleType: BattleType,
                               arenaId: number = null, challengeId: number = null, setEmptyArray: boolean = false,
                               singlePlayerDeck: boolean = true): Promise<void> {
    // Don't overwrite if given array is empty.
    if (popularDecks.length === 0 && !setEmptyArray) { return; }

    let redisKey: string = `popular-decks:${battleType}`;
    if (arenaId != null) {
      redisKey += `:${arenaId}`;
    }
    if (challengeId != null) {
      redisKey += `:${challengeId}`;
    }
    if (!singlePlayerDeck) {
      redisKey += ':multiplayer';
    }

    return this.set(redisKey, JSON.stringify(popularDecks));
  }

  /**
   * Returns popular decks from redis
   * @param battleType The battle type (e. g. 'Challenge' or 'PvP')
   * @param arenaId The arena id, should only be provided for ladder battles
   */
  public async getPopularDecks(battleType: BattleType, arenaId: number = null, challengeId: number = null,
                               singlePlayerDeck: boolean = true):
    Promise<IPopularDecksResponseEnriched[]> {
    let redisKey: string = `popular-decks:${battleType}`;
    if (arenaId != null) {
      redisKey += `:${arenaId}`;
    }
    if (challengeId != null) {
      redisKey += `:${challengeId}`;
    }
    if (!singlePlayerDeck) {
      redisKey += ':multiplayer';
    }
    const response: string = await this.get(redisKey);

    return <IPopularDecksResponseEnriched[]>JSON.parse(response);
  }

  /**
   * Returns all existing random facts.
   * @param fact The to be inserted fact
   */
  public async getAllFacts(limit: number = 100): Promise<IRandomFact[]> {
    const factKeys: string[] = await this.getKeysByFilter('facts:*', limit);
    const facts: IRandomFact[] = [];
    await Bluebird.map(
      factKeys,
      async (key: string) => {
        const fact: string = await this.get(key);
        facts.push(<IRandomFact>JSON.parse(fact));
      },
      { concurrency: 100 }
    );

    return facts;
  }

  /**
   * Returns existing keynames which comply with a given keyname pattern
   * @param match The key name pattern which must be matched (e. g. 'facts:*')
   * @param count How many keys with that pattern matched shall be returned
   */
  public async getKeysByFilter(match: string, count: number): Promise<string[]> {
    return new Promise<string[]>((resolve: ResolveFn, reject: RejectFn): void => {
      let facts: string[] = [];
      const scanOptions: Redis.ScanStreamOption = {
        match,
        count
      };
      const stream: NodeJS.EventEmitter = this.scanStream(scanOptions);

      stream.on('data', (resultKeys: string) => {
        facts = facts.concat(resultKeys);
      });

      stream.on('end', () => {
        return resolve(facts);
      });

      stream.on('error', (err: Error) => {
        return reject(err);
      });
    });
  }

  /**
   * Upserts the fact into redis. Value is the stringified fact object.
   * @param fact The to be inserted fact
   */
  public async setFact(fact: IRandomFact): Promise<void> {
    return this.set(`facts:${fact.id}`, JSON.stringify(fact));
  }

  /**
   * Returns a list of all available locations.
   */
  public async getLocations(): Promise<ILocations> {
    const response: string = await this.get('locations');
    if (response == null || response.length === 0) { return { items: [] }; }

    return <ILocations>JSON.parse(response);
  }

  /**
   * Upserts locations into redis.
   * @param fact The to be inserted fact
   */
  public async setLocations(locations: ILocations): Promise<void> {
    return this.set('locations', JSON.stringify(locations));
  }

  /**
   * Gets the best deck(stats) for a given cardId
   */
  public async getBestDeckByCardId(cardId: number, battleType: BattleType): Promise<IDeckStats> {
    const response: string = await this.get(`bestdeck:${battleType}:${cardId}`);
    if (response == null || response.length === 0) { return null; }

    return <IDeckStats>JSON.parse(response);
  }

  /**
   * Upserts the best deck(stats) for a given cardId
   */
  public async setBestDeckByCardId(cardId: number, battleType: BattleType, stats: IDeckStats,
                                   setEmptyArray: boolean = false): Promise<void> {
    if (stats == null && !setEmptyArray) { return; }

    return this.set(`bestdeck:${battleType}:${cardId}`, JSON.stringify(stats));
  }
}

export const redis: RedisWrapper = new RedisWrapper(config.redisUrl);
// tslint:disable-next-line:no-any
type ResolveFn = (value?: any | PromiseLike<any>) => void;
type RejectFn = (reason?: Error) => void;
