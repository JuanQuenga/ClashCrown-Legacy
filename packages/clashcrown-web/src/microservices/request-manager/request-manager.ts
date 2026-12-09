import { Channel, connect, Connection, Message, Options, Replies } from 'amqplib';
import * as Bluebird from 'bluebird';
import * as Redis from 'ioredis';
import * as moment from 'moment';
import { QueryFindOneAndUpdateOptions } from 'mongoose';
import { ModelFindOneAndUpdateOptions, Query } from 'mongoose';
import * as uuid from 'uuid/v4';
import { IClanLeaderboard,
  IClanProfile,
  ILocations,
  IPlayerBattleLog,
  IPlayerLeaderboard,
  IPlayerProfile,
  IUpcomingChest,
  IUpcomingChests} from 'wrap-royale';
import { ApiRoutes,
  IDispatchObject,
  IJobInfo,
  IRabbitMQResponse,
  Rejecter,
  Resolver } from '../../common/types';
import { redis } from '../../config/redis';
import { logger } from '../../config/winston';
import { APIHelper } from '../../helpers/api';
import { ClanProfile,
  IClanProfileModel } from '../../models/clan-profile-model';
import { CRBattleLogModel } from '../../models/cr-battle-log';
import { IPlayerProfileModel,
  PlayerProfile } from '../../models/player-profile-model';
import { HistoricalDataHelper } from './helpers/historical-data-helper';

/**
 * Receives jobs from the Job Queue and schedules requests for the RequestWorker which
 * actually send API requests. This class is the connector between all services and the
 * request workers. It also inserts requests into the Database.
 */
export class RequestManager {
  public jobChannel: Channel;
  public apiChannel: Channel;
  public connection: Connection;
  public rabbitHost: string;
  public rabbitUsername: string;
  public rabbitPassword: string;
  public redisUrl: string;
  public redisClient: Redis.Redis;
  public jobCounter: number = 0;
  public concurrency: number;

  public readonly apiQueueName: string = 'api';
  public readonly jobQueueName: string = 'jobs';

  private apiPromiseMap: Map<string, IDispatchObject> = new Map<string, IDispatchObject>();
  private readonly directReplyQueueName: string = 'amq.rabbitmq.reply-to';

  constructor(rabbitUsername: string, rabbitPassword: string, rabbitHost: string, redisUrl: string, concurrency: number) {
    this.rabbitHost = rabbitHost;
    this.rabbitUsername = rabbitUsername;
    this.rabbitPassword = rabbitPassword;
    this.redisUrl = redisUrl;
    this.concurrency = concurrency;
  }

  /**
   * Initialization
   */
  public async connect(): Promise<void> {
    try {
      // Create redis client
      this.redisClient = new Redis(process.env.REDIS_URL);
      const connectionObject: Options.Connect = {
        protocol: 'amqp',
        hostname: this.rabbitHost,
        port: 5672,
        username: this.rabbitUsername,
        password: this.rabbitPassword
      };
      this.connection = await connect(connectionObject);
      this.jobChannel = await this.connection.createChannel();

      // Create channels
      this.apiChannel = await this.connection.createChannel();
      const p1: Bluebird<Replies.AssertQueue> = this.apiChannel.assertQueue(this.directReplyQueueName, {
        durable: true,
        maxPriority: 9
      });
      const p2: Bluebird<Replies.AssertQueue> = this.jobChannel.assertQueue(this.jobQueueName, { durable: true, maxPriority: 9 });
      await Bluebird.all([p1, p2]);

      // Start listening for rpc responses from request workers
      this.apiChannel.prefetch(this.concurrency, false);
      this.apiChannel.consume(this.directReplyQueueName, this.receiveApiResponse, { noAck: true });

      // Start listening for new jobs from the Job queue
      this.jobChannel.prefetch(this.concurrency, false);
      this.jobChannel.consume(this.jobQueueName, this.receiveJob, { noAck: false });
    } catch (err) {
      throw(err);
    }
  }

