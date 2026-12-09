/**
 * Shared types / enums
 */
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

export enum BattleType {
  PvP = 'PvP',
  PvE = 'PvE',
  Tournament = 'tournament',
  Friendly = 'friendly',
  ClanFriendly = 'clanMate',
  Challenge = 'challenge',
  TwoVsTwo = '2v2',
  ClanMateTwoVsTwo = 'clanMate2v2',
  ChallengeTwoVsTwo = 'challenge2v2',
  TouchdownTwoVsTwoDraftpractice = 'touchdown2v2DraftPractice',
  TouchdownTwoVsTwoDraft = 'touchdown2v2Draft',
  Unknown = 'unknown',
}
