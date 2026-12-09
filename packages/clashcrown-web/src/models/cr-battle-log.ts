/**
 * Cassandra model
 */

import * as Bluebird from 'bluebird';
import { types } from 'cassandra-driver';
import { MD5 } from 'crypto-js';
import * as moment from 'moment';
import { Moment } from 'moment';
import { BulkWriteResult, UnorderedBulkOperation } from 'mongodb';
import { BattleType, IBattleParticipant, IPlayerBattleLog, PlayerBattleLog } from 'wrap-royale';
import { cassandra } from '../config/cassandra';
import { config } from '../config/config';
import { logger } from '../config/winston';
import { DeckStats } from './deck-stats';
// import { MatchupStats } from './matchup-stats';

/**
 * Create commands for the needed tables
 */

// Create Keyspace
const createKeyspace: string = `
  CREATE KEYSPACE IF NOT EXISTS ${config.cassandra.keyspace}
  WITH REPLICATION = {
    'class' : 'SimpleStrategy',
    'replication_factor' : 1
  }
  AND DURABLE_WRITES =  true
`;

const useKeyspace: string = `
  USE ${config.cassandra.keyspace}`;

// Matches by player Tag
const createTableMatchesByPlayerTag: string = `
  CREATE TABLE IF NOT EXISTS ${config.cassandra.keyspace}.matches_by_player_tag
  (
    player_tag text,
    battle_time timestamp,
    data text,
    battle_type text,
    PRIMARY KEY (player_tag, battle_time, battle_type)
  )
  WITH CLUSTERING ORDER BY (battle_time DESC, battle_type ASC)`;

export module CRBattleLogModel {
  export async function initTables(): Promise<void> {
    try {
      await cassandra.execute(createKeyspace);
      await cassandra.execute(useKeyspace);
      await cassandra.execute(createTableMatchesByPlayerTag);
      logger.info('Cassandra table has been initialized successfuly');
    } catch (e) {
      logger.error(`Error while creating cassandra tables: ${e}`);
    }
  }

  /**
   * Upserts battlelog in cassandra battlelog tables
   *
   * @param playersBattleLog Battlelogs to insert
   * @param playerTag Player's normalized hashtag
   */
  export async function upsertBattleLogs(playersBattleLog: IPlayerBattleLog[], playerTag: string): Promise<void> {
    const thirtyDaysAgo: Moment = moment().utc().subtract(30, 'days');
    playersBattleLog = playersBattleLog.filter((x: IPlayerBattleLog) => moment(x.battleTime).isAfter(thirtyDaysAgo));
    if (playersBattleLog.length === 0) {
      return Promise.resolve();
    }
    const deckStatsBulk: UnorderedBulkOperation = DeckStats.collection.initializeUnorderedBulkOp();

    const lastBattle: PlayerBattleLog[] = await getPlayersBattleLogs(playerTag, null, null, 1);
    const lastBattleLog: PlayerBattleLog = lastBattle[0];
    const lastLogAt: Date = lastBattleLog ? moment(lastBattleLog.battleTime).toDate() : null;

    const promiseArray: Promise<types.ResultSet | BulkWriteResult | void>[] = [];
    // const matchupStatsBulk: UnorderedBulkOperation = MatchupStats.collection.initializeUnorderedBulkOp();

    await Bluebird.map(playersBattleLog, (battleLog: IPlayerBattleLog) => {
      // If this log is older than the most recent log from the DB ignore it
      const battleTime: Moment = moment(battleLog.battleTime);
      if (lastLogAt != null && lastLogAt.getTime() > battleTime.toDate().getTime()) { return; }

      // upsertMatchupStats(matchupStatsBulk, battleLog);
      promiseArray.push(upsertMatchesByPlayerTag(battleLog, playerTag));
      upsertMatchStatsByDeck(deckStatsBulk, battleLog);
    });

    try {
      // promiseArray.push(matchupStatsBulk.execute());
      promiseArray.push(deckStatsBulk.execute());
      await Promise.all(promiseArray);

      return Promise.resolve();
    } catch (err) {
      logger.error(err);

      return Promise.reject(err);
    }
  }