  /**
   * Resolves the promise for the dispatched API request once we received an
   * answer with a correlation Id which is present in our Map
   */
  private receiveApiResponse = (msg: Message): void => {
    const id: string = msg.properties.correlationId;

    // Check if we have a waiting promise, if so then resolve it with the response content
    if (this.apiPromiseMap.has(id)) {
      const dispatchObj: IDispatchObject = this.apiPromiseMap.get(id);
      this.apiPromiseMap.delete(id);

      // Promise possibly has been rejected already (timeout)

      // Check if response is an error
      const messageContent: string = msg.content.toString();
      const response: IRabbitMQResponse = JSON.parse(messageContent);
      if (response.exception) {
        const err: Error = JSON.parse(response.error);
        dispatchObj.promiseReject(new Error(err.message));
      } else {
        dispatchObj.promiseResolve(messageContent);
      }
    }
  }

  /**
   *
   * @param apiRoute What API route shall be used
   * @param apiParams With what params (e. g. '#2pp')
   * @param priority A priority between 0 and 9. Larger numbers indicate higher priority
   */
  private async dispatchApiRequest(apiRoute: ApiRoutes, apiParams: object, priority: number): Promise<string> {
    const correlationId: string = uuid();
    let promise: Promise<string>;

    // Bind resolving/rejecting object to the returned promise
    // It will be resolved in receiveApiResponse
    let resolver: Resolver;
    let rejecter: Rejecter;
    // tslint:disable-next-line:promise-must-complete
    promise = new Promise<string>((resolve: Resolver, reject: Rejecter): void => {
      resolver = resolve;
      rejecter = reject;
    });

    const dispatchObj: IDispatchObject = {
      promiseResolve: resolver,
      promiseReject: rejecter
    };
    this.apiPromiseMap.set(correlationId, dispatchObj);

    // Send request to rabbit's API queue
    const message: IJobInfo = { apiRoute, apiParams };
    this.apiChannel.sendToQueue(
      this.apiQueueName,
      Buffer.from(JSON.stringify(message)),
      { correlationId, replyTo: this.directReplyQueueName, priority }
    );

    return await promise;
  }

  /**
   * 1. Add job to promiseJobMap
   * 2. Execute job (request api ressource)
   * 3. Pass the API response to the message's direct reply to channel
   */
  private receiveJob = async (msg: Message): Promise<void> => {
    this.jobCounter += 1;
    const jobInfo: IJobInfo = JSON.parse(msg.content.toString());
    const route: ApiRoutes = <ApiRoutes>jobInfo.apiRoute;
    // tslint:disable-next-line:no-any
    const params: any = jobInfo.apiParams;
    const priority: number = msg.properties.priority;

    let response: string = '';
    try {
      switch (route) {
        case ApiRoutes.FullPlayerProfile: {
          response = await this.requestFullPlayerProfile(params, priority);
          break;
        }

        case ApiRoutes.PlayerProfile: {
          response = await this.requestPlayerProfile(route, params, priority);
          break;
        }

        case ApiRoutes.PlayerRankingsByLocation: {
          response = await this.requestPlayerRankingsByLocation(route, params, priority);
          break;
        }

        case ApiRoutes.PlayersBattleLogs: {
          response = await this.requestPlayersBattlelogs(route, params, priority);
          break;
        }

        case ApiRoutes.PlayersUpcomingChests: {
          response = await this.requestPlayersUpcomingChests(route, params, priority);
          break;
        }

        case ApiRoutes.ClanProfile: {
          response = await this.requestClanProfile(route, params, priority);
          break;
        }

        case ApiRoutes.ClanRankingsByLocation: {
          response = await this.requestClanRankingsByLocation(route, params, priority);
          break;
        }

        case ApiRoutes.Locations: {
          response = await this.requestLocations(route, params, priority);
          break;
        }

        default: {
          const errorMessage: string = `Unknown api route: ${msg.content.toString()}`;
          logger.error(errorMessage);
          const error: Error = new Error(errorMessage);
          throw(error);
        }
      }
    } catch (err) {
      logger.warn(`Exception while processing job in request manager on route '${route}': ${err.message} for params: `, params);
      const exceptionResponse: IRabbitMQResponse = {
        exception: true,
        error: JSON.stringify(err, Object.getOwnPropertyNames(err))
      };
      response = JSON.stringify(exceptionResponse);
    }
    this.jobCounter -= 1;
    this.jobChannel.sendToQueue(
      msg.properties.replyTo,
      Buffer.from(response),
      { correlationId: msg.properties.correlationId }
    );
    this.jobChannel.ack(msg);
  }

