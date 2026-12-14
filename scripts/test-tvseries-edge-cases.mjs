import assert from 'node:assert/strict';
import test from 'node:test';
import { IndexedDBService, STORES } from '../src/storage/IndexedDBService.js';
import { SeriesRepository } from '../src/repository/series/SeriesRepository.js';
import { SeriesViewModel } from '../src/viewmodel/series/SeriesViewModel.js';
import { SeriesBackend, findUpcomingSeason } from '../src/backend/series/SeriesBackend.js';
import { MovieBackend } from '../src/backend/movies/MovieBackend.js';
import { Series } from '../src/models/Series.js';
import { isMediaUpcoming } from '../src/models/utils/modelUtils.js';
import {
  TALK_SHOW_GENRE_ID,
  getExcludedGenresParam,
  isExcludedMedia
} from '../src/utils/media/mediaLabels.js';
import { SERIES_CATEGORY_CONFIG } from '../src/utils/media/mediaCategoryConfig.js';
import { getSeriesCarouselSections } from '../src/utils/media/mediaCategoryPresentation.js';
import { translate } from '../src/utils/language/translations.js';

test('SERIES_CATEGORY_CONFIG fetch order matches getSeriesCarouselSections visual order, places kids between family and warPolitics, and supports slice input', () => {
  const tIt = (key) => translate(key, 'it');
  const tEn = (key) => translate(key, 'en');

  const slice = {
    categorySeries: {
      upcoming: [new Series({ id: 1, name: 'Upcoming' })],
      crime: [new Series({ id: 2, name: 'Crime' })],
      kids: [new Series({ id: 3, name: 'Kids Show' })]
    }
  };

  const sectionsIt = getSeriesCarouselSections(slice, tIt);
  const sectionsEn = getSeriesCarouselSections(slice, tEn);
  const configKeys = Object.keys(SERIES_CATEGORY_CONFIG);
  const sectionKeys = sectionsIt.map((section) => section.key);

  assert.deepEqual(
    configKeys,
    sectionKeys,
    'Series fetch priority order must match visual display order 1:1'
  );

  // Kids must appear strictly after family and before warPolitics
  const familyIdx = sectionKeys.indexOf('family');
  const kidsIdx = sectionKeys.indexOf('kids');
  const warIdx = sectionKeys.indexOf('warPolitics');
  assert.ok(familyIdx > 0 && kidsIdx === familyIdx + 1 && warIdx === kidsIdx + 1, 'kids must be ordered right after family and before warPolitics');

  // Dead endpoint property must not remain in SERIES_CATEGORY_CONFIG
  for (const config of Object.values(SERIES_CATEGORY_CONFIG)) {
    assert.equal('endpoint' in config, false, `Unexpected dead endpoint property on ${config.key}`);
  }

  // Slice items resolved properly from categorySeries
  assert.equal(sectionsIt[0].key, 'upcoming');
  assert.equal(sectionsIt[0].items[0].id, 1);
  assert.equal(sectionsIt[1].key, 'crime');
  assert.equal(sectionsIt[1].items[0].id, 2);
  assert.equal(sectionsIt[kidsIdx].items[0].id, 3);

  // Series upcoming headers use series-specific copy (never movie copy)
  assert.equal(sectionsIt[0].title, 'Prossime Uscite & Nuove Stagioni');
  assert.equal(sectionsIt[0].subtitle, 'Anteprime, Nuove Serie & Grandi Ritorni');
  assert.equal(sectionsEn[0].title, 'Upcoming Series & New Seasons');
  assert.equal(sectionsEn[0].subtitle, 'New Shows, Premieres & Returning Hits');

  // Every section must have distinct, localized, non-empty title and subtitle in both IT and EN
  for (const [lang, sections] of [['it', sectionsIt], ['en', sectionsEn]]) {
    for (const section of sections) {
      assert.ok(section.title && !section.title.startsWith('carousels.'), `${lang}.${section.key} missing localized title`);
      assert.ok(section.subtitle && !section.subtitle.startsWith('carousels.'), `${lang}.${section.key} missing localized subtitle`);
      assert.notEqual(section.title.toLowerCase(), section.subtitle.toLowerCase(), `${lang}.${section.key} subtitle must not repeat title`);
    }
  }
});

