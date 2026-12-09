import { RequestAPI, RequestResponse, RequiredUriUrl } from 'request';
import * as request from 'request-promise-native';
import { RankingType } from './common/types';
import { Cards, ICards } from './models/cards/Cards';
import { ClanLeaderboard } from './models/clan-leaderboard/ClanLeaderboard';
import { ClanProfile } from './models/clan-profile/ClanProfile';
import { Location } from './models/common/Location';
import { Locations } from './models/locations/Locations';
import { PlayerBattleLog } from './models/player-battlelog/PlayerBattleLog';
import { PlayerLeaderboard } from './models/player-leaderboard/PlayerLeaderboard';
import { PlayerProfile } from './models/player-profile/PlayerProfile';
import { UpcomingChests } from './models/upcoming-chests/UpcomingChests';
import { IApiCards } from './typings/api-endpoints/cards';
import { IApiPlayerProfile } from './typings/api-endpoints/player-profile';
import { IApiPlayerBattleLog } from './typings/api-endpoints/players-battlelogs';
import { ApiResponseNormalizer,
  IApiPlayerBattleLogNormalized,
  IApiPlayerProfileNormalized
} from './utils/ApiResponseNormalizer';
import { HashtagHelper } from './utils/HashtagHelper';

/**
 * Clash Royale API
 */
export class CRApi {
  private baseUri: string;
  private token: string;
  private apiRequest: RequestAPI<request.RequestPromise, request.RequestPromiseOptions, RequiredUriUrl>;
  private options: IApiOptions;

