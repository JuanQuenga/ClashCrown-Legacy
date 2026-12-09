/**
 * Navigation / header bar
 */
export class SiteHeader {
  private header: JQuery<HTMLElement>;
  private navbarToggler: JQuery<HTMLElement>;
  private navbar: JQuery<HTMLElement>;
  private headerPosition: JQueryCoordinates;
  private headerClass: string;
  private navbarClass: string;

  constructor() {
    if (!$('#siteHeader').length) {
      return;
    }
    this.header = $('#siteHeader');
    this.navbarToggler = $('.hamburger');
    this.navbar = $('.navbar-collapse');
    this.headerPosition = this.header.position();
    this.headerClass = 'dark';
    this.navbarClass = 'activated';
    this.checkHeaderPosition();
    this.scroll();
    this.events();
  }

  private events(): void {
    $(document).on('click', '.hamburger', (e: JQuery.Event<EventTarget, null>) => {
      e.preventDefault();
      this.navbar.toggleClass(this.navbarClass);
      $('body').toggleClass('overflow-hidden');
      this.navbarToggler.toggleClass('is-active');

      if (this.navbar.hasClass(this.navbarClass)) {
        this.navbar.find('.navbar-nav').scrollTop(0);
      }
    });
  }

  private scroll(): void {
    $(window).scroll(() => {
      this.checkHeaderPosition();
    });
  }

  private checkHeaderPosition(): void {
    const windowPos: number = $(window).scrollTop();
    if (windowPos > this.headerPosition.top) {
      this.header.addClass(this.headerClass);
    } else {
      this.header.removeClass(this.headerClass);
    }
  }
}
