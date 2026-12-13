/** UI presentation helpers for movie and TV series category carousels and headers. */

/** @type {Array<any>} */
const EMPTY_ITEMS = [];

const MOVIE_SECTIONS = [
  { key: 'upcoming', titleKey: 'carousels.upcomingTitle', subtitleKey: 'carousels.upcomingSub' },
  { key: 'animation', titleKey: 'carousels.animationTitle', subtitleKey: 'carousels.animationSub' },
  { key: 'adventure', titleKey: 'carousels.adventureTitle', subtitleKey: 'carousels.adventureSub' },
  { key: 'action', titleKey: 'carousels.actionTitle', subtitleKey: 'carousels.actionSub' },
  { key: 'comedy', titleKey: 'carousels.movieComedyTitle', subtitleKey: 'carousels.movieComedySub' },
  { key: 'crime', titleKey: 'carousels.crimeTitle', subtitleKey: 'carousels.crimeSub' },
  { key: 'drama', titleKey: 'carousels.dramaTitle', subtitleKey: 'carousels.dramaSub' },
  { key: 'sciFi', titleKey: 'carousels.sciFiTitle', subtitleKey: 'carousels.sciFiSub' },
  { key: 'fantasy', titleKey: 'carousels.fantasyTitle', subtitleKey: 'carousels.fantasySub' },
  { key: 'horror', titleKey: 'carousels.horrorTitle', subtitleKey: 'carousels.horrorSub' },
  { key: 'romance', titleKey: 'carousels.romanceTitle', subtitleKey: 'carousels.romanceSub' },
  { key: 'sagas', titleKey: 'carousels.sagasTitle', subtitleKey: 'carousels.sagasSub' },
  { key: 'thriller', titleKey: 'carousels.thrillerTitle', subtitleKey: 'carousels.thrillerSub' },
  { key: 'war', titleKey: 'carousels.warTitle', subtitleKey: 'carousels.warSub' }
];

const SERIES_SECTIONS = [
  { key: 'upcoming', titleKey: 'carousels.tvUpcomingTitle', subtitleKey: 'carousels.tvUpcomingSub' },
  { key: 'crime', titleKey: 'carousels.crimeTitle', subtitleKey: 'carousels.crimeSub' },
  { key: 'drama', titleKey: 'carousels.tvDramaTitle', subtitleKey: 'carousels.tvDramaSub' },
  { key: 'comedy', titleKey: 'carousels.comedyTitle', subtitleKey: 'carousels.comedySub' },
  { key: 'sciFiFantasy', titleKey: 'carousels.sciFiTitle', subtitleKey: 'carousels.sciFiSub' },
  { key: 'animation', titleKey: 'carousels.animationTitle', subtitleKey: 'carousels.animationSub' },
  { key: 'mystery', titleKey: 'carousels.thrillerTitle', subtitleKey: 'carousels.thrillerSub' },
  { key: 'actionAdventure', titleKey: 'carousels.actionTitle', subtitleKey: 'carousels.actionSub' },
  { key: 'family', titleKey: 'carousels.familyTitle', subtitleKey: 'carousels.familySub' },
  { key: 'kids', titleKey: 'carousels.kidsTitle', subtitleKey: 'carousels.kidsSub' },
  { key: 'warPolitics', titleKey: 'carousels.warTitle', subtitleKey: 'carousels.warSub' },
  { key: 'western', titleKey: 'carousels.westernTitle', subtitleKey: 'carousels.westernSub' },
  { key: 'soap', titleKey: 'carousels.soapTitle', subtitleKey: 'carousels.soapSub' },
  { key: 'talk', titleKey: 'carousels.talkTitle', subtitleKey: 'carousels.talkSub' }
];

/**
 * Maps static section definitions to localized carousel section descriptors.
 * @param {Array<{ key: string, titleKey: string, subtitleKey: string }>} definitions
 * @param {Record<string, Array<any>> | undefined} itemsByKey
 * @param {(key: string) => string} t
 */
function buildCarouselSections(definitions, itemsByKey, t) {
  return definitions.map(({ key, titleKey, subtitleKey }) => ({
    key,
    title: t(titleKey),
    subtitle: t(subtitleKey),
    items: itemsByKey?.[key] ?? EMPTY_ITEMS
  }));
}

/**
 * Builds movie carousel sections from the current ViewModel data and translations.
 * @param {{ categoryMovies?: Record<string, Array<any>> } | null | undefined} movieVM
 * @param {(key: string) => string} t
 */
export function getMovieCarouselSections(movieVM, t) {
  return buildCarouselSections(MOVIE_SECTIONS, movieVM?.categoryMovies, t);
}

/**
 * Builds series carousel sections from the current ViewModel data and translations.
 * @param {{ categorySeries?: Record<string, Array<any>> } | null | undefined} seriesVM
 * @param {(key: string) => string} t
 */
export function getSeriesCarouselSections(seriesVM, t) {
  return buildCarouselSections(SERIES_SECTIONS, seriesVM?.categorySeries, t);
}