  /**
   * Requests a player's upcoming chests, battle logs and profiles to upsert a complete
   * full playerprofile into the Database.
   * @param params Object which contains playerTag.
   * @param priority A priority between 0 and 9. Larger numbers indicate higher priority.
   */
  private async requestFullPlayerProfile(params: { playerTag: string }, priority: number): Promise<string> {
    const promiseArray: Promise<string | {}>[] = [];
    promiseArray.push(this.dispatchApiRequest(ApiRoutes.PlayerProfile, params, priority));
    promiseArray.push(this.requestPlayersBattlelogs(ApiRoutes.PlayersBattleLogs, params, priority));
    promiseArray.push(this.dispatchApiRequest(ApiRoutes.PlayersUpcomingChests, params, priority));
    const p1: Bluebird<IPlayerProfileModel> = <Bluebird<IPlayerProfileModel>>PlayerProfile.findOne({ tag: params.playerTag }).lean().exec();
    promiseArray.push(Promise.resolve(p1));

    const values: (string | {})[] = await Promise.all(promiseArray);
    const profile: IPlayerProfile = JSON.parse(<string>values[0]);
    const logs: IPlayerBattleLog[] = JSON.parse(<string>values[1]);
    const chests: IUpcomingChests = JSON.parse(<string>values[2]);
    const upcomingChestsItems: IUpcomingChest[] = chests.items;
    const dbProfile: IPlayerProfileModel = <IPlayerProfileModel>values[3];

    // Add data like monitor frequency, account id and card ids and upsert into MongoDB
    const document: {} = {
      // Reset properties in case they were set before, but now should be null intentionally (e. g. player left a clan)
      clan: null,
      leagueStatistics: null,
      ...profile,
      battleLogMonitorFrequency: APIHelper.determineMonitorFrequency(logs),
      battleLogUpdatedAt: new Date(),
      profileRefreshedAt: new Date(),
      upcomingChests: upcomingChestsItems,
      historical: HistoricalDataHelper.createHistoricalPlayerData(dbProfile, profile)
    };

    // We don't want to store empty profiles, hence just return the document.
    if (profile.expLevel <= 2 && profile.name.length === 0) {
      return JSON.stringify(document);
    }

    const filter: {} = { tag: profile.tag };
    const queryOptions: ModelFindOneAndUpdateOptions = { runValidators: true, upsert: true, new: true, setDefaultsOnInsert: true };
    const response: IPlayerProfileModel = await PlayerProfile.findOneAndUpdate(filter, document, queryOptions).exec();

    return JSON.stringify(response);
  }

  /**
   * Requests a playerprofile (only the profile itself) and upserts it into MongoDB
   * @param route Api route
   * @param params Contains playerTag
   * @param priority A priority between 0 and 9. Larger numbers indicate higher priority.
   */
  private async requestPlayerProfile(route: ApiRoutes, params: { playerTag: string; }, priority: number): Promise<string> {
    const p1: Bluebird<IPlayerProfileModel> = <Bluebird<IPlayerProfileModel>>PlayerProfile.findOne({ tag: params.playerTag }).lean().exec();
    const p2: Promise<string> = this.dispatchApiRequest(route, params, priority);
    const [dbProfile, response] = await Promise.all([p1, p2]);
    const playerProfile: IPlayerProfile = <IPlayerProfile>JSON.parse(response);

    // Update document in case a profile does already exist
    const filter: {} = { tag: playerProfile.tag };
    const queryOptions: ModelFindOneAndUpdateOptions = { runValidators: true, upsert: true, setDefaultsOnInsert: true };

    // Filter new players who never played nor created a playername
    if (playerProfile.expLevel <= 2 && playerProfile.name.length === 0) {
      return response;
    }
    const document: {} = {
      ...playerProfile,
      profileRefreshedAt: new Date(),
      historical: HistoricalDataHelper.createHistoricalPlayerData(dbProfile, playerProfile)
    };
    await PlayerProfile.findOneAndUpdate(filter, document, queryOptions).lean().exec();

    return response;
  }