test('SeriesViewModel: loadTrendingSeries forwards active language and revisit in same language never flashes loading:true', async () => {
  const trendingCalls = [];
  let shouldFail = false;
  let categoryCalls = 0;
  const repo = {
    async getTrendingSeries(params) {
      trendingCalls.push(params);
      return { page: 1, total_pages: 1, total_results: 1, results: [new Series({ id: 10, name: 'Trending' })] };
    },
    async getSeriesByCategory(_key, { page = 1 }) {
      categoryCalls += 1;
      if (shouldFail) throw new Error('Series category offline');
      return { page, total_pages: 5, results: [new Series({ id: page, name: `Crime ${page}` })] };
    }
  };

  const vm = new SeriesViewModel(/** @type {any} */ (repo), { language: 'it-IT' });

  // Direct call to loadTrendingSeries (like retry) forwards the active language cleanly
  await vm.loadTrendingSeries();
  assert.equal(trendingCalls.length, 1);
  assert.equal(trendingCalls[0].language, 'it-IT');

  // Revisit in same language preserves appended pages with 0 calls and never flashes loading:true
  await vm.loadSeriesFromCategory('crime', { language: 'it-IT' });
  await vm.loadSeriesFromCategory('crime', { append: true, language: 'it-IT' });
  assert.equal(vm.state.categorySeries.crime.length, 2);
  const callsBeforeRevisit = categoryCalls;
  const revisitLoading = [];
  const unsub = vm.subscribe(() => revisitLoading.push(vm.state.categoryPagination.crime?.loading));
  await vm.loadSeriesFromCategory('crime', { language: 'it-IT' });
  unsub();
  assert.equal(categoryCalls, callsBeforeRevisit);
  assert.equal(revisitLoading.length, 0, 'Series revisit with loaded items must never flash loading:true');

  // Failed forced refresh preserves existing items and clears loading
  shouldFail = true;
  await vm.loadSeriesFromCategory('crime', { language: 'it-IT', force: true });
  assert.equal(vm.state.categorySeries.crime.length, 2);
  assert.equal(vm.state.categoryPagination.crime.loading, false);
  assert.equal(vm.state.categoryPagination.crime.error, 'Series category offline');
});

