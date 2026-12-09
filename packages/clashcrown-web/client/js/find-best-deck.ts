import { List } from 'linqts';
import { ICard, ICardDetails, IPlayerProfileCardDetails } from 'wrap-royale';
import { IRestError } from './types';

/**
 * Class for refreshing Player or ClanProfiles
 */
export class FindBestDeck {
  private readonly baseUrl: string = '';
  private tag: string;
  private findBestDeckButton: JQuery<HTMLElement>;
  private spanElement: JQuery<HTMLElement>;
  private buttonText: string;
  private considerUpgradeableCardsCheckBox: JQuery<HTMLElement>;
  private considerUpgradeableCards: boolean = true;
  private documentLocation: string;
  private navLinkElement: any; // What type would this be?
  private bestDecksForMeTab: any; // What type would this be?

  constructor() {
    this.findBestDeckButton = $('.find-best-deck');
    this.considerUpgradeableCardsCheckBox = $('#toggle_upgradeable');
    this.tag = this.findBestDeckButton.data('tag');
    this.spanElement = this.findBestDeckButton.find('span');
    this.buttonText = this.spanElement.text();

    // Anchor link for the tab panes
    this.navLinkElement = $('.nav-link-element');
    this.navLinkElement.click(this.onNavLinkElementClick);
    this.documentLocation = document.location.hash;
    this.bestDecksForMeTab = $(`#deck-tabs a[href='${this.documentLocation}']`);
    if (this.bestDecksForMeTab !== undefined) { this.bestDecksForMeTab.tab('show'); }

    // Bind event handler
    this.findBestDeckButton.click(this.onFindBestDeckButtonClick);
    this.considerUpgradeableCardsCheckBox.change(this.onConsiderUpgradeableCardsCheckBoxChanged);
  }

