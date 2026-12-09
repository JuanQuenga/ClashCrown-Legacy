import * as Bluebird from 'bluebird';
import * as commaNumber from 'comma-number';
import * as Moment from 'moment';
import * as momentRange from 'moment-range';
import { QueryCursor } from 'mongoose';
import * as v8 from 'v8';
import { BattleType, IPlayerProfile, PlayerBattleLog } from 'wrap-royale';
import { IRandomFact } from '../../common/types';
import { mongooseConnect } from '../../config/mongodb';
import { redis } from '../../config/redis';
import { logger } from '../../config/winston';
import {  } from '../../helpers/pre-processor';
import { CRBattleLogModel } from '../../models/cr-battle-log';
import { DeckOfTheDay } from '../../models/deck-of-the-day';
import { IPlayerProfileModel, PlayerProfile } from '../../models/player-profile-model';
import { PopularDecks } from './popular-decks';

process.on('uncaughtException', (exception: Error) => {
  logger.error('[Data-Aggregation] Process has crashed: ', exception);
});

/**
 * Print process meta information
 */
const heapSizeBytes: number = v8.getHeapStatistics().total_available_size;
const totalHeapSizeInGB: string = (heapSizeBytes / 1024 / 1024 / 1024).toFixed(2);
logger.info(`Instance started with ${totalHeapSizeInGB} GB total heap size`);

const minute: number = 60 * 1000;
const moment:  momentRange.MomentRangeExtends & Moment.Moment = momentRange.extendMoment(Moment);

mongooseConnect
  .then(async () => {
    await PopularDecks.upsertDeckStatistics();
    setInterval(PopularDecks.upsertDeckStatistics, 3 * 60 * minute);

    await Bluebird.resolve(dateOffsetCalculations()).reflect();
    setInterval(dateOffsetCalculations, 3 * 60 * minute);

    await Bluebird.resolve(getDeckOfTheDay()).reflect();
    setInterval(getDeckOfTheDay, 3 * 60 * minute);

    await Bluebird.resolve(playerBasedStats()).reflect();
    setInterval(playerBasedStats, 4 * 60 * minute);
  });

/**
 * How long ago has Clash Royale been released?
 */
let dateOffsetCalculationsRunning: boolean = false;
async function dateOffsetCalculations(): Promise<void> {
  // Set function lock
  const modPrefix: string = '[Date Offset Calculation]';
  if (dateOffsetCalculationsRunning) {
    logger.debug(`${modPrefix} Module is still running, gonna retry later.`);

    return Promise.resolve();
  }
  dateOffsetCalculationsRunning = true;
  const factId: string = 'clashRoyaleRelease';

  const softLaunchIos: Date = new Date(2016, 0, 4); // 4 Jan 2016
  const softLaunchIosAgo: string = moment(softLaunchIos).fromNow();

  // const softLaunchAndroid: Date = new Date(2016, 1, 16); // 16 Feb 2016
  // const softLaunchAndroidDaysLater: number = moment(softLaunchAndroid).diff(moment(softLaunchIos), 'days');

  const globalRelease: Date = new Date(2016, 2, 2); // 2 March 2016
  const globalReleaseLater: number = moment(globalRelease).diff(moment(softLaunchIos), 'days');

  const message: string = `Clash Royale has been soft launched in 9 countries on the iOS platform on Jan 4th, 2016 (${softLaunchIosAgo}).` +
    ` Eventually the game has been globally released ${globalReleaseLater} days after the initial soft launch on March 2nd, 2016.`;
  const fact: IRandomFact = {
    id: factId,
    title: 'Clash Royale Release',
    message
  };

  await upsertFactIntoRedis(fact);
  dateOffsetCalculationsRunning = false;
}

