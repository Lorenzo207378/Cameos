import assert from 'node:assert/strict';
import test from 'node:test';
import { IndexedDBService, STORES } from '../src/storage/IndexedDBService.js';
import { SeriesRepository } from '../src/repository/series/SeriesRepository.js';
import { SeriesViewModel } from '../src/viewmodel/series/SeriesViewModel.js';
import { SeriesBackend } from '../src/backend/series/SeriesBackend.js';
import { findUpcomingSeason } from '../src/backend/series/upcomingSeason.js';
import { Series } from '../src/models/Series.js';
import { isMediaUpcoming } from '../src/models/utils/modelUtils.js';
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
  assert.equal(sectionsIt[0].items[0].id, 1);
  assert.equal(sectionsIt[1].items[0].id, 2);
  assert.equal(sectionsIt[kidsIdx].items[0].id, 3);

  // Every section must have distinct, localized, non-empty title and subtitle in both IT and EN
  for (const [lang, sections] of [['it', sectionsIt], ['en', sectionsEn]]) {
    for (const section of sections) {
      assert.ok(section.title && !section.title.startsWith('carousels.'), `${lang}.${section.key} missing localized title`);
      assert.ok(section.subtitle && !section.subtitle.startsWith('carousels.'), `${lang}.${section.key} missing localized subtitle`);
      assert.notEqual(section.title.toLowerCase(), section.subtitle.toLowerCase(), `${lang}.${section.key} subtitle must not repeat title`);
    }
  }
});

test('SeriesViewModel: loadTrendingSeries defaults to onlyReleased:true and revisit in same language never flashes loading:true', async () => {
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

  // Direct call to loadTrendingSeries (like retry) must default onlyReleased:true matching MovieViewModel
  await vm.loadTrendingSeries();
  assert.equal(trendingCalls.length, 1);
  assert.equal(trendingCalls[0].timeWindow, 'month');
  assert.equal(trendingCalls[0].onlyReleased, true);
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

test('SeriesBackend.getUpcomingSeries uses bilingual discoverTv for returning series and avoids hardcoded Italian season labels', async () => {
  let discoverTvCalled = false;
  const backend = new SeriesBackend(/** @type {any} */ ({
    async getUpcomingSeries() {
      return { page: 1, total_pages: 1, total_results: 0, results: [] };
    },
    async discoverTv() {
      discoverTvCalled = true;
      return {
        page: 1,
        total_pages: 1,
        total_results: 1,
        results: [{ id: 50, names: { it: 'Serie IT', en: 'Series EN' }, first_air_date: '2020-01-01' }]
      };
    },
    async fetch() {
      return {
        status: 'Returning Series',
        first_air_date: '2020-01-01',
        seasons: [{ season_number: 3, name: 'Stagione 3', air_date: '2099-06-01' }]
      };
    }
  }));

  const res = await backend.getUpcomingSeries({ page: 1, language: 'it-IT' });
  assert.equal(discoverTvCalled, true, 'Returning series must use bilingual discoverTv');
  assert.equal(res.results.length, 1);
  assert.equal(res.results[0].getName('it'), 'Serie IT');
  assert.equal(res.results[0].getName('en'), 'Series EN');
  assert.deepEqual(res.results[0].upcomingSeason, { seasonNumber: 3, name: null, airDate: '2099-06-01' });

  // Custom season titles are preserved while generic or missing labels defer to localized UI formatting
  assert.equal(
    findUpcomingSeason({ firstAirDate: '2020-01-01' }, { seasons: [{ season_number: 2, name: 'Season 2', air_date: '2099-01-01' }] }, '2030-01-01')?.name,
    null
  );
  assert.equal(
    findUpcomingSeason({ firstAirDate: '2020-01-01' }, { next_episode_to_air: { season_number: 4, episode_number: 1, air_date: '2099-01-01' } }, '2030-01-01')?.name,
    null
  );
  assert.equal(
    findUpcomingSeason({ firstAirDate: '2020-01-01' }, { seasons: [{ season_number: 2, name: 'Final Chapter', air_date: '2099-01-01' }] }, '2030-01-01')?.name,
    'Final Chapter'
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

  // Offline cached upcoming query filters out series whose upcomingSeason already aired while keeping future ones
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
