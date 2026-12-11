import assert from 'node:assert/strict';
import test from 'node:test';
import { IndexedDBService, STORES } from '../src/storage/IndexedDBService.js';
import { BaseRepository } from '../src/repository/BaseRepository.js';
import { MediaCatalogRepository } from '../src/repository/MediaCatalogRepository.js';
import { MovieRepository } from '../src/repository/movies/MovieRepository.js';
import { BaseViewModel } from '../src/viewmodel/base/BaseViewModel.js';
import { MediaCatalogViewModel, isValidNumericParam } from '../src/viewmodel/base/MediaCatalogViewModel.js';
import { useProfileLoader } from '../src/viewmodel/index.js';
import { MovieViewModel } from '../src/viewmodel/movies/MovieViewModel.js';
import { CameoViewModel } from '../src/viewmodel/cameos/CameoViewModel.js';
import { Movie } from '../src/models/Movie.js';
import { Cameo } from '../src/models/Cameo.js';
import { MOVIE_CATEGORY_CONFIG } from '../src/utils/media/mediaCategoryConfig.js';
import { getMovieCarouselSections } from '../src/utils/media/mediaCategoryPresentation.js';

test('MOVIE_CATEGORY_CONFIG fetch order matches getMovieCarouselSections visual order and supports slice input', () => {
  const t = (key) => key;
  const slice = {
    categoryMovies: {
      upcoming: [new Movie({ id: 1, title: 'Upcoming' })],
      animation: [new Movie({ id: 2, title: 'Anim' })]
    }
  };
  const sectionsFromSlice = getMovieCarouselSections(slice, t);
  assert.deepEqual(
    Object.keys(MOVIE_CATEGORY_CONFIG),
    sectionsFromSlice.map((section) => section.key),
    'Fetch priority order must match visual display order above the fold'
  );
  assert.equal(sectionsFromSlice[0].items.length, 1);
  assert.equal(sectionsFromSlice[1].items.length, 1);
  assert.deepEqual(sectionsFromSlice[2].items, []);
});

test('MediaCatalogViewModel.loadPagination: single-page load, same-language revisit without flash, error preservation and language switch', async () => {
  let shouldFail = false;
  let version = 1;
  let calls = 0;
  const repo = {
    async getMoviesByCategory(_categoryKey, { page = 1 }) {
      calls += 1;
      if (shouldFail) throw new Error('Refresh offline');
      return { page, total_pages: 5, results: [new Movie({ id: page, title: `Film v${version} P${page}` })] };
    }
  };
  const vm = new MovieViewModel(/** @type {any} */ (repo), { language: 'it-IT' });

  // Cold load MUST transition through loading:true -> loading:false and fetch 1 page
  const coldStates = [];
  const unsubCold = vm.subscribe(() => {
    coldStates.push(vm.state.categoryPagination.action?.loading);
  });
  await vm.loadMoviesFromCategory('action', { language: 'it-IT' });
  unsubCold();
  assert.ok(coldStates.includes(true), 'Initial empty load must set loading:true');
  assert.equal(vm.state.categoryPagination.action.loading, false);
  assert.equal(vm.state.categoryMovies.action.length, 1);

  // Append fetches 1 additional page
  await vm.loadMoviesFromCategory('action', { append: true, language: 'it-IT' });
  assert.equal(vm.state.categoryMovies.action.length, 2);
  assert.equal(vm.state.categoryPagination.action.page, 2);

  // Revisit in same language without force returns cached in-memory items with 0 calls and no loading flash
  const callsBeforeRevisit = calls;
  const revisitLoadingStates = [];
  const unsubRevisit = vm.subscribe(() => {
    revisitLoadingStates.push(vm.state.categoryPagination.action?.loading);
  });
  await vm.loadMoviesFromCategory('action', { language: 'it-IT' });
  unsubRevisit();
  assert.equal(calls, callsBeforeRevisit);
  assert.equal(revisitLoadingStates.length, 0);
  assert.equal(vm.state.categoryMovies.action.length, 2);

  // Failed forced refresh keeps existing items visible and records the error without hanging in loading
  shouldFail = true;
  await vm.loadMoviesFromCategory('action', { language: 'it-IT', force: true });
  assert.equal(vm.state.categoryMovies.action.length, 2, 'Displayed items must survive a failed refresh');
  assert.equal(vm.state.categoryPagination.action.loading, false);
  assert.equal(vm.state.categoryPagination.action.error, 'Refresh offline');

  // Language change MUST trigger loading:true and reset cleanly to page 1 in the new language
  shouldFail = false;
  version = 2;
  const langSwitchStates = [];
  const unsubLang = vm.subscribe(() => {
    langSwitchStates.push(vm.state.categoryPagination.action?.loading);
  });
  await vm.loadMoviesFromCategory('action', { language: 'en-US' });
  unsubLang();
  assert.ok(langSwitchStates.includes(true), 'Language switch must set loading:true');
  assert.equal(vm.state.categoryPagination.action.language, 'en-US');
  assert.equal(vm.state.categoryPagination.action.page, 1);
  assert.equal(vm.state.categoryMovies.action.length, 1);
  assert.equal(vm.state.categoryMovies.action[0].title, 'Film v2 P1');

  // Forced refresh (force: true) MUST trigger loading:true even in the same language
  const forceStates = [];
  const unsubForce = vm.subscribe(() => {
    forceStates.push(vm.state.categoryPagination.action?.loading);
  });
  await vm.loadMoviesFromCategory('action', { language: 'en-US', force: true });
  unsubForce();
  assert.ok(forceStates.includes(true), 'Forced refresh must set loading:true');
});

