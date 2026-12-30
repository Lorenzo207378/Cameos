/** Category query configuration shared by Backends and ViewModels (ordered to match visual priority). */
export const MOVIE_CATEGORY_CONFIG = Object.freeze({
  upcoming: { isUpcoming: true },
  animation: { genreId: 16 },
  adventure: { genreId: 12 },
  action: { genreId: 28 },
  comedy: { genreId: 35 },
  crime: { genreId: 80 },
  drama: { genreId: 18 },
  sciFi: { genreId: 878 },
  fantasy: { genreId: 14 },
  horror: { genreId: 27 },
  romance: { genreId: 10749 },
  sagas: { genreId: '28,12', additionalParams: { 'vote_count.gte': 500 } },
  thriller: { genreId: 53 },
  war: { genreId: 10752 }
});

export const SERIES_CATEGORY_CONFIG = Object.freeze({
  upcoming: { isUpcoming: true },
  crime: { genreId: 80 },
  drama: { genreId: 18 },
  comedy: { genreId: 35 },
  sciFiFantasy: { genreId: 10765 },
  animation: { genreId: 16 },
  mystery: { genreId: 9648 },
  actionAdventure: { genreId: 10759 },
  family: { genreId: 10751 },
  kids: { genreId: 10762 },
  warPolitics: { genreId: 10768 },
  western: { genreId: 37 },
  soap: { genreId: 10766 },
  talk: { genreId: 10767 }
});
