// tslint:disable-next-line:no-import-side-effect
import 'devbridge-autocomplete';
// tslint:disable-next-line:no-import-side-effect
import 'owl.carousel';
import PerfectScrollbar from 'perfect-scrollbar';

/**
 * Player / Clan search bar with autocomplete
 */
export class SearchBar {
    private infoPanelDropdown: JQuery<HTMLElement>;
    private infoPanelContainer: JQuery<HTMLElement>;
    private ps: PerfectScrollbar;
    private domain: string = '';
    private cdnUrl: string = '/img/clash-royale';
    private badgeBaseUrl: string = `${this.cdnUrl}/badges`;
    private searchType: string = 'name'; // 'hashtag' or 'name'
    private searchTarget: string = 'player'; // Clan or player
    private searchButton: JQuery<HTMLElement>;
    private searchParam: JQuery<HTMLElement>;

    constructor() {
        this.infoPanelDropdown = $('#infoPanelDropdown');
        this.infoPanelContainer = $('#infoPanelContainer');
        this.searchButton = $('.search-button');
        this.searchParam = $('#searchParam');
        this.infoPanel();
        this.input();
        this.headerSearch();
        this.autocomplete();
        this.closeOnClickOutside();
        this.bindSearchButtonClick();
        this.ps = new PerfectScrollbar(
          '.autocomplete-suggestions',
          {
            maxScrollbarLength: 76
          }
        );
    }

    public input(): void {
        $('#searchParam').on('focus', (e: JQuery.Event<HTMLInputElement, null>) => {
          $(e.target).closest('.search-bar').addClass('selected');
        }).on('blur', (e: JQuery.Event<HTMLInputElement, null>) => {
          $(e.target).closest('.search-bar').removeClass('selected');
        });
    }

    public getSearchType(): {} {
        const searchType: string = <string>$('#searchConceptParam').val();
        let target: string = 'players';
        let filter: string = 'name';

        if (searchType.match(/^clan/)) {
            target = 'clans';
        }

        if (searchType.match(/hashtag$/)) {
            filter = 'hashtag';
        }

        this.searchTarget = target;
        this.searchType = filter;

        return {
            target,
            filter
        };
    }

    public getProfileUrl(tag: string): string {
      const searchType: {target: string} = <{target: string}>this.getSearchType();

      return `/${searchType.target}/${tag}`;
    }

    public selectEntry(suggestion): void {
      window.location.href = this.getProfileUrl(suggestion.data.tag);
    }

    public renderSuggestions(suggestion, currentValue): string {
      // Do not replace anything if the current value is empty
      if (!currentValue) {
          return suggestion.value;
      }
      const data = suggestion.data;
      const pattern: string = `(${currentValue.replace(/[|\\{}()[\]^$+*?.]/g, '\\$&')})`;
      const highlightedName: string = suggestion.value
        .replace(new RegExp(pattern, 'gi'), '<span>$1</span>')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/&lt;(\/?span)&gt;/g, '<$1>');

