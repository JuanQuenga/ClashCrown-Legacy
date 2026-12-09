/**
 * Page Footer
 */
export class Footer {
  private footer: JQuery<HTMLElement>;
  private spacer: JQuery<HTMLElement>;
  private registeredListener: boolean;
  private documentHeight: number;
  private windowHeight: number;

  constructor() {
    this.footer = $('.footer--chests');
    if (!this.footer.length) { return; }
    this.spacer = $('.footer-spacer');
    this.registeredListener = false;
    this.onWindowResize();
    this.checkDeviseWidth.call(this);
  }

  onWindowResize() {
    this.documentHeight = $(document).outerHeight(true);
    this.windowHeight = $(window).height();

    $(window).on('resize', () => {
      this.documentHeight = $(document).outerHeight(true);
      this.windowHeight = $(window).height();

      this.checkDeviseWidth.call(this);
    });
  }

  checkDeviseWidth() {
    if ($(window).width() > 1200) {
      this.registerScrollListener.call(this);
    } else {
      this.unregisterScrollListener.call(this);
    }
  }

  registerScrollListener() {
    if (this.registeredListener) {
      return;
    }
    this.registeredListener = true;

    $(window).on('scroll', this.scrollListener.bind(this));
  }

  unregisterScrollListener() {
    if (!this.registeredListener) {
      return;
    }
    this.registeredListener = false;

    $(window).off('scroll', this.scrollListener);
  }

  scrollListener() {
    this.checkPosition.call(this);
  }

  checkPosition() {
    const windowTop = $(window).scrollTop();
    const sum = windowTop + this.windowHeight;
    if (sum >= this.documentHeight) {
      this.footer.addClass('static');
      this.spacer.addClass('d-none');
    } else {
      this.footer.removeClass('static');
      this.spacer.removeClass('d-none');
    }
  }
}
