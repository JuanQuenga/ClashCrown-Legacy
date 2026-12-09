/**
 * Request worker microservice (sends requests to the api and returns the response into RabbitMQ)
 */
import { Channel, connect, Connection, Message, Options } from 'amqplib';
import * as dotenv from 'dotenv';
import { ClanLeaderboard,
  ClanProfile,
  CRApi,
  IClanLeaderboard,
  IClanProfile,
  ILocations,
  IPlayerBattleLog,
  IPlayerLeaderboard,
  IPlayerProfile,
  IUpcomingChests,
  Locations,
  PlayerBattleLog,
  PlayerLeaderboard,
  PlayerProfile,
  UpcomingChests } from 'wrap-royale';
import { ApiRoutes, IJobInfo, IRabbitMQResponse } from '../../common/types';
import { logger } from '../../config/winston';

// When running with debugger the first one would work,
// In production the second dotenv config is correct
dotenv.config({ path: '.env' });
dotenv.config({ path: '../../../.env' });

/**
 * Class for processing incoming API request jobs via RabbitMQ
 */
export class RequestWorker {
  public api: CRApi;
  public channel: Channel;
  public tokenChannel: Channel;
  public connection: Connection;
  public tokens: Message[] = [];
  public jobs: Message[] = [];
  public rabbitHost: string;
  public rabbitUsername: string;
  public rabbitPassword: string;
  public readonly concurrency: number = 50;
  public readonly apiQueueName: string = 'api';

  constructor(rabbitUsername: string, rabbitPassword: string, rabbitHost: string, apiBaseUri: string, apiToken: string) {
    this.rabbitUsername = rabbitUsername;
    this.rabbitPassword = rabbitPassword;
    this.rabbitHost = rabbitHost;
    this.api = new CRApi(apiBaseUri, apiToken);
  }

  /**
   * Initialization
   */
  public async connect(): Promise<void> {
    try {
      const connectionObject: Options.Connect = {
        protocol: 'amqp',
        hostname: this.rabbitHost,
        port: 5672,
        username: this.rabbitUsername,
        password: this.rabbitPassword
      };
      this.connection = await connect(connectionObject);
      this.channel = await this.connection.createChannel();
      this.channel.assertQueue(this.apiQueueName, { durable: true, maxPriority: 9 });

      this.tokenChannel = await this.connection.createChannel();

      // Now start listening for jobs
      this.channel.prefetch(this.concurrency, false);
      this.channel.consume(this.apiQueueName, this.receiveMessage, { noAck: false });

      // Start listening for tokens
      this.tokenChannel.prefetch(this.concurrency, false);
      this.tokenChannel.consume('tokens', this.receiveToken, { noAck: true });
    } catch (err) {
      logger.error(err);
      throw(err);
    }
  }

  /**
   * Add each incoming job to the local job array
   */
  private receiveMessage = (msg: Message): void => {
    this.jobs.push(msg);
  }

  /**
   * Every time we receive a new token we will check if we can process a job with it.
   * If there is no job the token is not being used.
   */
  private receiveToken = (): void => {
    this.startJobProcessing();
  }

  /**
   * Starts processing a job if there are any jobs in our list. Once it has
   * started processing a job the job will be removed from the array.
   */
  private startJobProcessing = (): void => {
    if (this.jobs.length === 0) { return; }
    const msg: Message = this.jobs[0];
    this.jobs.splice(0, 1);
    this.processJob(msg);
  }

