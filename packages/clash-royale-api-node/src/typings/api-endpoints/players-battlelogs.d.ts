/**
 * Api interfaces for player's battlelogs
 */
export interface IApiPlayerBattleLogBase {
  // tslint:disable-next-line:no-reserved-keywords
  type: string;
  battleTime: string;
  challengeId?: number;
  arena: IApiBattleLogArena;
  gameMode: IApiBattleLogGameMode;
  deckSelection: string;
}
export interface IApiPlayerBattleLog extends IApiPlayerBattleLogBase {
  team: IApiBattleLogParticipant[];
  opponent: IApiBattleLogParticipant[];
}
export interface IApiBattleLogArena {
  id: number;
  name: string;
}
export interface IApiBattleLogGameMode {
  id: number;
}
export interface IApiBattleLogParticipantBase {
  tag: string;
  name: string;
  crowns: number;
  clan: IApiBattleLogClan;
  startingTrophies?: number;
  trophyChange?: number;
}

export interface IApiBattleLogParticipant extends IApiBattleLogParticipantBase {
  cards: IApiBattleLogCard[];
}

export interface IApiBattleLogClan {
  tag: string;
  name: string;
  badgeId: number;
}
export interface IApiBattleLogCard {
  name: string;
  level: number;
  maxLevel: number;
  iconUrls: IApiBattleLogIconUrls;
}
export interface IApiBattleLogIconUrls {
  medium: string;
}
