import * as moment from 'moment';
import { IClanProfile, IPlayerProfile } from 'wrap-royale';
import { IHistoricalTrophies } from '../../../common/types';
import { IClanProfileHistorical, IClanProfileModel } from '../../../models/clan-profile-model';
import { IPlayerProfileHistorical, IPlayerProfileModel } from '../../../models/player-profile-model';

/**
 * Helper module for aggregating historical data of players and clans
 */
export module HistoricalDataHelper {
  /**
   * Creates the JSON object with all historical data for clans.
   * @param dbProfile The clan profile stored in the database.
   * @param newProfile The profile we got just returned from the API.
   */
  export function createHistoricalClanData(dbProfile: IClanProfileModel, newProfile: IClanProfile): IClanProfileHistorical {
    return {
      trophies: createHistoricalClanTrophies(dbProfile, newProfile)
    };
  }

  /**
   * General approach is to save data in a rolling array. That means you have an array of a predefined size (e. g. past 14 days).
   * When you want to store the 15th days' data you need to remove the very first day, so that the arraysize remains 14 days.
   *
   * @param dbProfile The player profile stored in the database.
   * @param newProfile The profile we got just returned from the API.
   */
  function createHistoricalClanTrophies(dbProfile: IClanProfileModel, newProfile: IClanProfile): IHistoricalTrophies[] {
    let historicalTrophies: IHistoricalTrophies[] = [];
    const maxNumberOfSnapshots: number = 30;
    const today: moment.Moment = moment().utc().startOf('day');
    const todayTrophies: IHistoricalTrophies = {
      day: today.toDate(),
      trophies: newProfile.clanScore
    };

    // If dbProfile had historical trophies stored
    if (dbProfile != null && dbProfile.historical != null && dbProfile.historical.trophies != null &&
        dbProfile.historical.trophies.length > 0) {
      historicalTrophies = dbProfile.historical.trophies;
      const latestSnapshot: moment.Moment = moment(historicalTrophies[0].day);

      // If we need a trophy snapshot for today, prepend it to the object array.
      if (latestSnapshot.isBefore(today)) {
        historicalTrophies.unshift(todayTrophies);
      }

      // Remove last element from array if there are too many snapshots
      if (historicalTrophies.length > maxNumberOfSnapshots) {
        historicalTrophies.pop();
      }
    } else {
      // DbProfile not existent or has no historical trophy entries yet.
      historicalTrophies.unshift(todayTrophies);
    }

    return historicalTrophies;
  }

  /**
   * Creates the JSON object with all historical data for players.
   * @param dbProfile The player profile stored in the database.
   * @param newProfile The profile we got just returned from the API.
   */
  export function createHistoricalPlayerData(dbProfile: IPlayerProfileModel, newProfile: IPlayerProfile): IPlayerProfileHistorical {
    return {
      trophies: createHistoricalPlayerTrophies(dbProfile, newProfile)
    };
  }

  /**
   * General approach is to save data in a rolling array. That means you have an array of a predefined size (e. g. past 14 days).
   * When you want to store the 15th days' data you need to remove the very first day, so that the arraysize remains 14 days.
   *
   * @param dbProfile The player profile stored in the database.
   * @param newProfile The profile we got just returned from the API.
   */
  function createHistoricalPlayerTrophies(dbProfile: IPlayerProfileModel, newProfile: IPlayerProfile): IHistoricalTrophies[] {
    let historicalTrophies: IHistoricalTrophies[] = [];
    const maxNumberOfSnapshots: number = 30;
    const today: moment.Moment = moment().utc().startOf('day');
    const todayTrophies: IHistoricalTrophies = {
      day: today.toDate(),
      trophies: newProfile.trophies
    };

    // If dbProfile had historical trophies stored
    if (dbProfile != null && dbProfile.historical != null && dbProfile.historical.trophies != null &&
        dbProfile.historical.trophies.length > 0) {
      historicalTrophies = dbProfile.historical.trophies;
      const latestSnapshot: moment.Moment = moment(historicalTrophies[0].day);

      // If we need a trophy snapshot for today, prepend it to the object array.
      if (latestSnapshot.isBefore(today)) {
        historicalTrophies.unshift(todayTrophies);
      }

      // Remove last element from array if there are too many snapshots
      if (historicalTrophies.length > maxNumberOfSnapshots) {
        historicalTrophies.pop();
      }
    } else {
      // DbProfile not existent or has no historical trophy entries yet.
      historicalTrophies.push(todayTrophies);
    }

    return historicalTrophies;
  }
}
