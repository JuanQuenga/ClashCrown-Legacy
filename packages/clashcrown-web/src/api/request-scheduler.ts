/**
 * Wrapper class for scheduling jobs into RabbitMQ
 */
import { Channel, connect, Connection, Message, Options, Replies } from 'amqplib';
import * as assert from 'assert';
import * as Bluebird from 'bluebird';
import { Thenable } from 'bluebird';
import * as uuid from 'uuid/v4';
import { IClanLeaderboard,
  ILocations,
  IPlayerBattleLog,
  IPlayerLeaderboard,
  IPlayerProfile,
  IUpcomingChest,
  IUpcomingChests,
  PlayerBattleLog} from 'wrap-royale';
import { ApiRoutes, IDispatchObject, IJobInfo, IRabbitMQResponse, Rejecter, Resolver } from '../common/types';
import { config } from '../config/config';
import { redis } from '../config/redis';
import { ClanProfile, IClanProfileModel } from '../models/clan-profile-model';
import { CRBattleLogModel } from '../models/cr-battle-log';
import { IPlayerProfileModel, PlayerProfile } from '../models/player-profile-model';

/**
 * Wrapper class for scheduling requests into RabbitMQ
 */
export class RequestScheduler {
  public static scheduler: RequestScheduler;
  // private readonly logPrefix: string = '[Request Scheduler]'
  private channel: Channel;
  private connection: Connection;
  private promiseMap: Map<string, IDispatchObject> = new Map<string, IDispatchObject>();
  private readonly jobQueueName: string = 'jobs';
  private readonly directReplyQueueName: string = 'amq.rabbitmq.reply-to';

  // Use CreateScheduler instead
  private constructor() {
  }

  /**
   * Use this to create a new Scheduler, it will take care of initializing, connecting, etc...
   */
  public static async INITIALIZE(): Promise<RequestScheduler> {
    assert.equal(RequestScheduler.scheduler, null, 'Creating another request scheduler, this must be a bug.');

    const schedulerLocal: RequestScheduler = new RequestScheduler();
    await schedulerLocal.init();
    RequestScheduler.scheduler = schedulerLocal;

    return schedulerLocal;
  }

  /**
   * Returns the number of jobs in the queue waiting or paused
   */
  public async getQueueLength(): Promise<number> {
    const queueInfo: Replies.AssertQueue = await this.channel.assertQueue(this.jobQueueName);

    return queueInfo.messageCount;
  }

  /**
   * Get's a playerprofile either from the local Database and if non existent requests a new one
   * from the API. It also upserts playerprofiles from the API
   *
   * @param playerTag Player's hashtag in a normalized form (no hashtag)
   * @param forceRefresh Force a fresh fetch from the API or use the cached document
   * @param priority A priority for crawling from 0 to 9 (9 is highest priority)
   * @param onlyQueue Only enqueue job. Fire and forget behaviour
   */
  public getFullPlayerProfile(playerTag: string, forceRefresh: boolean = false, priority: number = 5,
                              onlyQueue: boolean = false): Bluebird<IPlayerProfileModel> {
    const apiRoute: ApiRoutes = ApiRoutes.FullPlayerProfile;
    const apiParams: {} = { playerTag };
    if (forceRefresh) {
      return this.dispatchRequest(apiRoute, apiParams, priority, onlyQueue)
        .then((response: string) => <IPlayerProfileModel>JSON.parse(response));
    }

    const filter: {} = { tag: playerTag };

    return PlayerProfile.findOne(filter).exec().then((profile: IPlayerProfileModel) => {
      if (profile) { return profile; }

      return this.dispatchRequest(apiRoute, apiParams, priority, onlyQueue)
        .then((response: string) => <IPlayerProfileModel>JSON.parse(response));
    });
  }