let playerBasedStatsRunning: boolean = false;
async function playerBasedStats(): Promise<void> {
  // Set function lock
  const modPrefix: string = '[Player Based Stats]';
  if (playerBasedStatsRunning) {
    logger.debug(`${modPrefix} Module is still running, gonna retry later.`);

    return Promise.resolve();
  }
  playerBasedStatsRunning = true;

  logger.info(`${modPrefix} Starting to iterate over all players in database`);

  const filter: {} = {};
  const projection: {} = { name: 1,
    tag: 1,
    expLevel: 1,
    challengeMaxWins: 1,
    totalDonations: 1,
    clan: 1
  };
  try {
    const playerCursor: QueryCursor<IPlayerProfileModel> = PlayerProfile.find(filter, projection).lean().cursor();

    const playersByExpLevel: {} = {};
    const playersByChallengeMaxWins: {} = {};

    // How many cards have all players donated together
    let allPlayersDonatedCards: number = 0;
    // How many players we've already checked
    let playersEvaluated: number = 0;

    let highestDonation: number = -1;
    const highestDonationUser: { name: string; tag: string } = { name: '', tag: '' };
    let playersInClan: number = 0;

    await playerCursor.eachAsync(
      (profile: IPlayerProfile) => {
        const exp: number = profile.expLevel;
        playersByExpLevel[exp] ? playersByExpLevel[exp] += 1 : playersByExpLevel[exp] = 1;

        const maxWinKey: number = profile.challengeMaxWins;
        playersByChallengeMaxWins[maxWinKey] ? playersByChallengeMaxWins[maxWinKey] += 1 : playersByChallengeMaxWins[maxWinKey] = 1;

        // Total donations stats
        allPlayersDonatedCards += profile.totalDonations;
        playersEvaluated += 1;

        if (profile.totalDonations > highestDonation) {
          highestDonation = profile.totalDonations;
          highestDonationUser.name = profile.name;
          highestDonationUser.tag = profile.tag;
        }

        if (profile.clan) { playersInClan += 1; }
      },
      { parallel: 300 }
    );

    logger.info('Finished crawling players database, going to upsert relating facts.');

    await maxWinsInChallenges(playersByChallengeMaxWins);
    await totalDonations(allPlayersDonatedCards, playersEvaluated, highestDonation, highestDonationUser);
    await playersWithClan(playersEvaluated, playersInClan);
  } catch (err) {
    logger.error(`${modPrefix} Error while collecting player based stats: `, err);
  } finally {
    playerBasedStatsRunning = false;
  }
}

/**
 * Upserts the fact how many players play in a clan (percentaged and absolute)
 * @param totalPlayers Total players in our database
 * @param playersInClan Amount of players having a clan
 */
async function playersWithClan(totalPlayers: number, playersInClan: number): Promise<void> {
  const factId: string = 'playersInClan';
  const percentaged: number = (playersInClan / totalPlayers) * 100;
  const percentagedPretty: string = percentaged.toFixed(2);
  const message: string = `Out of ${commaNumber(totalPlayers)} players, only ${percentagedPretty}% of them are in a` +
  ` clan. That's ${commaNumber(playersInClan)} players battling with clan mates on their side.`;

  const fact: IRandomFact = {
    id: factId,
    title: 'Players with clan',
    message
  };

  await upsertFactIntoRedis(fact);
}

/**
 * Upserts a fact about the average totalDonations per user and who has the most
 * total Donations in Clash Royale.
 * @param totalDonatedCards Total donations of all players together
 * @param playersEvaluated Number of players evaluated
 * @param highestDonation Highest total Donations made by a player
 * @param highestDonationUser The player who did the highest total donations
 */
async function totalDonations(totalDonatedCards: number, playersEvaluated: number, highestDonation: number,
                              highestDonationUser: { name: string; tag: string }): Promise<void> {
  const factId: string = 'totalDonations';
  const average: number = Math.round(totalDonatedCards / playersEvaluated);
  const message: string = `On average, players have donated ${commaNumber(average)} cards. Though with ${commaNumber(highestDonation)}` +
  ` total cards donated, no one is more generous than '${highestDonationUser.name}'` +
  ` (#${highestDonationUser.tag})!`;

  const fact: IRandomFact = {
    id: factId,
    title: 'Card donations',
    message
  };

  await upsertFactIntoRedis(fact);
}

/**
 * Percentage of players in our database who reached 20 wins & 12 or more wins
 */
async function maxWinsInChallenges(playersByChallengeMaxWins: {}): Promise<void> {
  const factId: string = 'maxWinsInChallenge';
  const totalProfiles: number = <number>Object.values(playersByChallengeMaxWins).reduce((a: number, b: number) => a + b);
  const twentyWinsPercentaged: number = playersByChallengeMaxWins[20] / totalProfiles;
  const twentyWinsReachedPercentage: string = (twentyWinsPercentaged * 100).toFixed(2);
  const moreThanTwelveWinsTotal: number = <number>Object.values(playersByChallengeMaxWins)
    .reduce((a: number, b: number, index: number) => index >= 12 ? a + b : 0);
  const moreThanTwelveWinsPercentage: string = ((moreThanTwelveWinsTotal / totalProfiles) * 100).toFixed(2);

  const message: string = `Did you know that only ${twentyWinsReachedPercentage}% of all players have ever` +
  ` reached 20 wins? How about that ${moreThanTwelveWinsPercentage}% of all players have reached 12 wins or more?`;
  const fact: IRandomFact = {
    id: factId,
    title: 'Challenge wins',
    message
  };

  await upsertFactIntoRedis(fact);
}

/**
 * Checks the curent day's battle logs and tries to figure out a deck of the day by giving
 * +1 for winning decks and -1 for losing Decks. Only checks players who ever achieved 20 challenge wins.
 */