  /**
   * Upserts matches into matches_by_player_tag table
   *
   * @param log One log entry from the player's battlelog
   * @param playerTag The player's ingame tag without hashtag
   */
  export async function upsertMatchesByPlayerTag(log: IPlayerBattleLog, playerTag: string): Promise<types.ResultSet> {
    const maxAge: number = 2592000; // 30 days
    const logAgeSec: number = moment().diff(moment(log.battleTime), 'seconds');
    const ttl: number = maxAge - logAgeSec;
    if (ttl < 1000) { return null; }

    const upsertLogQuery: string = `INSERT INTO ${config.cassandra.keyspace}.matches_by_player_tag
      (player_tag, battle_time, data, battle_type) VALUES (?, ?, ?, ?) USING TTL ${ttl}`;
    const params: (string | Date)[] = [
      playerTag,
      moment(log.battleTime).utc().toDate(),
      JSON.stringify(log),
      log.type
    ];

    return cassandra.execute(upsertLogQuery, params);
  }

  /**
   * Returns a player's battle logs from the database
   *
   * @param playerTag A player's ingame tag without hashtag
   * @param startDate Search within a given timeframe limited by this startDate
   * @param endDate Search within a given timeframe limited by this endDate
   * @param limit Max amount of results
   */
  export async function getPlayersBattleLogs(playerTag: string, startDate: Date = null, endDate: Date = null,
                                             limit: number = 50): Promise<PlayerBattleLog[]> {
    let selectQuery: string = `SELECT * FROM ${config.cassandra.keyspace}.matches_by_player_tag
      WHERE
      player_tag = :playerTag`;

    // tslint:disable-next-line:no-any
    const params: any[] = [];
    params.push(playerTag);
    if (startDate) {
      selectQuery += ' AND battle_time > :startDate';
      params.push(startDate);
    }
    if (endDate) {
      params.push(endDate);
      selectQuery += ' AND battle_time < :endDate';
    }
    selectQuery += ' ORDER BY battle_time DESC';
    selectQuery += ` LIMIT ${limit}`;

    const resultSet: types.ResultSet = await cassandra.execute(selectQuery, params, { prepare: true });
    const columns: types.Row[] = resultSet.rows;
    const battleLogs: IPlayerBattleLog[] = [];

    for (const column of columns) {
      battleLogs.push(JSON.parse(column.data));
    }

    return battleLogs.map((x: IPlayerBattleLog) => PlayerBattleLog.FROM_JSON(x));
  }

  /**
   * Returns a string representing all card ids concatenated with a comma
   * Ids are always ordered ASCENDING
   * @param participant The battle participants (team or opponent side)
   */
  function getDeckString(participants: IBattleParticipant[]): string {
    const cardIds: number[] = [];
    for (const participant of participants) {
      for (const card of participant.cards) {
        cardIds.push(card.id);
      }
    }

    cardIds.sort((a: number, b: number) => a - b);

    return cardIds.join(',');
  }