test('SeriesBackend runs distinct _getNewUpcomingSeries (1 GET) and _getUpcomingSeasons (with_status=0) and combines them in getUpcomingSeries', async () => {
  let detailCalls = 0;
  let discoverParams = null;
  const backend = new SeriesBackend(/** @type {any} */ ({
    async getUpcomingSeries() {
      return {
        page: 1,
        total_pages: 1,
        total_results: 2,
        results: [
          { id: 10, name: 'New Future Show', first_air_date: '2099-03-01' },
          { id: 11, name: 'Already Aired', first_air_date: '2020-01-01' }
        ]
      };
    },
    async discoverTv(params) {
      discoverParams = params;
      return {
        page: 1,
        total_pages: 1,
        total_results: 1,
        results: [{ id: 50, names: { it: 'Serie IT', en: 'Series EN' }, first_air_date: '2020-01-01' }]
      };
    },
    async getTvSeriesSummary() {
      detailCalls += 1;
      return {
        status: 'Returning Series',
        first_air_date: '2020-01-01',
        seasons: [{ season_number: 3, name: 'Stagione 3', air_date: '2099-06-01' }]
      };
    }
  }));

  // 1. Brand-new upcoming series require 1 GET and zero per-item detail fetches
  const brandNew = await backend._getNewUpcomingSeries({ page: 1, language: 'it-IT' });
  assert.deepEqual(brandNew.results.map((s) => s.id), [10]);
  assert.equal(detailCalls, 0, '_getNewUpcomingSeries must not run per-item detail fetches');

  // 2. Returning upcoming seasons use discoverTv with with_status=0 and enrich season > 1 without hardcoded Italian labels
  const returning = await backend._getUpcomingSeasons({ page: 1, language: 'it-IT' });
  assert.equal(discoverParams?.with_status, '0', '_getUpcomingSeasons must filter Returning Series via with_status=0');
  assert.equal(detailCalls, 1);
  assert.equal(returning.results.length, 1);
  assert.equal(returning.results[0].getName('it'), 'Serie IT');
  assert.equal(returning.results[0].getName('en'), 'Series EN');
  assert.deepEqual(returning.results[0].upcomingSeason, { seasonNumber: 3, name: null, airDate: '2099-06-01' });

  // 3. Combined getUpcomingSeries runs both calls without enriching new series and includes both sets
  detailCalls = 0;
  const combined = await backend.getUpcomingSeries({ page: 1, language: 'it-IT' });
  assert.equal(detailCalls, 1, 'Combined getUpcomingSeries must only fetch details for returning season candidates');
  assert.deepEqual(combined.results.map((s) => s.id).sort((a, b) => a - b), [10, 50]);

  // Custom season titles are preserved while generic or missing labels defer to localized UI formatting
  assert.equal(
    findUpcomingSeason({ seasons: [{ season_number: 2, name: 'Season 2', air_date: '2099-01-01' }] }, '2030-01-01')?.name,
    null
  );
  assert.equal(
    findUpcomingSeason({ next_episode_to_air: { season_number: 4, episode_number: 1, air_date: '2099-01-01' } }, '2030-01-01')?.name,
    null
  );
  assert.equal(
    findUpcomingSeason({ seasons: [{ season_number: 2, name: 'Final Chapter', air_date: '2099-01-01' }] }, '2030-01-01')?.name,
    'Final Chapter'
  );
  assert.equal(
    findUpcomingSeason({ seasons: [{ season_number: 1, name: 'Premiere', air_date: '2099-01-01' }] }, '2030-01-01'),
    null
  );

  // loadUpcomingSeries stores upcoming strictly in categorySeries.upcoming without flat duplicates
  const vm = new SeriesViewModel(/** @type {any} */ ({
    async getUpcomingSeries({ page }) {
      return { page, total_pages: 1, results: [new Series({ id: 800, name: 'Upcoming Series', first_air_date: '2099-01-01' })] };
    }
  }));
  const upcoming = await vm.loadUpcomingSeries({ language: 'it-IT' });
  assert.equal(vm.state.categorySeries.upcoming.length, 1);
  assert.deepEqual(upcoming, vm.state.categorySeries.upcoming);
  assert.equal('upcomingSeries' in vm.state, false);
  assert.equal('crimeSeries' in vm.state, false);
});

