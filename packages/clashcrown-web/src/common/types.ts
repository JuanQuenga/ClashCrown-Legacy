import { IPlayerProfileModel } from 'models/player-profile-model';

/**
 * All common type definitions
 */

export interface IRandomFact {
  id: string;
  title: string;
  message: string;
}

/**
 * API / RabbitMQ Stuff
 */
export enum ApiRoutes {
  FullPlayerProfile = 'fullPlayerProfile',
  PlayerProfile = 'playerProfile',
  PlayersBattleLogs = 'playersBattleLogs',
  PlayersUpcomingChests = 'playersUpcomingChests',
  ClanProfile = 'clanProfile',
  PlayerRankingsByLocation = 'playerRankingsByLocation',
  ClanRankingsByLocation = 'clanRankingsByLocation',
  Locations = 'locations'
}

export interface IDispatchObject {
  promiseResolve: Resolver;
  promiseReject: Rejecter;
}

export type Resolver = (thenableOrResult?: any | PromiseLike<any>) => void; // tslint:disable-line:no-any
export type Rejecter = (error?: any) => void; // tslint:disable-line:no-any

export interface IRabbitMQResponse {
  exception: boolean;
  error?: string;
}

export interface IJobInfo {
  apiRoute: string;
  apiParams: {};
}

export interface IHistoricalTrophies {
  day: Date;
  trophies: number;
}

export enum SearchTypes {
  Hashtag = 'hashtag',
  Name = 'name'
}

export interface IRestError {
  errorCode: RestErrorCodes;
  errorMessage: string;
}

export enum RestErrorCodes {
  RefreshLimitExceeded = 'refreshLimitExceeded',
  UnknownProfile = 'unknownProfile',
  InvalidHashtag = 'invalidHashtag',
  RefreshProfilefailed = 'refreshProfileFailed',
  UnknwonDatabaseError = 'unknownDatabaseError'
}

export interface IPlayerLeaderboards {
  date: Date;
  players: IPlayerProfileModel[];
}