let getDeckOfTheDayRunning: boolean = false;
// tslint:disable-next-line:max-func-body-length
async function getDeckOfTheDay(): Promise<void> {
  // Set function lock
  const modPrefix: string = '[Deck of the day]';
  if (getDeckOfTheDayRunning) {
    logger.debug(`${modPrefix} Module is still running, gonna retry later.`);

    return Promise.resolve();
  }
  getDeckOfTheDayRunning = true;

  logger.info(`${modPrefix} Starting to find deck of the day`);
  const filter: {} = { challengeMaxWins: 20 };
  const projection: {} = { tag: 1 };
  const profileCursor: QueryCursor<IPlayerProfileModel> = PlayerProfile.find(filter, projection).lean().cursor();
  const topPlayersTags: string[] = [];

  try {
    await profileCursor.eachAsync(
      (profile: IPlayerProfileModel) => {
        topPlayersTags.push(profile.tag);
      },
      { parallel: 50 }
    );

    const startDate: Date = moment().utc().startOf('day').toDate();
    const deckStats: { [deck: string]: IDeckOfTheDayStats } = {};
    await Bluebird.map(
      topPlayersTags,
      async (tag: string) => {
        const logs: PlayerBattleLog[] = await CRBattleLogModel.getPlayersBattleLogs(tag, startDate);
        for (const log of logs) {
          // Ignore all matches which are neither a challenge or ladder game
          if (log.battleType !== BattleType.Challenge && log.battleType !== BattleType.PvP) { continue; }
          const teamDeckString: string = log.getTeamDeckString();
          const opponentDeckString: string = log.getOpponentDeckString();

          // If not existent yet, create an object
          let teamDeck: IDeckOfTheDayStats = deckStats[teamDeckString];
          let opponentDeck: IDeckOfTheDayStats = deckStats[opponentDeckString];
          const initObject: IDeckOfTheDayStats = {
            gamesTracked: 0,
            totalCrowns: 0,
            wins: 0,
            losses: 0,
            dayFormatted: moment().utc().startOf('day').format('DD MMM YYYY')
          };

          if (teamDeck == null) {
            teamDeck = {...{}, ...initObject};
          }
          if (opponentDeck == null) {
            opponentDeck = {...{}, ...initObject};
          }

          const teamCrowns: number = log.team[0].crowns;
          const opponentCrowns: number = log.opponent[0].crowns;
          teamDeck.gamesTracked += 1;
          opponentDeck.gamesTracked += 1;
          teamDeck.totalCrowns += teamCrowns;
          opponentDeck.totalCrowns += opponentCrowns;

          // Teamdeck won
          if (teamCrowns > opponentCrowns) {
            teamDeck.wins += 1;
            opponentDeck.losses += 1;
          }
          // Opponent deck won
          if (opponentCrowns > teamCrowns) {
            opponentDeck.wins += 1;
            teamDeck.losses += 1;
          }

          deckStats[teamDeckString] = teamDeck;
          deckStats[opponentDeckString] = opponentDeck;
        }
      },
      { concurrency: 50 }
    );

    // Find the deck with the most upvotes
    let bestDeck: IDeckOfTheDayStats;
    let bestDeckCombination: string;
    let highestDeckRating: number = 0;
    Object.keys(deckStats).forEach(
      (key: string) => {
        const stats: IDeckOfTheDayStats = deckStats[key];
        const rating: number = stats.wins - stats.losses;
        if (rating > highestDeckRating) {
          bestDeck = stats;
          bestDeckCombination = key;
          highestDeckRating = rating;
        }
      },
      deckStats
    );
    logger.info(`Best deck has a rating of ${highestDeckRating}`);

    // Only store deck if it has a higher rating than 30
    if (highestDeckRating > 30) {
      const dotdFilter: {} = { day: moment().utc().startOf('day').toDate() };
      const updateDoc: {} = { ...bestDeck, deck: bestDeckCombination };
      await DeckOfTheDay.findOneAndUpdate(dotdFilter, updateDoc, { upsert: true, runValidators: true });
      logger.info('Upserted the deck of the day!');
    } else {
      logger.info('Didn\'t find a deck with a rating higher than 30, hence no deck has been saved into redis.');
    }
    logger.info('Finished looking for the deck of the day!');
  } catch (err) {
    logger.error(err);
  } finally {
    getDeckOfTheDayRunning = false;
  }

}

async function upsertFactIntoRedis(fact: IRandomFact): Promise<void> {
  try {
    await redis.setFact(fact);
    logger.info(`Successfuly set the ${fact.id} message`);
  } catch (err) {
    logger.error(err);
  }
}

interface IDeckOfTheDayStats {
  gamesTracked: number;
  totalCrowns: number;
  wins: number;
  losses: number;
  dayFormatted: string;
}
