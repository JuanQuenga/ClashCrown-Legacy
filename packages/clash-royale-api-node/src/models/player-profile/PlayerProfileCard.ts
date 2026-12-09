import { classToPlain, Exclude, Expose, plainToClass } from 'class-transformer';
import { ICardDetails } from '../../utils/CardHelper';
import { RarityHelper } from '../../utils/RarityHelper';
import { Card, ICard } from '../common/Card';

/**
 * The card property in playerprofile
 */
@Exclude()
export class PlayerProfileCard extends Card {
  @Expose()
  public count: number;

  public static FROM_JSON(playerProfileJson: {}): PlayerProfileCard {
    return plainToClass(PlayerProfileCard, playerProfileJson);
  }

  public toJson(): IPlayerProfileCard {
    return <IPlayerProfileCard>classToPlain(this);
  }

  public getPersonalizedCardDetails(): IPlayerProfileCardDetails {
    const impersonalizedCardDetails: ICardDetails = this.getCardDetails();

    return {
      ...this.toJson(),
      ...impersonalizedCardDetails,
        cardUpgradeCount: RarityHelper.getCardUpgradeCount(impersonalizedCardDetails.rarity, this.level),
        isMaxed: RarityHelper.getRarityDetailsByName(impersonalizedCardDetails.rarity).levelCount === this.level
    };
  }
}

export interface IPlayerProfileCard extends ICard {
  count: number;
}

/**
 * Personalized card along with card details and it's card upgrade count
 */
export interface IPlayerProfileCardDetails extends ICardDetails, IPlayerProfileCard {
  /**
   * Number of needed cards to upgrade the given card to the next level
   */
  cardUpgradeCount: number;
  /**
   * True if card is maxed out, otherwise false.
   */
  isMaxed: boolean;
}