test('isMediaUpcoming validates upcomingSeason.airDate against today and SeriesRepository filters expired returning seasons from cache', async () => {
  const today = '2026-11-24';

  // Future and same-day returning seasons remain upcoming; TBD without full date remains upcoming
  assert.equal(
    isMediaUpcoming({ firstAirDate: '2020-01-01', upcomingSeason: { seasonNumber: 3, airDate: '2026-11-25' } }, today),
    true
  );
  assert.equal(
    isMediaUpcoming({ firstAirDate: '2020-01-01', upcomingSeason: { seasonNumber: 3, airDate: '2026-11-24' } }, today),
    true
  );
  assert.equal(
    isMediaUpcoming({ firstAirDate: '2020-01-01', upcomingSeason: { seasonNumber: 3, airDate: null } }, today),
    true
  );

  // Expired returning season (airDate < today) on an already-aired series must NOT remain upcoming
  assert.equal(
    isMediaUpcoming({ firstAirDate: '2020-01-01', upcomingSeason: { seasonNumber: 3, airDate: '2026-11-23' } }, today),
    false
  );
  assert.equal(
    isMediaUpcoming({ first_air_date: '2020-01-01', upcoming_season: { season_number: 2, air_date: '2020-05-01' } }, today),
    false
  );

  // Offline cached upcoming_series query filters out series whose upcomingSeason already aired while keeping future ones
  const storage = new IndexedDBService();
  const repo = new SeriesRepository(/** @type {any} */ ({}), storage);
  const queryKey = repo.buildCacheKey('upcoming_series', { page: 1, language: 'it-IT' });
  await storage.put(STORES.QUERIES, {
    cacheKey: queryKey,
    data: {
      page: 1,
      total_pages: 1,
      total_results: 2,
      results: [
        new Series({ id: 1, name: 'Expired Returning', first_air_date: '2020-01-01', upcomingSeason: { seasonNumber: 3, airDate: '2020-06-01' } }),
        new Series({ id: 2, name: 'Future Returning', first_air_date: '2020-01-01', upcomingSeason: { seasonNumber: 4, airDate: '2099-06-01' } })
      ]
    }
  });
  repo.setOnlineOverride(false);
  const offline = await repo.getUpcomingSeries({ page: 1, language: 'it-IT' });
  assert.deepEqual(offline.results.map((series) => series.id), [2]);
});