  /**
   * Handle
   */
  private onNavLinkElementClick = (e: Event): void => {
    const target: EventTarget = e.currentTarget;
    const hrefLink: string = $(target).attr('href');
    const anchor: string = hrefLink.replace(/^[^#]*/, '');
    this.bestDecksForMeTab = $(`#deck-tabs a[href='${anchor}']`);
    if (this.bestDecksForMeTab !== undefined) { this.bestDecksForMeTab.tab('show'); }
  }

  /**
   * Update boolean if checkbox state has changed
   */
  private onConsiderUpgradeableCardsCheckBoxChanged = (): void => {
    this.considerUpgradeableCards = this.considerUpgradeableCardsCheckBox.prop('checked');
  }

  /**
   * Trigger profile refresh
   */
  private onFindBestDeckButtonClick = (): void => {
    // Lets disable the button so that the user knows it should not be clicked twice
    this.findBestDeckButton.prop('disabled', true);

    // Show loading spinner and hide refresh icon
    $('.refresh-waiting').addClass('d-none');
    $('.refresh-active').removeClass('d-none');

    // Update button text
    this.spanElement.text('Loading...');

    const getCardsUrl: string = `${this.baseUrl}/players/${this.tag}/get-cards`;
    $.ajax({
      url: getCardsUrl,
      dataType: 'json',
      data: { upgradeCards: this.considerUpgradeableCards },
      type: 'GET',
      beforeSend: this.onRequestStarted,
      success: this.onCardsReturned,
      timeout: 6 * 1000,
      error: this.onGetProfileCardsErrored
    });
  }

  /**
   * We got the cards from the API returned, now we have to process the data and find the best deck
   */
  private onCardsReturned = (response: IGetCardsResponse): void => {
    // Enable button again
    this.findBestDeckButton.prop('disabled', false);
    this.spanElement.text(this.buttonText);

    // Remove loading spinner and show refresh icon
    $('.refresh-waiting').removeClass('d-none');
    $('.refresh-active').addClass('d-none');

    // Algorithms
    const cardList: List<IPlayerProfileCardDetails> = new List<IPlayerProfileCardDetails>(response.cards);
    const cardLevelsByRarities: ICardLevelsByRarity = cardList.GroupBy(
      (x: IPlayerProfileCardDetails) => x.rarity,
      (x: IPlayerProfileCardDetails) => x.level
    );

    let responseHtml: string = '';
    // Don't quite see the relevance of this. Wouldn't it be better on /players/#/cards?
    /*let responseHtml: string = `${response.cards.length} cards<br>`;
    const averageCardLevel: ICardLevelsByRaritySummed = {};
    for (const key of Object.keys(cardLevelsByRarities)) {
      const levelSum: number = cardLevelsByRarities[key].reduce((a: number, b: number) => a + b);
      const cardCount: number = cardLevelsByRarities[key].length;
      averageCardLevel[key] = (levelSum * 1.0 / cardCount).toFixed(2);
      responseHtml += `${key} Cards' avg. level is: ${averageCardLevel[key]}<br>`;
    }*/

    if (response.arenaDecks) {
      const arenaDeckList: List<IPopularDecksResponseEnriched> = new List<IPopularDecksResponseEnriched>(response.arenaDecks);
      const bestArenaDeck: IPopularDecksResponsePersonalized = this.findBestDeck(cardList, arenaDeckList);
      if (bestArenaDeck != null) { responseHtml += this.generateDeckString(bestArenaDeck, 'Best Deck For Ladder'); }
    }

    if (response.challengeDecks) {
      const challengeDeckList: List<IPopularDecksResponseEnriched> = new List<IPopularDecksResponseEnriched>(response.challengeDecks);
      const bestChallengeDeck: IPopularDecksResponsePersonalized = this.findBestDeck(cardList, challengeDeckList, true);
      if (bestChallengeDeck != null) { responseHtml += this.generateDeckString(bestChallengeDeck, 'Best Deck For Challenges'); }
    }

    // tslint:disable-next-line:no-inner-html
    $('span.get-cards-response').html(responseHtml);
  }

  /**
   * Generates html code to show a deck + it's stats.
   */
  private generateDeckString = (deck: IPopularDecksResponsePersonalized, title: string): string => {
    //tslint:disable:max-line-length no-multiline-string
    let cardImages: string = '';
    deck.cardDetailsPersonalized.forEach((card: IPersonalizedCardDetails) => {
      cardImages += `
      <a href='/cards/${card.slug.en}' class='profile-card__icon mr-2'>
        <img class="icon icon--card mr-2" src="/img/clash-royale/cards/${card.slug.en}-small.png" srcset="/img/clash-royale/cards/${card.slug.en}-medium.png 2x, /img/clash-royale/cards/${card.slug.en}-large.png 4x" alt="${card.name.en}">
        <span class="battle__level">Lvl ${card.playerCardLevel}</span>
      </a>`;
    });

    return `<div class="row align-items-center dashed pt-5">
              <div class="col-12 text-center mb-4"><span class="label-update label-accent-light">${title}</span></div>
              <div class="col-6 col-lg-3 d-flex justify-content-start order-2 order-lg-1 pr-xl-5">
                <div class="pill pill--l d-flex align-items-center justify-content-start">
                    <img class="icon icon--25 mr-3" src="/img/icons/elixir.png" alt="Elixir cost">
                    <div class="h4">3.0 elixir<span class="d-block h6 label-accent-light">average cost</span></div>
                </div>
              </div>
              <div class="col-12 col-lg-6 d-flex justify-content-center order-1 order-lg-3 order-lg-2 mb-4 mb-lg-0">
                ${cardImages}
              </div>
              <div class="col-6 col-lg-3 d-flex justify-content-end order-3 order-lg-2 order-lg-3 pl-xl-5">
                <a class="pill pill--l pill--btn d-flex align-items-center justify-content-start" href="${deck.deckLink}">
                    <img class="icon icon--25 mr-3" src="/img/icons/copy.png" alt="Copy Deck">
                    <div class="h4">Copy Deck</div>
                </a>
              </div>
              <div class="col-12 order-4 mt-4">
                <div class="row align-items-center justify-content-center m-0">
                    <div class="col-12 d-flex flex-wrap justify-content-around pl-0 pr-0 pb-0 pb-lg-4">
                      <div class="d-flex flex-column align-items-center ml-3 mr-3 mb-5 mb-lg-0">
                          <div class="h4">${deck.wins}</div>
                          <div class="h6 label-decrease">deck wins</div>
                      </div>
                      <div class="d-none d-lg-flex dashed-right"></div>
                      <div class="d-flex flex-column align-items-center ml-4 mr-4 mb-5 mb-lg-0">
                          <div class="h4">${deck.losses}</div>
                          <div class="h6 label-decrease">deck losses</div>
                      </div>
                      <div class="d-none d-lg-flex dashed-right"></div>
                      <div class="d-flex flex-column align-items-center ml-4 mr-4 mb-5 mb-lg-0">
                          <div class="h4">${deck.draws}</div>
                          <div class="h6 label-decrease">deck draws</div>
                      </div>
                      <div class="d-none d-lg-flex dashed-right"></div>
                      <div class="d-flex flex-column align-items-center ml-4 mr-4 mb-5 mb-lg-0">
                          <div class="h4">${deck.winRatio}%</div>
                          <div class="h6 label-decrease">deck winrate</div>
                      </div>
                      <div class="d-none d-lg-flex dashed-right"></div>
                      <div class="d-flex flex-column align-items-center ml-4 mr-4 mb-5 mb-lg-0">
                          <div class="h4">${deck.threeCrownRatio}%</div>
                          <div class="h6 label-decrease">threecrown rate</div>
                      </div>
                    </div>
                </div>
              </div>
          </div>`;
    //tslint:enable:max-line-length no-multiline-string
  }

  private onGetProfileCardsErrored = (jqXHR: JQueryXHR, textStatus: string, errorThrown: string): void => {
    const errorJson: IRestError = jqXHR.responseJSON;
    let errorMessage: string = `Unknown server error occured. Response code was: ${jqXHR.status}`;
    if (jqXHR.status === 0) {
      errorMessage = 'Your request timed out. Either our servers are currently too busy, or something is wrong. ' +
        'Feel free to inform us about your issues!';
    }
    if (errorJson != null) {
      errorMessage = errorJson.errorMessage;
    }

    // Enable button again
    this.findBestDeckButton.prop('disabled', false);
    this.spanElement.text(this.buttonText);

    // Remove loading spinner and show refresh icon
    $('.refresh-waiting').removeClass('d-none');
    $('.refresh-active').addClass('d-none');

    // Fade In Text response and remove it after 5s again
    $('span.get-cards-response').text(errorMessage).fadeIn('fast').show();
    setTimeout(
      () => {
        $('span.get-cards-response').text(errorMessage).fadeOut('fast', () => $(this).remove());
      },
      5000
    );
  }

  private onRequestStarted = (jqXHR: JQueryXHR, settings: {}): void => {
    // Before going ahead make sure the response text will be removed.
    $('span.get-cards-response').text('');
  }

  /**
   * Finds the best suited deck for a player's cards from the given array
   * @param cards The player's cards
   * @param decks The array of popular / successful decks
   * @returns The best deck for this player or null
   */
  private findBestDeck(cards: List<IPlayerProfileCardDetails>, decks: List<IPopularDecksResponseEnriched>,
                       tournamentCap: boolean = false): IPopularDecksResponsePersonalized {
    let maxedPercentageSum: number = 0;

    // Create card map by id
    const cardsByScid: Map<number, IPlayerProfileCardDetails> = new Map();
    cards.ForEach((x: IPlayerProfileCardDetails) => {
      cardsByScid.set(x.id, x);

      // Calculate average maxedPercentage (e. g. Level 6 Barbarians are a maxed percentage of 6/13 = 0.4615) for all cards
      maxedPercentageSum += x.level * 1.0 / x.maxLevel;
    });
    const maxedCardsPercentage: string = (maxedPercentageSum / cards.Count()).toFixed(2);

    // Filter all decks with a win rate below 45% - They must be crap!
    const successfulDecks: List<IPopularDecksResponseEnriched> = decks.Where(
      (x: IPopularDecksResponseEnriched) => parseFloat(x.winRatio) > 0.45
    );

    // Calculate a score for each deck. The more maxed the deck cards are the higher the score is
    successfulDecks.ForEach((deck: IPopularDecksResponseEnriched) => {
      let maxedPercentageAverage: number = 0;
      deck.cardDetails.forEach((deckCard: ICardDetails) => {
        const playerCard: IPlayerProfileCardDetails = cardsByScid.get(deckCard.id);
        if (playerCard == null) {
          maxedPercentageAverage = -1;

          return;
        }

        // Get maxed percentage for this card in this mode (tournament or arena)
        let maxLevel: number = 0;
        if (tournamentCap) { maxLevel = playerCard.maxTournamentLevel; } else { maxLevel = playerCard.maxLevel; }
        let maxedCardPercentage: number = playerCard.level / maxLevel * 1.0;
        if (maxedCardPercentage > 1) { maxedCardPercentage = 1; } // If card is higher than tournament cap set percentage to 100% though
        maxedPercentageAverage += maxedCardPercentage;
      });
      const deckScore: number = (maxedPercentageAverage * 5) * parseFloat(deck.winRatio);
      deck.deckScore = deckScore;
    });

    const bestDeck: IPopularDecksResponseEnriched = successfulDecks
      .OrderByDescending((x: IPopularDecksResponseEnriched) => x.deckScore).FirstOrDefault();

    // Add player's card levels to this deck
    const cardDetailsPersonalized: IPersonalizedCardDetails[] = [];
    bestDeck.cardDetails.forEach((card: ICardDetails) => {
      const playerCardLevel: number = cardsByScid.get(card.id).level;
      const playerCardCount: number = cardsByScid.get(card.id).count;
      cardDetailsPersonalized.push({ ...card, playerCardLevel, playerCardCount });
    });

    return { ...bestDeck, cardDetailsPersonalized };
  }
}

interface IGetCardsResponse {
  cards: IPlayerProfileCardDetails[];
  arenaDecks: IPopularDecksResponseEnriched[];
  challengeDecks: IPopularDecksResponseEnriched[];
}

interface IDeckStats {
  deck: string;
  battleType: string;
  singlePlayerDeck?: boolean;
  gameModeId: number;
  arenaId?: number;
  challengeId?: number;
  wins: number;
  threeCrownWins: number;
  draws: number;
  losses: number;
  totalGames: number;
  date: Date;
}

interface IPopularDecksResponseEnriched extends IDeckStats {
  averageElixir: string;
  deckLink: string;
  updatedAt: Date;
  startDate: string;
  endDate: string;
  cardDetails: ICardDetails[];
  battleTypeFriendly: string;
  winRatio: string;
  threeCrownRatio: string;
  deckScore?: number;
}

interface IPopularDecksResponsePersonalized extends IPopularDecksResponseEnriched {
  cardDetailsPersonalized: IPersonalizedCardDetails[];
}

interface IPersonalizedCardDetails extends ICardDetails {
  playerCardLevel: number;
  playerCardCount: number;
}

interface ICardLevelsByRarity {
  [key: string]: number[];
}

interface ICardLevelsByRaritySummed {
  [key: string]: string;
}
