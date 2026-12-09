// tslint:disable-next-line:no-import-side-effect
import 'bootstrap';
import { Charts } from './charts';
import { Filters } from './filters';
import { FindBestDeck } from './find-best-deck';
import { Footer } from './footer';
import { SiteHeader } from './header';
import { RefreshProfile } from './refresh-profile';
import { SearchBar } from './search-bar';

/**
 * Index test file
 */
$(() => {
  // TODO: Attach fastclick
  const siteHeader: SiteHeader = new SiteHeader();
  const footer: Footer = new Footer();
  const filters: Filters = new Filters();
  const searchBar: SearchBar = new SearchBar();
  const charts: Charts = new Charts();
  const refreshProfile: RefreshProfile = new RefreshProfile();
  const findBestDeck: FindBestDeck = new FindBestDeck();

  // tslint:disable-next-line:no-jquery-raw-elements
  $('.owl-carousel-el').owlCarousel({
    items: 1,
    nav: true,
    dots: false,
    loop: false,
    navText: [
      '<svg class="icon icon--arrow"><use xlink:href="#shape-arrow"></use></svg>',
      '<svg class="icon icon--arrow"><use xlink:href="#shape-arrow"></use></svg>'
    ]
  });
});