test('Catalog discover endpoints apply without_genres while keeping talk shows in upcoming (new + returning) and the dedicated talk carousel', async () => {
  const tvCalls = [];
  const summaryIds = [];
  const seriesBackend = new SeriesBackend(/** @type {any} */ ({
    async discoverTv(params) {
      tvCalls.push({ op: 'discoverTv', params });
      return {
        page: 1,
        total_pages: 1,
        total_results: 6,
        results: [
          { id: 1, name: 'Pure Sitcom', genre_ids: [35], first_air_date: '2020-01-01' },
          { id: 2, name: 'Late Night Talk', genre_ids: [35, 10767], first_air_date: '2020-01-01' },
          { id: 30, name: 'Talk & News', genre_ids: [10767, 10763], first_air_date: '2020-01-01' },
          { id: 31, name: 'Talk Doc', genre_ids: [10767, 99], first_air_date: '2020-01-01' },
          { id: 32, name: 'Talk Clip', genre_ids: [10767], video: true, first_air_date: '2020-01-01' },
          { id: 33, name: 'Academy Awards Talk', genre_ids: [10767], first_air_date: '2020-01-01' }
        ]
      };
    },
    async getUpcomingSeries(params) {
      tvCalls.push({ op: 'getUpcomingSeries', params });
      return {
        page: 1,
        total_pages: 1,
        total_results: 4,
        results: [
          { id: 3, name: 'Future Talk', genre_ids: [10767], first_air_date: '2099-01-01' },
          { id: 4, name: 'Future News Talk', genre_ids: [10767, 10763], first_air_date: '2099-01-01' },
          { id: 5, name: 'Future Video', genre_ids: [18], video: true, first_air_date: '2099-01-01' },
          { id: 6, name: 'Oscars Preview', genre_ids: [10767], first_air_date: '2099-01-01' }
        ]
      };
    },
    async getTrendingTv(params) {
      tvCalls.push({ op: 'getTrendingTv', params });
      return {
        page: 1,
        total_pages: 1,
        total_results: 2,
        results: [
          { id: 10, name: 'Drama Hit', genre_ids: [18], first_air_date: '2020-01-01' },
          { id: 11, name: 'Talk Hit', genre_ids: [10767], first_air_date: '2020-01-01' }
        ]
      };
    },
    async getTvSeriesSummary(seriesId) {
      summaryIds.push(seriesId);
      return {
        status: 'Returning Series',
        seasons: [{ season_number: 2, name: 'Season 2', air_date: '2099-06-01' }]
      };
    }
  }));

  // Single source of truth for without_genres and isExcludedMedia allow-list
  assert.equal(getExcludedGenresParam('movie'), '99');
  assert.equal(getExcludedGenresParam('tv'), '99,10767,10764,10763');
  assert.equal(getExcludedGenresParam('tv', TALK_SHOW_GENRE_ID), '99,10764,10763');
  assert.equal(getExcludedGenresParam('movie', '28,12'), '99');
  assert.equal(isExcludedMedia({ genre_ids: [10767] }, TALK_SHOW_GENRE_ID), false);
  assert.equal(isExcludedMedia({ genre_ids: [10767, 10763] }, [TALK_SHOW_GENRE_ID]), true);
  assert.equal(isExcludedMedia({ genre_ids: [10767], video: true }, TALK_SHOW_GENRE_ID), true);
  assert.equal(isExcludedMedia({ name: 'Oscars Special', genre_ids: [10767] }, TALK_SHOW_GENRE_ID), true);

  // Standard category excludes talk shows both remotely and defensively
  const comedy = await seriesBackend.getSeriesByCategory('comedy', { page: 1, language: 'it-IT' });
  assert.equal(tvCalls[0].params.without_genres, '99,10767,10764,10763');
  assert.deepEqual(comedy.results.map((s) => s.id), [1]);

  // Dedicated talk carousel targets genre 10767 and keeps pure/comedy talk while still excluding news/doc/video/awards
  const talk = await seriesBackend.getSeriesByCategory('talk', { page: 1, language: 'it-IT' });
  assert.equal(tvCalls[1].params.with_genres, 10767);
  assert.equal(tvCalls[1].params.without_genres, '99,10764,10763');
  assert.deepEqual(talk.results.map((s) => s.id), [1, 2]);

  // Trending excludes talk shows both remotely (without_genres) and defensively
  const trending = await seriesBackend.getTrendingSeries({ language: 'it-IT' });
  assert.equal(tvCalls[2].params.without_genres, '99,10767,10764,10763');
  assert.deepEqual(trending.results.map((s) => s.id), [10]);

  // Upcoming (_getNewUpcomingSeries + _getUpcomingSeasons) retain talk shows while locally excluding news/doc/video/awards
  const newUpcoming = await seriesBackend._getNewUpcomingSeries({ page: 1, language: 'it-IT' });
  assert.equal(tvCalls[3].params.without_genres, '99,10764,10763');
  assert.deepEqual(newUpcoming.results.map((s) => s.id), [3]);

  const upcomingSeasons = await seriesBackend._getUpcomingSeasons({ page: 1, language: 'it-IT' });
  assert.equal(tvCalls[4].params.without_genres, '99,10764,10763');
  assert.equal(tvCalls[4].params.with_status, '0');
  assert.deepEqual(summaryIds, [1, 2], 'Excluded candidates must be filtered before calling getTvSeriesSummary');
  assert.deepEqual(upcomingSeasons.results.map((s) => s.id), [1, 2]);

  // Movies exclude documentaries (99) on categories, trending and upcoming
  const movieCalls = [];
  const movieBackend = new MovieBackend(/** @type {any} */ ({
    async discoverMovie(params) {
      movieCalls.push(params);
      return { page: 1, total_pages: 1, results: [{ id: 1, title: 'Action' }, { id: 2, title: 'Doc', genre_ids: [99] }] };
    },
    async getUpcomingMovies(params) {
      movieCalls.push(params);
      return { page: 1, total_pages: 1, results: [{ id: 3, title: 'Future', release_date: '2099-01-01' }] };
    },
    async getTrendingMovies(params) {
      movieCalls.push(params);
      return { page: 1, total_pages: 1, results: [{ id: 4, title: 'Hit', release_date: '2020-01-01' }] };
    }
  }));
  const actionMovies = await movieBackend.getMoviesByCategory('action', { page: 1, language: 'it-IT' });
  await movieBackend.getUpcomingMovies({ page: 1, language: 'it-IT' });
  await movieBackend.getTrendingMovies({ language: 'it-IT' });
  assert.deepEqual(actionMovies.results.map((m) => m.id), [1]);
  assert.ok(movieCalls.every((params) => params.without_genres === '99'));
});