  /**
   * Executes the correct request which has been transmitted and responds to it
   */
  private processJob = async (msg: Message): Promise<void> => {
    const jobInfo: IJobInfo = JSON.parse(msg.content.toString());
    const route: ApiRoutes = <ApiRoutes>jobInfo.apiRoute;
    // tslint:disable-next-line:no-any
    const params: any = jobInfo.apiParams;

    // logger.info(`Starting to process ${route} with params: ${JSON.stringify(params)}`)

    let response: string;
    try {
      switch (route) {
        case ApiRoutes.PlayerProfile: {
          response = JSON.stringify(await this.requestPlayerProfile(params));
          break;
        }

        case ApiRoutes.PlayerRankingsByLocation: {
          response = JSON.stringify(await this.requestPlayerRankingsByLocation(params));
          break;
        }

        case ApiRoutes.PlayersBattleLogs: {
          response = JSON.stringify(await this.requestPlayersBattleLogs(params));
          break;
        }

        case ApiRoutes.PlayersUpcomingChests: {
          response = JSON.stringify(await this.requestPlayersUpcomingChests(params));
          break;
        }

        case ApiRoutes.ClanProfile: {
          response = JSON.stringify(await this.requestClanProfile(params));
          break;
        }

        case ApiRoutes.ClanRankingsByLocation: {
          response = JSON.stringify(await this.requestClanRankingsByLocation(params));
          break;
        }

        case ApiRoutes.Locations: {
          response = JSON.stringify(await this.requestLocations(params));
          break;
        }

        default: {
          logger.error(`Unknown api route: ${msg.content.toString()}`);
          const error: Error = new Error(`Unknown api route: ${msg.content.toString()}`);
          throw(error);
        }
      }
    } catch (err) {
      logger.warn(`Exception while processing job in request worker on '${route}': ${err.message}, for params: `, params);
      const exceptionResponse: IRabbitMQResponse = {
        exception: true,
        error: JSON.stringify(err, Object.getOwnPropertyNames(err))
      };
      response = JSON.stringify(exceptionResponse);
    }
    this.sendResponse(msg, response);
  }

  /**
   * Sends a direct reply-to response and acknowledges the message.
   * @param msg The original rabbitmq message
   * @param responseData The response payload
   */
  private sendResponse(msg: Message, responseData: string): void {
    this.channel.sendToQueue(
      msg.properties.replyTo,
      Buffer.from(responseData),
      { correlationId: msg.properties.correlationId });
    this.channel.ack(msg);
  }

  /**
   * Requests a player's profile
   * @param params Api parameters (contains playerTag)
   */
  private async requestPlayerProfile(params: { playerTag: string }): Promise<IPlayerProfile> {
    const playerTag: string = params.playerTag;
    const playerProfile: PlayerProfile = await this.api.playerProfile(playerTag);

    return playerProfile.toJson();
  }

  /**
   * Requests a location's player rankings
   * @param params Contains locationId
   */
  private async requestPlayerRankingsByLocation(params: { locationId: number | 'global' }): Promise<IPlayerLeaderboard> {
    const leaderboard: PlayerLeaderboard = await this.api.playerLeaderboard(params.locationId);

    return leaderboard.toJson();
  }

  /**
   * Requests a player's battle logs
   * @param params Contains playerTag
   */
  private async requestPlayersBattleLogs(params: { playerTag: string }): Promise<IPlayerBattleLog[]> {
    const playerTag: string = params.playerTag;
    const playerBattleLogs: PlayerBattleLog[] = await this.api.playersBattleLogs(playerTag);

    return playerBattleLogs.map((x: PlayerBattleLog) => x.toJson());
  }

  /**
   * Requests a player's upcoming chests
   * @param params Contains playerTag
   */
  private async requestPlayersUpcomingChests(params: { playerTag: string }): Promise<IUpcomingChests> {
    const playerTag: string = params.playerTag;
    const upcomingChests: UpcomingChests = await this.api.playersUpcomingChests(playerTag);

    return upcomingChests.toJson();
  }

  /**
   * Requests a clan profile
   * @param params Contains clanTag
   */
  private async requestClanProfile(params: { clanTag: string }): Promise<IClanProfile> {
    const clanTag: string = params.clanTag;
    const clanProfile: ClanProfile = await this.api.clanProfile(clanTag);

    return clanProfile.toJson();
  }

  /**
   * Requests a clan profile
   * @param params Contains locationid
   */
  private async requestClanRankingsByLocation(params: { locationId: number | 'global' }): Promise<IClanLeaderboard> {
    const clanLeaderboard: ClanLeaderboard = await this.api.clanLeaderboard(params.locationId);

    return clanLeaderboard.toJson();
  }

  /**
   * Requests all available leaderboard locations
   * @param params Empty
   */
  // tslint:disable-next-line:variable-name
  private async requestLocations(_params: {}): Promise<ILocations> {
    const locations: Locations = await this.api.locations();

    return locations.toJson();
  }
}
