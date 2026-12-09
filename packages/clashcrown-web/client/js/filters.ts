/**
 * Search type filters
 */
export class Filters {
  private battles: HTMLElement[];

  constructor() {
    this.changeLabel();
    this.battlesFilter();
    this.sortBattles();
    this.changeBattleType();
    this.changeBattleArena();
    this.changeChallengeType();
    this.battles = $('.battle-log').toArray();
  }

  public changeLabel(): void {
    $(document).on('click', '[data-filter], [data-sort], [data-battletype], [data-challenge]', (event: JQuery.Event<HTMLElement, null>) => {
      const element: JQuery<HTMLElement> = $(event.target);
      const value: string = element.data('filter');
      const label: string = element.text();
      element.closest('.custom-dropdown').find('.filter-label').text(label);

      if (!$('#searchParam').length) {
        return;
      }

      // Used for search bar filter
      // First check if it was a search bar dropdown or another dropdown (e. g. a filter from the battle log list)
      const parent: JQuery<HTMLElement> = element.parent();
      if (parent.hasClass('search-concept-dropdown')) {
        $('#searchParam').attr('placeholder', `Enter ${label === 'All' ? 'Tag' : label}`);
        $('#searchConceptParam').val(value);
        setTimeout(() => {
          $('#searchParam').focus();
          $('#searchParam').autocomplete().clearCache();
        });
      } else if (parent.hasClass('filter-location')) {
        const route: string = parent.data('filter');
        const location: string = element.data('locationslug');
        const refreshUrl: string = `/leaderboards/${route}/${location}`;
        window.location.href = refreshUrl;
      }
    });
  }

  public battlesFilter(): void {
    // Custom dropdown menu options
    $('[data-filter]').on('click', (event: JQuery.Event<HTMLElement, null>) => {
      const filterType: string = $(event.target).data('filter');
      const logRows: JQuery<HTMLElement> = $('#battle-logs').children();
      if (filterType === 'all') {
        logRows.filter('[data-filterable]').removeClass('d-none');
      } else {
        logRows.filter('[data-filterable]').removeClass('d-none');
        logRows.filter(`[data-battletype-filter != "${filterType}"]`).addClass('d-none');
      }
    });

    $('.checkbox-filter').change(() => {
      const selectors: string[] = [];
      $('.checkbox-filter:checked').each((i: number, element: HTMLInputElement) => {
        const checkBoxState: string | number | string[] = $(element).val();
        selectors.push(`[data-${checkBoxState}]`);
      });
      const selector: string = selectors.join('');

      $(`[data-filterable]:not(${selector})`).addClass('d-none');
      $(selector).removeClass('d-none');

      if (!selector.length) {
        $('[data-filterable]').removeClass('d-none');
      }
    });
  }

  public sortBattles(): void {
    $('[data-sort]').on('click', (event: JQuery.Event<HTMLElement, null>) => {
      const sortType: string = $(event.target).data('sort');
      const sortedDivs: HTMLElement[] = this.battles.sort((a: HTMLElement, b: HTMLElement) => {
        const winRateA: number = parseFloat($(a).data(sortType));
        const winRateB: number = parseFloat($(b).data(sortType));

        return (winRateA < winRateB) ? 1 : (winRateA > winRateB) ? -1 : 0;
      });

      $('.battle-log-container').html();
      $('.battle-log-container').append(sortedDivs);
    });
  }

  public changeBattleType(): void {
    $('[data-battletype]').on('click', (event: JQuery.Event<HTMLElement, null>) => {
      const battletype: string = $(event.target).data('battletype');
      const targetUrl: string = `/decks/${battletype}`;
      window.location.href = targetUrl;
    });
  }

  public changeChallengeType(): void {
    $('[data-challenge]').on('click', (event: JQuery.Event<HTMLElement, null>) => {
      const challengeType: string = $(event.target).data('challenge');
      const targetUrl: string = challengeType === 'all' ? '/decks/challenge' : `/decks/challenge/${challengeType}`;
      window.location.href = targetUrl;
    });
  }

  public changeBattleArena(): void {
    $('[data-arena]').on('click', (event: JQuery.Event<HTMLElement, null>) => {
      const arena: string = $(event.target).data('arena');
      const targetUrl: string = arena === 'all' ? '/decks/pvp' : `/decks/pvp/${arena}`;
      window.location.href = targetUrl;
    });
  }
}