      if (this.searchTarget === 'players') {
        const clan: string = data.clan != null ? `, <span class="clan-name">${data.clan.name}</span>` : '';
        const badgeId: number = data.clan != null && data.clan.badgeId !== undefined ? data.clan.badgeId : 0;

        return `
          <span class="autocomplete-suggestion-details p">
            <img src="${this.badgeBaseUrl}/${badgeId}-small.png" class="autocomplete-suggestion-avatar">
            ${highlightedName}
            ${clan}
          </span>
          <span class="autocomplete-suggestion-trophies">
            <span>
              ${data.trophies}
            </span>
          </span>`;
      } else {
        const badgeId: number = data.badgeId ? data.badgeId : 0;

        return `
          <span class="autocomplete-suggestion-details p">
            <img src="${this.badgeBaseUrl}/${badgeId}-small.png" class="autocomplete-suggestion-avatar">
            ${highlightedName}
          </span>
          <span class="autocomplete-suggestion-trophies">
            <span>
              ${data.clanScore}
            </span>
          </span>`;
      }
    }

    public onSearchStart(): void {
        $('.search-bar').addClass('loading');
    }

    public onSearchComplete(query, suggestions): void {
        $('.search-results-summary')
          .html(`<strong>${suggestions.length}</strong> Results for <strong>"${query}"</strong>`)
          .addClass('show');
        $('.search-bar').removeClass('loading');
        this.ps.update();
    }

    public onHide(): void {
        $('.search-results-summary').removeClass('show');
    }

    public lookup = (query: string, done: (results: AutocompleteResponse) => void): void => {
      const searchType: {target: string, filter: string} = <{target: string, filter: string}>this.getSearchType();
      const autocompleteUrl: string = `${this.domain}/${searchType.target}/autocomplete`;

      $.post(
        autocompleteUrl,
        {
          searchType: searchType.filter,
          query
        },
        done
      );
    }

    public autocomplete(): void {
      this.searchParam.autocomplete({
        lookup: this.lookup,
        minChars: 2,
        dataType: 'json',
        type: 'POST',
        deferRequestBy: 200,
        appendTo: $('.search-results-entries'),
        onSelect: this.selectEntry.bind(this),
        formatResult: this.renderSuggestions.bind(this),
        onSearchStart: this.onSearchStart.bind(this),
        onSearchComplete: this.onSearchComplete.bind(this),
        onHide: this.onHide.bind(this)
      });

      this.searchParam.on('blur', this.onHide);
      this.searchParam.on('keyup', (event: JQuery.Event<HTMLInputElement, null>) => {
        const param: string = <string>$(event.currentTarget).val();
        if ($.trim(param).length < 2) {
          this.onHide();
        }
      });
    }

    public bindSearchButtonClick(): void {
      this.searchButton.popover({
        title: this.getSearchErrorTitle,
        content: this.getSearchErrorContent,
        trigger: 'manual'
      });

      this.searchButton.click(this.onSearchButtonClicked);

      this.searchButton.focusout((event: JQuery.Event<HTMLElement, null>) => {
        const focusLostButton: JQuery<HTMLElement> = $(event.target);
        focusLostButton.popover('hide');
      });
    }

    private onSearchButtonClicked = (event: JQuery.Event<HTMLElement, null>): void => {
      this.getSearchType();
      if (this.searchType === 'hashtag') {
        const target: string = this.searchTarget;
        const hashtag: string = this.normalizeHashtag(<string>this.searchParam.val());
        if (hashtag.length === 0) {
          // Validation error! Show hint

          return;
        }
        const targetUrl: string = `/${target}/${hashtag}`;

        window.location.href = targetUrl;
      } else if (this.searchType === 'name') {
        // Validation error! Show hint.
      }
    }

    private getSearchErrorTitle = (): string => {
      return this.getSearchError().title;
    }

    private getSearchErrorContent = (): string => {
      return this.getSearchError().content;
    }

    private getSearchError = (): { title: string; content: string } => {
      const input: string = <string>this.searchParam.val();
      if (input.length === 0) {
        return {
          title: 'Empty input',
          content: 'Text input is empty.'
        };
      }

      if (this.searchType === 'name') {
        return {
          title: 'Select autocomplete item',
          content: 'Please select an item from the autocomplete suggestion list. If there were no results, please search using the hashtag.'
        };
      }

      return {
        title: 'Unknown error',
        content: `Invalid search with an unknown reason. Search type is ${this.searchType}`
      };
    }

    private closeOnClickOutside(): void {
      $('body').on('click', (e: JQuery.Event<HTMLElement, null>) => {
        let clickedOnSearchBar: boolean = false;
        let clickedOnSearchButton: boolean = false;

        if ($(e.target).hasClass('search-bar') || $(e.target).parents('.search-bar').length) {
          clickedOnSearchBar = true;
        }

        if ($(e.target).hasClass('search-button') || $(e.target).parents('.search-button').length) {
          clickedOnSearchButton = true;
        }

        if (!clickedOnSearchBar && !clickedOnSearchButton) {
          $('.search-bar.show').removeClass('show');
          $('.navbar-nav.hide').removeClass('hide');
        }
      });
    }

    private infoPanel(): void {
      $(document).on('click', '#infoBtn', (e: JQuery.Event<HTMLElement, null>) => {
        this.infoPanelContainer.toggleClass('show');
        this.infoPanelContainer.siblings('.dropdown-menu').toggleClass('show');
      });

      $('body').on('click', (e: JQuery.Event<HTMLElement, null>) => {
        if (!this.infoPanelDropdown.is(e.target) &&
          this.infoPanelDropdown.has(e.target).length === 0 &&
          $('.show').has(e.target).length === 0) {
            this.infoPanelDropdown.removeClass('show').parent().removeClass('show');
        }
      });

      this.infoPanelDropdown.on('refreshed.owl.carousel ', (e: JQuery.Event<EventTarget, null>) => {
        $(e.target).find('.owl-item').css({opacity: 1});
      });

      this.infoPanelDropdown.owlCarousel({
          items: 1,
          nav: false,
          dots: true
      });
  }

  private headerSearch(): void {
    const headerSearchbar: JQuery<HTMLElement> = $('.search-bar--header');
    $(document).on('click', '.search-button--dark', (event: JQuery.Event<HTMLElement, null>) => {
      headerSearchbar.addClass('show');
      $('.navbar-nav').addClass('hide');
      this.searchParam.focus();
    });
  }

  private normalizeHashtag(hashtag: string): string {
    return hashtag.trim().toUpperCase()
      .replace('#', '')
      .replace(/O/g, '0'); // replace capital O with zero
  }
}