  /**
   * Get's all available battle logs for a specific player.
   *
   * @param playerTag Player's hashtag in a normalized form (no hashtag)
   * @param forceRefresh Requests the latest battle logs for the player and
   * adds them to the response
   * @param priority A priority for crawling from 0 to 9 (9 is highest priority)
   * @param onlyQueue Only enqueue job. Fire and forget behaviour
   */
  public getPlayersBattleLog(playerTag: string, forceRefresh: boolean = false, priority: number = 5,
                             onlyQueue: boolean = false): Bluebird<IPlayerBattleLog[]> {
    const apiRoute: ApiRoutes = ApiRoutes.PlayersBattleLogs;
    const apiParams: {} = { playerTag };
    const promiseArray: Thenable<any>[] = []; // tslint:disable-line:no-any

    // On force refresh add the api response to the returned logs
    if (forceRefresh) {
      const p1: Bluebird<IPlayerBattleLog[]> = this.dispatchRequest(apiRoute, apiParams, priority, onlyQueue)
        .then((response: string) => <IPlayerBattleLog[]>JSON.parse(response));
      promiseArray.push(p1);
    } else {
      promiseArray.push(Bluebird.resolve());
    }

    const p2: Promise<PlayerBattleLog[]> = CRBattleLogModel.getPlayersBattleLogs(playerTag);
    promiseArray.push(p2);

    // Await both BattleLog results and merge the arrays to one so that we get BattleLogs from the Database AND Api
    return Bluebird.all(promiseArray).then((values: [IPlayerBattleLog[], PlayerBattleLog[]]) => {
      const [apiBattleLogs, dbBattleLogs] = values;

      // Add Database results to response
      let battleLogs: IPlayerBattleLog[] = [];
      const dbBattleLogsJson: IPlayerBattleLog[] = dbBattleLogs.map((x: PlayerBattleLog) => x.toJson());
      if (apiBattleLogs !== undefined && apiBattleLogs !== null) {
        battleLogs = apiBattleLogs.concat(dbBattleLogsJson);
      } else {
        battleLogs = dbBattleLogsJson;
      }

      return battleLogs;
    });
  }

  /**
   * Refreshes a player profile by firing off an API request. Difference to getPlayerProfile
   * is that it would only refresh the profile itself, not upcomingchests + battlelog
   *
   * @param playerTag Player's hashtag in a normalized form (no hashtag)
   * @param priority A priority for crawling from 0 to 9 (9 is highest priority)
   * @param onlyQueue Only enqueue job. Fire and forget behaviour
   */
  public getPlayerProfile(playerTag: string, forceRefresh: boolean = false, priority: number = 5,
                          onlyQueue: boolean = false): Bluebird<IPlayerProfile> {
    const apiRoute: ApiRoutes = ApiRoutes.PlayerProfile;
    const apiParams: {} = { playerTag };

    if (forceRefresh) {
      return this.dispatchRequest(apiRoute, apiParams, priority, onlyQueue)
        .then((response: string) => <IPlayerProfile>JSON.parse(response));
    }

    const filter: {} = { tag: playerTag };

    return PlayerProfile.findOne(filter).lean().then((profile: IPlayerProfile) => {
      if (profile) { return profile; }

      return this.dispatchRequest(apiRoute, apiParams, priority, onlyQueue)
        .then((response: string) => <IPlayerProfile>JSON.parse(response));
    });
  }

  /**
   * Get's a player's upcoming chest cycle
   *
   * @param playerTag Player's hashtag in a normalized form (no hashtag)
   * @param priority A priority for crawling from 0 to 9 (9 is highest priority)
   * @param onlyQueue Only enqueue job. Fire and forget behaviour
   */
  public getPlayersUpcomingChests(playerTag: string, forceRefresh: boolean = false, priority: number = 5,
                                  onlyQueue: boolean = false): Bluebird<IUpcomingChest[]> {
    const apiRoute: ApiRoutes = ApiRoutes.PlayersUpcomingChests;
    const apiParams: {} = { playerTag };

    if (forceRefresh) {
      return this.dispatchRequest(apiRoute, apiParams, priority, onlyQueue)
        .then((response: string) => {
          const chests: IUpcomingChests = <IUpcomingChests>JSON.parse(response);

          return chests.items;
        });
    }

    const filter: {} = { tag: playerTag };
    const projection: {} = { upcomingChests: 1 };

    return PlayerProfile.findOne(filter, projection).lean().then((profile: IPlayerProfileModel) => {
      if (profile) { return profile.upcomingChests; }

      return this.dispatchRequest(apiRoute, apiParams, priority, onlyQueue)
        .then((response: string) => {
          const chests: IUpcomingChests = <IUpcomingChests>JSON.parse(response);

          return chests.items;
        });
    });
  }

