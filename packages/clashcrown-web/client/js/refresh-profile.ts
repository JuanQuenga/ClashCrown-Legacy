import { IRestError } from './types';

/**
 * Class for refreshing Player or ClanProfiles
 */
export class RefreshProfile {
  private readonly baseUrl: string = '';
  private tag: string;
  private route: string;
  private refreshButton: JQuery<HTMLElement>;
  private spanElement: JQuery<HTMLElement>;
  private buttonText: string;

  constructor() {
    this.refreshButton = $('.refresh-profile');
    this.tag = this.refreshButton.data('tag');
    this.route = this.refreshButton.data('route');
    this.spanElement = this.refreshButton.find('span');
    this.buttonText = this.spanElement.text();

    // Bind event handler
    this.refreshButton.click(this.onRefreshButtonClick);
  }

  /**
   * Trigger profile refresh
   */
  private onRefreshButtonClick = (): void => {
    // Lets disable the button so that the user knows it should not be clicked twice
    this.refreshButton.prop('disabled', true);

    // Show loading spinner and hide refresh icon
    $('.refresh-waiting').addClass('d-none');
    $('.refresh-active').removeClass('d-none');

    // Update button text
    this.spanElement.text('Loading...');

    const refreshUrl: string = `${this.baseUrl}/${this.route}/refresh/${this.tag}`;
    $.ajax({
      url: refreshUrl,
      dataType: 'json',
      type: 'GET',
      beforeSend: this.onRequestStarted,
      success: this.onProfileSuccessfullyRefreshed,
      timeout: 30 * 1000,
      error: this.onProfileRefreshErrored
    });
  }

  private onProfileSuccessfullyRefreshed = (): void => {
    location.reload();
  }

  private onProfileRefreshErrored = (jqXHR: JQueryXHR, textStatus: string, errorThrown: string): void => {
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
    this.refreshButton.prop('disabled', false);
    this.spanElement.text(this.buttonText);

    // Remove loading spinner and show refresh icon
    $('.refresh-waiting').removeClass('d-none');
    $('.refresh-active').addClass('d-none');

    // Fade In Text response and remove it after 5s again
    $('span.api-response').text(errorMessage).fadeIn('fast').show();
    setTimeout(
      () => {
        $('span.api-response').text(errorMessage).fadeOut('fast', () => $(this).remove());
      },
      5000
    );
  }

  private onRequestStarted = (jqXHR: JQueryXHR, settings: {}): void => {
    // Before going ahead make sure the response text will be removed.
    $('span.api-response').text('');
  }
}
