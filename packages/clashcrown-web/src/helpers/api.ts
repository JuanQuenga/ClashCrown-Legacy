/**
 * Helper methods related to the Clash Royale API
 */
import * as moment from 'moment';
import { Moment } from 'moment';
import { IPlayerBattleLog } from 'wrap-royale';

export module APIHelper {
  const frequencies: number[] = [12, 24, 48, 72, 504, 336, 2160, 8760];
  // const logPrefix: string = '[API-Helper]';

  /**
   * Determines the right monitor frequency based on a player's battlelogs
   *
   * @param {Array} battleLog A player's battlelogs
   * @returns {number} Recommended scanfrequency in hours
   */
  export function determineMonitorFrequency(battleLog: IPlayerBattleLog[]): number {
    // If Supercell doesn't store any battlelogs it's a very inactive player!
    if (!battleLog || !battleLog[0]) {
      // logger.error(`${this.logPrefix} Battlelog was undefined or had no elements!`)
      return -1;
    }
    const lastBattleTime: Moment = moment(battleLog[0].battleTime);
    const dateDiff: number = moment().diff(lastBattleTime, 'hours');

    return getClosestNumber(dateDiff, frequencies);
  }

  /**
   * Finds the closest number for a source number in a given number array
   *
   * @param num Source number
   * @param arr Array of possible numbers
   */
  export function getClosestNumber(num: number, arr: number[]): number {
    let mid: number;
    let lo: number = 0;
    let hi: number = arr.length - 1;
    while (hi - lo > 1) {
      mid = Math.floor((lo + hi) / 2);
      if (arr[mid] < num) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    if (num - arr[lo] <= arr[hi] - num) {
      return arr[lo];
    }

    return arr[hi];
  }
}
