import { RequestScheduler } from '../../api/request-scheduler';
import { mongooseConnect } from '../../config/mongodb';
import { BruteForce } from './brute-force';

/**
 * Setup service to fill an empty database with players and clans
 */

let scheduler: RequestScheduler;
mongooseConnect
  .then(async () => {
    scheduler = await RequestScheduler.INITIALIZE();

    const bruteForce: BruteForce = new BruteForce(scheduler);
    await bruteForce.bruteforcePlayers(42);
  });
