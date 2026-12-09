import { IIconUrls } from '../../common/types';

/**
 * API JSON Interfaces
 */
export interface IApiBasePlayerProfile {
  tag: string;
  name: string;
  expLevel: number;
  trophies: number;
  bestTrophies: number;
  wins: number;
  losses: number;
  battleCount: number;
  threeCrownWins: number;
  challengeCardsWon: number;
  challengeMaxWins: number;
  tournamentCardsWon: number;
  tournamentBattleCount: number;
  role: string;
  donations: number;
  donationsReceived: number;
  totalDonations: number;
  clan: IApiPlayerProfileClan;
  arena: IApiPlayerProfileArena;
  leagueStatistics?: IApiPlayerProfileLeagueStatistics;
  achievements?: IApiPlayerProfileAchievements[];
}

export interface IApiPlayerProfile extends IApiBasePlayerProfile {
  cards: IApiPlayerProfileCard[];
  currentDeck?: IApiPlayerProfileCard[];
  currentFavouriteCard?: IApiPlayerProfileCurrentFavouriteCard;
}

export interface IApiPlayerProfileClan {
  tag: string;
  name: string;
  badgeId: number;
}

export interface IApiPlayerProfileArena {
  id: number;
  name: string;
}
export interface IApiPlayerProfileLeagueStatistics {
  currentSeason: IApiPlayerProfileCurrentSeason;
  previousSeason: IApiPlayerProfilePreviousSeason;
  bestSeason: IApiPlayerProfileBestSeason;
}
export interface IApiPlayerProfileCurrentSeason {
  trophies: number;
}
export interface IApiPlayerProfilePreviousSeason {
  id: string;
  rank: number;
  trophies: number;
  bestTrophies: number;
}
export interface IApiPlayerProfileBestSeason {
  id: string;
  rank: number;
  trophies: number;
}
export interface IApiPlayerProfileAchievements {
  name: string;
  stars: number;
  value: number;
  target: number;
  info: string;
}
export interface IApiPlayerProfileCard {
  name: string;
  level: number;
  maxLevel: number;
  count: number;
  iconUrls: IApiPlayerProfileIconUrls;
}

export interface IApiPlayerProfileIconUrls {
  medium: string;
}
export interface IApiPlayerProfileCurrentFavouriteCard {
  name: string;
  maxLevel: number;
  iconUrls: IApiPlayerProfileIconUrls;
}