  /**
   * Requests a player's battle logs
   * @param route Api route
   * @param params Contains playerTag
   * @param priority A priority between 0 and 9. Larger numbers indicate higher priority.
   */
  private async requestPlayersBattlelogs(route: ApiRoutes, params: { playerTag: string }, priority: number): Promise<string> {
    const playerTag: string = params.playerTag;
    const response: string = await this.dispatchApiRequest(route, params, priority);
    const battleLogs: IPlayerBattleLog[] = JSON.parse(response);

    // Insert battlelogs and stats into Cassandra and MongoDB
    const p1: Promise<void> = CRBattleLogModel.upsertBattleLogs(battleLogs, playerTag);

    // Update playerprofile in MongoDB
    const filter: {} = { tag: playerTag };
    const document: {} = {
      battleLogMonitorFrequency: APIHelper.determineMonitorFrequency(battleLogs),
      battleLogUpdatedAt: new Date()
    };
    const p2: Query<{}> = PlayerProfile.findOneAndUpdate(filter, document).lean();
    await Promise.all([p1, p2]);

    return response;
  }

  private async requestPlayersUpcomingChests(route: ApiRoutes, params: { playerTag: string }, priority: number): Promise<string> {
    const response: string = await this.dispatchApiRequest(route, params, priority);
    const chests: IUpcomingChests = JSON.parse(response);
    const upcomingChests: IUpcomingChest[] = chests.items;

    // Update document in case a profile does already exist
    const filter: {} = { tag: params.playerTag };
    const document: {} = { upcomingChests };
    const queryOptions: QueryFindOneAndUpdateOptions = { runValidators: true, setDefaultsOnInsert: true  };
    await PlayerProfile.findOneAndUpdate(filter, document, queryOptions).lean().exec();

    return response;
  }

  /**
   * Requests the clans's leaderboard in a specific location and upserts the result
   * into Redis.
   * @param route Api route
   * @param params Contains locationId
   * @param priority A priority between 0 and 9. Larger numbers indicate higher priority.
   */
  private async requestClanRankingsByLocation(route: ApiRoutes, params: { locationId: string }, priority: number): Promise<string> {
    const locationId: string = params.locationId;
    const response: string = await this.dispatchApiRequest(route, params, priority);
    const rankings: IClanLeaderboard = JSON.parse(response);

    // Upsert into Redis
    await redis.setClanRankingsByLocation(locationId, rankings);

    return response;
  }

  /**
   * Requests the player's leaderboard in a specific location and upserts the result
   * into Redis.
   * @param route Api route
   * @param params Contains locationId
   * @param priority A priority between 0 and 9. Larger numbers indicate higher priority.
   */
  private async requestPlayerRankingsByLocation(route: ApiRoutes, params: { locationId: string }, priority: number): Promise<string> {
    const locationId: string = params.locationId;
    const response: string = await this.dispatchApiRequest(route, params, priority);
    const rankings: IPlayerLeaderboard = JSON.parse(response);

    // Upsert into Redis
    await redis.setPlayerRankingsByLocation(locationId, rankings);

    return response;
  }

  private async requestClanProfile(route: ApiRoutes, params: { clanTag: string; }, priority: number): Promise<string> {
    const p1: Promise<string> = this.dispatchApiRequest(route, params, priority);
    const p2: Bluebird<IClanProfileModel> = <Bluebird<IClanProfileModel>>ClanProfile.findOne({ tag: params.clanTag }).lean().exec();
    const [apiResponse, dbProfile] = await Promise.all([p1, p2]);
    const clanProfile: IClanProfile = <IClanProfile>JSON.parse(apiResponse);
    const document: {} = {
      ...clanProfile,
      profileRefreshedAt: moment().utc().toDate(),
      historical: HistoricalDataHelper.createHistoricalClanData(dbProfile, clanProfile)
    };

    const filter: {} = { tag: clanProfile.tag };
    // runValidators incredibly slow, not sure why (probably because of clanmembers). Doesn't reliably run with 100 requests / second
    const queryOptions: QueryFindOneAndUpdateOptions = { runValidators: false, upsert: true, new: true, setDefaultsOnInsert: true };
    const response: IClanProfileModel = await ClanProfile.findOneAndUpdate(filter, document, queryOptions).exec();

    return JSON.stringify(response);
  }

  /**
   * Requests all available leaderboard locations and upserts the result
   * into Redis.
   * @param route Api route
   * @param params Empty
   * @param priority A priority between 0 and 9. Larger numbers indicate higher priority.
   */
  private async requestLocations(route: ApiRoutes, params: {}, priority: number): Promise<string> {
    const response: string = await this.dispatchApiRequest(route, params, priority);
    const locations: ILocations = JSON.parse(response);

    // Upsert into Redis
    await redis.setLocations(locations);

    return response;
  }
}
