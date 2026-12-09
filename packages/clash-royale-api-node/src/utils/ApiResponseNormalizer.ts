import { ICards } from '../models/cards/Cards';
import { IBaseCard } from '../models/common/Card';
import { IApiCard, IApiCards } from '../typings/api-endpoints/cards';
import { IApiBasePlayerProfile,
  IApiPlayerProfile,
  IApiPlayerProfileCard,
  IApiPlayerProfileCurrentFavouriteCard
} from '../typings/api-endpoints/player-profile';
import { IApiBattleLogCard,
  IApiBattleLogParticipant,
  IApiBattleLogParticipantBase,
  IApiPlayerBattleLog,
  IApiPlayerBattleLogBase
} from '../typings/api-endpoints/players-battlelogs';
import { CardHelper } from '../utils/CardHelper';

/**
 * Module for normalizing the JSON responses to our desired JSON format
 *
 * Currently only used to modify all JSONs which contain a Card. Supercell currently returns a cardName instead
 * of a card id. However we can resolve the card id from a given card name and we want to use the card id internally.
 * Until there is an @Alias decorator in the class-transformer library (issue: https://github.com/typestack/class-transformer/issues/121)
 * we need to preprocess the JSON before passing it into the model class.
 */
export module ApiResponseNormalizer {
  /**
   * Supercell's api doesn't return card ids, but card names. We can transform the card names
   * into card ids, so that we internally only use cardIds.
   *
   * @param cardsJson The json response from Supercell's API
   */
  export function normalizeCards(cardsJson: IApiCards): ICards {
    const normalizedJson: ICards = {
      items: []
    };

    // Normalize each card in the items array
    cardsJson.items.forEach((card: IApiCard) => {
      const baseCard: IBaseCard = {
        id: CardHelper.getCardByName(card.name).id
      };
      normalizedJson.items.push(baseCard);
    });

    return normalizedJson;
  }

  /**
   * Supercell's api doesn't return card ids, but card names. We can transform the card names
   * into card ids, so that we internally only use cardIds. Cards are returned in PlayerProfiles in
   * the cards, currentFavouriteCard and currentDeck properties.
   *
   * @param playerJson The json response from Supercell's API
   */
  export function normalizePlayerProfile(playerJson: IApiPlayerProfile): IApiPlayerProfileNormalized {
    // Return new object using all the existing fields, but overwrite the properties which contain
    // Card information (replace cardname with cardIds and remove the transitive card data, e. g. maxCardLevel or icon urls)
    return {
      ...playerJson,
      cards: playerJson.cards.map(convertPlayerCard),
      currentFavouriteCard: convertBaseCard(playerJson.currentFavouriteCard),
      currentDeck: playerJson.currentDeck.map(convertPlayerCard)
    };
  }

  /**
   * Returns a new object which normalizes the cards in the participant property. Instead of cardnames and it's
   * transitive data it will only return a card id (which can be resolved using the cardName)
   * @param battleLogJson One battle log json from Supercell's API
   */
  export function normalizePlayerBattleLogs(battleLogJson: IApiPlayerBattleLog): IApiPlayerBattleLogNormalized {
    return {
      ...battleLogJson,
      team: battleLogJson.team.map(normalizeBattleLogParticipant),
      opponent: battleLogJson.opponent.map(normalizeBattleLogParticipant)
    };
  }

  /**
   * Normalizes all cards from a battle participant's card deck
   * @param participants A battle participant either from the team or opponent side
   */
  function normalizeBattleLogParticipant(participant: IApiBattleLogParticipant): IApiBattleLogParticipantNormalized {
    return {
      ...participant,
      cards: participant.cards.map(convertBattleCard)
    };
  }

  /**
   * Converts a "battle card" (contains only cardname and level but not count for instance)
   * @param card Battle card from a battlelog
   */
  function convertBattleCard(card: IApiBattleLogCard): IApiBattleLogCardNormalized {
    return {
      id: CardHelper.getCardByName(card.name).id,
      level: card.level
    };
  }

  function convertBaseCard(card: IApiPlayerProfileCurrentFavouriteCard): null | IApiPlayerProfileCurrentFavouriteCardNormalized {
    if (card == null) { return null; }

    return {
      id: CardHelper.getCardByName(card.name).id
    };
  }

  function convertPlayerCard(card: IApiPlayerProfileCard): IApiPlayerProfileCardNormalized {
    return {
      id: CardHelper.getCardByName(card.name).id,
      level: card.level,
      count: card.count
    };
  }
}

/**
 * Normalized JSON interfaces
 */
export interface IApiPlayerProfileNormalized extends IApiBasePlayerProfile {
  cards: IApiPlayerProfileCardNormalized[];
  currentDeck?: IApiPlayerProfileCardNormalized[];
  currentFavouriteCard?: IApiPlayerProfileCurrentFavouriteCardNormalized;
}

export interface IApiPlayerProfileCardNormalized {
  id: number;
  level: number;
  count: number;
}

export interface IApiPlayerProfileCurrentFavouriteCardNormalized {
  id: number;
}

export interface IApiPlayerBattleLogNormalized extends IApiPlayerBattleLogBase {
  team: IApiBattleLogParticipantNormalized[];
  opponent: IApiBattleLogParticipantNormalized[];
}

export interface IApiBattleLogParticipantNormalized extends IApiBattleLogParticipantBase {
  cards: IApiBattleLogCardNormalized[];
}

export interface IApiBattleLogCardNormalized {
  id: number;
  level: number;
}