  /**
   * Get's a clan profile either from the local Database and if non existent requests a new one
   * from the API. It also upserts clanprofiles returned by the API
   *
   * @param clanTag Clan's hashtag in a normalized form (no hashtag)
   * @param forceRefresh Force a fresh fetch from the API or use the cached document
   * @param priority A priority for crawling from 0 to 9 (9 is highest priority)
   * @param onlyQueue Only enqueue job. Fire and forget behaviour
   */
  public getClanProfile(clanTag: string, forceRefresh: boolean = false, priority: number = 5,
                        onlyQueue: boolean = false): Bluebird<IClanProfileModel> {
    const apiRoute: ApiRoutes = ApiRoutes.ClanProfile;
    const apiParams: {} = { clanTag };

    if (forceRefresh) {
      return this.dispatchRequest(apiRoute, apiParams, priority, onlyQueue)
        .then((response: string) => <IClanProfileModel>JSON.parse(response));
    }

    const filter: {} = { tag: clanTag };

    return ClanProfile.findOne(filter).then((profile: IClanProfileModel) => {
      if (profile) { return profile; }

      return this.dispatchRequest(apiRoute, apiParams, priority, onlyQueue)
        .then((response: string) => <IClanProfileModel>JSON.parse(response));
    });
  }

  /**
   * Get's all locations either from the local Database and if non existent requests a new one
   * from the API. It also upserts Locations returned by the API
   *
   * @param forceRefresh Force a fresh fetch from the API or use the cached document
   * @param priority A priority for crawling from 0 to 9 (9 is highest priority)
   */
  public getLocations(forceRefresh: boolean = false, priority: number = 5): Bluebird<ILocations> {
    const apiRoute: ApiRoutes = ApiRoutes.Locations;
    const apiParams: {} = {};

    if (forceRefresh) {
      return this.dispatchRequest(apiRoute, apiParams, priority, false)
        .then((response: string) => <ILocations>JSON.parse(response));
    }

    const p: Promise<ILocations> = redis.getLocations().then((locations: ILocations) => {
      if (locations.items.length > 0) { return locations; }

      return this.dispatchRequest(apiRoute, apiParams, priority, false)
        .then((response: string) => <ILocations>JSON.parse(response));
    });

    return Bluebird.resolve(p);
  }

  /**
   * Returns player leaderboards from specific locations (doesn't work for non countries like
   * EU / Asia and so on)
   *
   * @param locationId Location ID from Supercell's location info (only country id's accepted)
   * @param forceRefresh Force a fresh fetch from the API or use the cached document
   * @param priority A priority for crawling from 0 to 9 (9 is highest priority)
   * @param onlyQueue Only enqueue job. Fire and forget behaviour
   */
  public getPlayerRankingsByLocation(locationId: string = 'global', forceRefresh: boolean = false, priority: number = 5,
                                     onlyQueue: boolean = false): Bluebird<IPlayerLeaderboard> {
    const apiRoute: ApiRoutes = ApiRoutes.PlayerRankingsByLocation;
    const apiParams: {} = { locationId };

    if (forceRefresh) {
      return this.dispatchRequest(apiRoute, apiParams, priority, onlyQueue)
        .then((response: string) => <IPlayerLeaderboard>JSON.parse(response));
    }

    const p: Promise<IPlayerLeaderboard> = redis.getPlayerRankingsByLocation(locationId)
      .then((rankings: IPlayerLeaderboard) => {
        if (rankings.items.length > 0) { return rankings; }

        return this.dispatchRequest(apiRoute, apiParams, priority, onlyQueue)
          .then((response: string) => <IPlayerLeaderboard>JSON.parse(response));
      });

    return Bluebird.resolve(p);
  }