  /**
   * Upserts matches into matches_by_deck table
   *
   * @param log One log entry from the player's battlelog
   */
  function upsertMatchStatsByDeck(deckStatsBulk: UnorderedBulkOperation, log: IPlayerBattleLog): void {
    // Insert match stats for each log
    const battleType: BattleType = log.type;
    const challengeId: number = log.challengeId != null ? log.challengeId : undefined;
    const battleTime: Moment = moment(log.battleTime);
    const gameModeId: number = log.gameMode.id;
    const battleDate: Date = battleTime.utc().startOf('week').toDate();
    const arenaId: number = log.arena != null ? log.arena.id : null;

    const teamDeck: string = getDeckString(log.team);
    const opponentDeck: string = getDeckString(log.opponent);

    // Insert deck stats for the team deck
    let draws: number = log.team[0].crowns === log.opponent[0].crowns ? 1 : 0;
    let losses: number = log.team[0].crowns < log.opponent[0].crowns ? 1 : 0;
    let wins: number = log.team[0].crowns > log.opponent[0].crowns ? 1 : 0;
    let threeCrownWins: number = log.team[0].crowns === 3 ? 1 : 0;

    const hashTeam: string = calculateHashString(teamDeck, log);
    upsertDeckStats(deckStatsBulk, teamDeck, hashTeam, battleDate, battleType, arenaId, challengeId, gameModeId,
                    draws, losses, wins, threeCrownWins);

    // For all 2v2 also save all individual players' decks
    if (log.team.length > 1) {
      log.team.forEach((participant: IBattleParticipant) => {
        const deck: string = getDeckString([participant]);
        const hash: string = calculateHashString(deck, log);
        upsertDeckStats(deckStatsBulk, deck, hash, battleDate, battleType, arenaId, challengeId, gameModeId,
                        draws, losses, wins, threeCrownWins);
      });
    }

    // Insert deck stats for the opponent deck
    draws = log.opponent[0].crowns === log.team[0].crowns ? 1 : 0;
    losses = log.opponent[0].crowns < log.team[0].crowns ? 1 : 0;
    wins = log.opponent[0].crowns > log.team[0].crowns ? 1 : 0;
    threeCrownWins = log.opponent[0].crowns === 3 ? 1 : 0;

    const hashOpponent: string = calculateHashString(opponentDeck, log);
    upsertDeckStats(deckStatsBulk, opponentDeck, hashOpponent, battleDate, battleType, arenaId, challengeId, gameModeId,
                    draws, losses, wins, threeCrownWins);

    // For all 2v2 also save all individual players' decks
    if (log.opponent.length > 1) {
      log.opponent.forEach((participant: IBattleParticipant) => {
        const deck: string = getDeckString([participant]);
        const hash: string = calculateHashString(deck, log);
        upsertDeckStats(deckStatsBulk, deck, hash, battleDate, battleType, arenaId, challengeId, gameModeId,
                        draws, losses, wins, threeCrownWins);
      });
    }

    return null;
  }

  /**
   * Insert deck statitics into the mongo collection
   */
  function upsertDeckStats(deckStatsBulk: UnorderedBulkOperation, deck: string, hash: string, battleDate: Date,  battleType: BattleType,
                           arenaId: number, challengeId: number, gameModeId: number, draws: number, losses: number, wins: number,
                           threeCrownWins: number): void {
    const singlePlayerDeck: boolean = deck.split(',').length === 8 ? true : false;
    const filter: {} = { hash };
    const updateDoc: {} = {
      $set: { deck, date: battleDate, battleType, arenaId, challengeId, gameModeId, singlePlayerDeck },
      $inc: { draws, losses, wins, threeCrownWins, totalGames: 1 }
    };

    deckStatsBulk.find(filter).upsert().updateOne(updateDoc);
  }
}

/**
 * Calculates a unique hashstring for the given combination of deck and battle information
 * @param deck The team or opponent deckstring to be inserted
 * @param log The log which carries meta information such as battleType / challengeId
 */
function calculateHashString(deck: string, log: IPlayerBattleLog): string {
  const battleType: BattleType = log.type;
  const challengeId: number = log.challengeId != null ? log.challengeId : undefined;
  const battleTime: Moment = moment(log.battleTime);
  const battleDate: Date = battleTime.utc().startOf('week').toDate();
  const gameModeId: number = log.gameMode.id;

  let hashString: string = deck + log.type + gameModeId + battleDate.toISOString();

  // Ladder decks shall be differntiate by arena
  if (battleType === BattleType.PvP) {
    hashString += log.arena.id;
  }
  // Add challengeId into hashstring because for instance double elixir challenge can't be compared with a common challene
  if (challengeId != null) {
    hashString += challengeId;
  }

  return MD5(hashString).toString();
}

export interface IPlayersBattlelogCassandra {
  playerTag: string;
  gameType: BattleType;
  battleTime: Date;
  data: IPlayerBattleLog;
}