test('CameoViewModel: minimal BaseViewModel state and Cameo.getMediaTitle fallbacks', () => {
  const vm = new CameoViewModel(/** @type {any} */ ({}), { language: 'it-IT' });
  assert.ok(vm instanceof BaseViewModel);
  assert.equal(vm instanceof MediaCatalogViewModel, false);
  assert.equal('actorCameos' in vm.state, false);

  // Bilingual, legacy scalar and empty Cameo title fallbacks
  const bilingualCameo = new Cameo({
    id: 77,
    mediaId: 123,
    mediaType: 'movie',
    name: 'Cameo Star',
    character: 'Himself (uncredited)',
    mediaTitle: 'Il Film',
    mediaTitles: { it: 'Il Film', en: 'The Movie' }
  });
  assert.equal(bilingualCameo.isUncredited, true);
  assert.equal(bilingualCameo.getMediaTitle('it'), 'Il Film');
  assert.equal(bilingualCameo.getMediaTitle('en'), 'The Movie');

  const legacyCameo = new Cameo({ id: 1, name: 'Legacy', mediaTitle: 'Solo Stringa' });
  assert.equal(legacyCameo.getMediaTitle('en'), 'Solo Stringa');
  assert.equal(new Cameo({}).getMediaTitle('it'), null);
});

test('Architecture SRP: MediaCatalog hierarchy, non-overwriting list cache and upcoming grouped state', async () => {
  // Base classes stay focused and do not expose media-catalog methods
  assert.equal('loadPagination' in BaseViewModel.prototype, false);
  assert.equal('runSearch' in BaseViewModel.prototype, false);
  assert.equal('mapPaginatedResult' in BaseViewModel.prototype, false);
  assert.equal('_isEntityDetailLoading' in BaseViewModel.prototype, true);
  assert.equal('checkOnlineStatus' in BaseViewModel.prototype, false);
  assert.equal('mapPaginatedResult' in MediaCatalogViewModel.prototype, true);
  assert.equal('_isEntityDetailLoading' in MediaCatalogViewModel.prototype, true);
  assert.equal(isValidNumericParam('42'), true);
  assert.equal(isValidNumericParam('0', { allowZero: true }), true);
  assert.equal(isValidNumericParam('0'), false);
  assert.equal(typeof useProfileLoader, 'function');
  assert.equal('_executeMediaCatalogPage' in BaseRepository.prototype, false);
  assert.equal('_executeMediaSearch' in BaseRepository.prototype, false);
  assert.ok(new MovieViewModel() instanceof MediaCatalogViewModel);
  assert.ok(new MovieRepository() instanceof MediaCatalogRepository);

  // _cacheEntitiesFromList inserts isComplete:false only when absent and never overwrites existing records
  const storage = new IndexedDBService();
  let callCount = 0;
  const movieRepo = new MovieRepository(/** @type {any} */ ({
    async getTrendingMovies() {
      callCount += 1;
      return { page: 1, total_pages: 1, results: [new Movie({ id: 42, title: callCount === 1 ? 'First List' : 'Second List' })] };
    }
  }), storage);
  movieRepo.setOnlineOverride(true);
  await movieRepo.getTrendingMovies({ page: 1, language: 'it-IT', force: true });
  assert.equal((await storage.get(STORES.MOVIES, 'movie:42:it-IT')).isComplete, false);
  assert.equal((await storage.get(STORES.MOVIES, 'movie:42:it-IT')).data.title, 'First List');
  await movieRepo.getTrendingMovies({ page: 1, language: 'it-IT', force: true });
  assert.equal((await storage.get(STORES.MOVIES, 'movie:42:it-IT')).data.title, 'First List', 'List writes must not overwrite existing store entries');

  // loadUpcomingMovies stores upcoming strictly in categoryMovies.upcoming without flat duplicates
  const vm = new MovieViewModel(/** @type {any} */ ({
    async getUpcomingMovies({ page }) {
      return { page, total_pages: 1, results: [new Movie({ id: 700, title: 'Upcoming Film', release_date: '2099-01-01' })] };
    }
  }));
  const upcoming = await vm.loadUpcomingMovies({ language: 'it-IT' });
  assert.equal(vm.state.categoryMovies.upcoming.length, 1);
  assert.deepEqual(upcoming, vm.state.categoryMovies.upcoming);
  assert.equal('upcomingMovies' in vm.state, false);
  assert.equal('actionMovies' in vm.state, false);
});