  /**
   * Returns clan leaderboards from specific locations (does work for continents too)
   *
   * @param locationId Location ID from Supercell's location info (only country id's accepted)
   * @param forceRefresh Force a fresh fetch from the API or use the cached document
   * @param priority A priority for crawling from 0 to 9 (9 is highest priority)
   */
  public getClanRankingsByLocation(locationId: string = 'global', forceRefresh: boolean = false, priority: number = 5,
                                   onlyQueue: boolean = false): Bluebird<IClanLeaderboard> {
    const apiRoute: ApiRoutes = ApiRoutes.ClanRankingsByLocation;
    const apiParams: {} = { locationId };

    if (forceRefresh) {
      return this.dispatchRequest(apiRoute, apiParams, priority, onlyQueue)
        .then((response: string) => <IClanLeaderboard>JSON.parse(response));
    }

    const p: Promise<IClanLeaderboard> = redis.getClanRankingsByLocation(locationId).then((rankings: IClanLeaderboard) => {
      if (rankings.items.length > 0) { return rankings; }

      return this.dispatchRequest(apiRoute, apiParams, priority, onlyQueue)
        .then((response: string) => <IClanLeaderboard>JSON.parse(response));
    });

    return Bluebird.resolve(p);
  }

  // This is used instead of a normal constructor, since we want to
  // wait for multiple things before we're usable
  private async init(): Promise<void> {
    const connectionObject: Options.Connect = {
      protocol: 'amqp',
      hostname: config.rabbit.host,
      port: 5672,
      username: config.rabbit.username,
      password: config.rabbit.password
    };
    this.connection = await connect(connectionObject);
    this.channel = await this.connection.createChannel();
    await this.channel.assertQueue(this.jobQueueName, { durable: true, maxPriority: 9 });

    // Now start listening for response data
    this.channel.prefetch(100, false);
    await this.channel.consume(this.directReplyQueueName, this.receiveMessage, { noAck: true });
  }

  /**
   *
   * @param apiRoute What API route shall be used
   * @param apiParams With what params (e. g. '#2pp')
   * @param priority A priority for crawling from 0 to 9 (9 is highest priority)
   * @param onlyQueue Fire and forget behaviour (true) vs promise resolving to response data (false)
   */
  private dispatchRequest(apiRoute: ApiRoutes, apiParams: object, priority: number,
                          onlyQueue: boolean): Bluebird<string> {
    const correlationId: string = uuid();
    let promise: Bluebird<string>;

    // If we want to return a promise then add it to our Map
    if (!onlyQueue) {
      let resolver: Resolver;
      let rejecter: Rejecter;
      promise = new Bluebird<string>((resolve: Resolver, reject: Rejecter): void => {
        resolver = resolve;
        rejecter = reject;
      });

      const dispatchObj: IDispatchObject = {
        promiseResolve: resolver,
        promiseReject: rejecter
      };
      this.promiseMap.set(correlationId, dispatchObj);
    }

    // Send request to rabbit's API queue
    const message: IJobInfo = { apiRoute, apiParams };
    this.channel.sendToQueue(
      this.jobQueueName,
      Buffer.from(JSON.stringify(message)),
      { correlationId, replyTo: this.directReplyQueueName, priority });

    if (onlyQueue) {
      return Bluebird.reject('Only queued');
    }

    return promise;
  }

  /**
   * Checks if received message contains a correlation id which we are awaiting a
   * Promise to be resolved for.
   */
  private receiveMessage = (msg: Message): void => {
    const id: string = msg.properties.correlationId;

    // Check if we have a waiting promise, if so then resolve it with the response content
    if (this.promiseMap.has(id)) {
      const dispatchObj: IDispatchObject = this.promiseMap.get(id);
      this.promiseMap.delete(id);

      // Promise possibly has been rejected already (timeout)

      try {
        // Check if response is an error
        const messageContent: string = msg.content.toString();
        const response: IRabbitMQResponse = JSON.parse(messageContent);
        if (response.exception) {
          // If an exception happened on the worker or manager they would send it as content
          const err: Error = JSON.parse(response.error);
          dispatchObj.promiseReject(err);
        } else {
          dispatchObj.promiseResolve(messageContent);
        }
      } catch (err) {
        // Usually triggered if JSON.parse throws because response wasn't stringified
        dispatchObj.promiseReject(err);
      }
    }
  }
}

export const scheduler: SchedulerInitFn = (async (): Promise<RequestScheduler> => {
  await RequestScheduler.INITIALIZE();

  return RequestScheduler.scheduler;
});

/**
 * Typedefs for this class
 */
type SchedulerInitFn = () => Promise<RequestScheduler>;