  /**
   * Initialize all settings.
   * @param uri Base url to Clash Royale API e.g. 'https://api.clashroyale.com/v1/'.
   * @param token Your API token (JWT as string).
   * @param options Additional options for this wrapper.
   */
  constructor(uri: string, token: string, options?: IApiOptions) {
    this.baseUri = uri;
    this.token = token;

    // Initialize default ApiOptions
    const defaultOptions: IApiOptions = {
      timeoutMS: 6000,
      validateTags: true
    };
    options = Object.assign({}, defaultOptions, options);
    this.options = options;

    // Initialize default request options
    this.apiRequest = request.defaults({
      baseUrl: this.baseUri,
      method: 'GET',
      encoding: 'utf8',
      gzip: true,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/61.0.3163.100 Safari/537.36',
        Authorization: `Bearer ${this.token}`
      },
      json: true,
      timeout: this.options.timeoutMS,
      resolveWithFullResponse: true,
      pool: { maxSockets: Infinity }
    });
  }

  /**
   * Returns information for all available Clash Royale cards.
   */
  public async cards(): Promise<Cards> {
    const route: string = 'cards';
    const cards: IApiCards = <IApiCards>await this.request(route);
    const normalizedCards: ICards = ApiResponseNormalizer.normalizeCards(cards);

    return Cards.FROM_JSON(normalizedCards);
  }

  /**
   * Returns a list of all available locations.
   */
  public async locations(): Promise<Locations> {
    const route: string = 'locations';
    const locations: {} = await this.request(route);

    return Locations.FROM_JSON(locations);
  }

  /**
   * Returns details for a specific location.
   * @param locationId Identifier of the location to retrieve.
   */
  public async locationById(locationId: number): Promise<Location> {
    const route: string = `locations/${locationId}`;
    const location: {} = await this.request(route);

    return Location.FROM_JSON(location);
  }

  /**
   * Get clan rankings for a specific location.
   * @param locationId Identifier of the location to retrieve rankings for. Use 'global' for global leaderboards.
   */
  public async clanLeaderboard(locationId: string): Promise<ClanLeaderboard> {
    const rankingId: string = RankingType.Clans;
    const route: string = `locations/${locationId}/rankings/${rankingId}`;
    const localClanRankings: {} = await this.request(route);

    return ClanLeaderboard.FROM_JSON(localClanRankings);
  }

  /**
   * Get player rankings for a specific location.
   * @param locationId Identifier of the location to retrieve rankings for. Use 'global' for global leaderboards.
   */
  public async playerLeaderboard(locationId: number | 'global'): Promise<PlayerLeaderboard> {
    const rankingId: string = RankingType.Players;
    const route: string = `locations/${locationId}/rankings/${rankingId}`;
    const playerLeaderboard: {} = await this.request(route);

    return PlayerLeaderboard.FROM_JSON(playerLeaderboard);
  }

  /**
   * Get information about a single player by player tag.
   * @param playerTag Tag of the player to retrieve.
   */
  public async playerProfile(playerTag: string): Promise<PlayerProfile> {
    playerTag = this.validateTag(playerTag);
    const route: string = `players/${encodeURIComponent(playerTag)}`;
    const profile: IApiPlayerProfile = <IApiPlayerProfile>await this.request(route);
    const profileNormalized: IApiPlayerProfileNormalized = ApiResponseNormalizer.normalizePlayerProfile(profile);

    return PlayerProfile.FROM_JSON(profileNormalized);
  }

  /**
   * Get information about a player's upcoming chests.
   * @param playerTag Tag of the player whose upcoming chests to retrieve.
   */
  public async playersUpcomingChests(playerTag: string): Promise<UpcomingChests> {
    playerTag = this.validateTag(playerTag);
    const route: string = `players/${encodeURIComponent(playerTag)}/upcomingchests`;
    const chests: {} = await this.request(route);

    return UpcomingChests.FROM_JSON(chests);
  }

  /**
   * Get information about a player's battle logs.
   * @param playerTag Tag of the player whose battle logs to retrieve.
   */
  public async playersBattleLogs(playerTag: string): Promise<PlayerBattleLog[]> {
    playerTag = this.validateTag(playerTag);
    const route: string = `players/${encodeURIComponent(playerTag)}/battlelog`;
    const battleLogs: IApiPlayerBattleLog[] = <IApiPlayerBattleLog[]>await this.request(route);
    const battleLogsNormalized: IApiPlayerBattleLogNormalized[] = battleLogs.map(ApiResponseNormalizer.normalizePlayerBattleLogs);

    return battleLogsNormalized.map((x: {}) => PlayerBattleLog.FROM_JSON(x));
  }

  /**
   * Get information about a clan.
   * @param clanTag Tag of the clan to retrieve.
   */
  public async clanProfile(clanTag: string): Promise<ClanProfile> {
    clanTag = this.validateTag(clanTag);
    const route: string = `clans/${encodeURIComponent(clanTag)}`;
    const clanProfile: {} = await this.request(route);

    return ClanProfile.FROM_JSON(clanProfile);
  }

  /**
   * Normalizes a ingame hashtag and validates if option is set. Throws an exception
   * if validation fails.
   * @param playerTag Clan- or playertag which should be validated and normalized.
   */
  private validateTag(hashtag: string): string {
    if (!Boolean(hashtag)) {
      throw new Error('Empty hashtag is invalid!');
    }
    hashtag = HashtagHelper.normalizeHashtag(hashtag);
    const isInvalidTag: boolean = !HashtagHelper.isValidHashtag(hashtag);
    if (this.options.validateTags && isInvalidTag) {
      throw new Error(`Hashtag '${hashtag}' appears to be invalid.`);
    }

    return `#${hashtag}`;
  }

  /**
   * This can be used as "middleware". Prepare requests or handle responses before returning them.
   * @param uri URI to request data from.
   */
  private async request(uri: string): Promise<object> {
    const response: RequestResponse = <RequestResponse>await this.apiRequest(uri);

    return <object>response.body;
  }
}

/**
 * Library interfaces
 */
export interface IApiOptions {
  /**
   * Timeout for waiting for a response until it fails. Defaults to 6000 milliseconds.
   */
  timeoutMS?: number;
  /**
   * Validate player tags before requesting resource from the API. Throws exceptions on invalid tags. Defaults to true.
   */
  validateTags?: boolean;
}
