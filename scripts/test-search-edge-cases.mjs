import assert from 'node:assert/strict';
import test from 'node:test';
import { SearchViewModel } from '../src/viewmodel/search/SearchViewModel.js';
import { getSharedSearchViewModel, resetSharedViewModels } from '../src/viewmodel/useViewModel.js';
import { Movie } from '../src/models/Movie.js';
import { Series } from '../src/models/Series.js';
import { translations } from '../src/utils/language/translations.js';
import { setOnlineOverride } from '../src/utils/network/networkStatus.js';

function createFixture() {
  const calls = [];
  const makeMedia = (type, Model) => ({
    [type === 'movie' ? 'searchMovies' : 'searchSeries']: async (params = {}) => {
      calls.push({ kind: 'media', type, ...params });
      const isEn = String(params.language || '').startsWith('en');
      return {
        page: params.page,
        total_pages: 2,
        results: [
          new Model({
            id: params.page,
            title: isEn ? `Movie ${params.page} EN` : `Film ${params.page} IT`,
            name: isEn ? `Series ${params.page} EN` : `Serie ${params.page} IT`,
            popularity: 10
          })
        ]
      };
    }
  });

  let failPeoplePage2 = false;
  const people = {
    searchPeople: async (params = {}) => {
      calls.push({ kind: 'people', ...params });
      if (params.page === 2 && failPeoplePage2) {
        throw new Error('Transient people network error');
      }
      return {
        page: params.page,
        total_pages: 2,
        results: [
          { id: params.page * 10 + 1, name: `Actor P${params.page}`, knownForDepartment: 'Acting' },
          { id: params.page * 10 + 2, name: `Director P${params.page}`, knownForDepartment: 'Directing' }
        ]
      };
    }
  };

  const vm = new SearchViewModel({ movies: makeMedia('movie', Movie), series: makeMedia('tv', Series), people });
  return {
    vm,
    calls,
    setFailPeoplePage2: (value) => { failPeoplePage2 = value; }
  };
}

test('SearchViewModel starts with loading=false and populates titleKey on all static sections', async () => {
  const { vm } = createFixture();
  assert.equal(vm.state.loading, false);
  assert.equal(vm.state.hasSearched, false);

  await vm.search({ query: 'nolan', filter: 'all', language: 'it-IT' });
  const titleKeys = Object.fromEntries(vm.state.sections.map((section) => [section.id, section.titleKey]));
  assert.deepEqual(titleKeys, {
    movie: 'nav.movies',
    tv: 'nav.tvSeries',
    actor: 'search.actors',
    director: 'search.directors'
  });
});

test('failed people page append recovers cleanly on retry and supports options-object search idempotency', async () => {
  const { vm, calls, setFailPeoplePage2 } = createFixture();
  await vm.search({ query: 'nolan', filter: 'all', language: 'it-IT' });
  const callsAfterFirstSearch = calls.length;
  // Same request without force is an idempotent no-op
  await vm.search({ query: 'nolan', filter: 'all', language: 'it-IT' });
  assert.equal(calls.length, callsAfterFirstSearch);

  setFailPeoplePage2(true);
  await vm.searchPeople('actor', { append: true });
  assert.ok(vm.state.categoryPagination.actor.error);
  assert.equal(vm.state.categoryResults.actor.length, 1);

  setFailPeoplePage2(false);
  await Promise.all([vm.searchPeople('actor', { append: true }), vm.searchPeople('director', { append: true })]);
  assert.equal(vm.state.categoryPagination.actor.error, null);
  assert.equal(vm.state.categoryPagination.director.error, null);
  assert.equal(vm.state.categoryResults.actor.length, 2);
  assert.equal(vm.state.categoryResults.director.length, 2);
  assert.equal(Object.values(vm.state.categoryPagination).some((p) => Boolean(p?.error)), false);
});

test('retrySearch re-invokes all repositories in the preserved language without forwarding force', async () => {
  const { vm, calls } = createFixture();
  await vm.search({ query: 'nolan', filter: 'all', language: 'en-US' });
  assert.ok(calls.length > 0);
  assert.ok(calls.every((call) => call.force === undefined));

  const beforeAppend = calls.length;
  await vm.searchMedia('movie', { append: true });
  assert.ok(calls.slice(beforeAppend).every((call) => call.force === undefined));

  const beforeRetry = calls.length;
  await vm.retrySearch();
  const retryCalls = calls.slice(beforeRetry);
  assert.ok(retryCalls.length >= 4);
  assert.ok(retryCalls.every((call) => call.force === undefined && call.language === 'en-US'));
});

test('search syncs connectivity before checking _lastSearchKey', async () => {
  const { vm, calls } = createFixture();
  try {
    setOnlineOverride(true);
    await vm.search({ query: 'nolan', filter: 'title', language: 'it-IT' });
    const countOnline = calls.length;
    assert.equal(vm.state.isOffline, false);

    // Same query while connectivity stays online is idempotent
    await vm.search({ query: 'nolan', filter: 'title', language: 'it-IT' });
    assert.equal(calls.length, countOnline);

    // Flip global connectivity without calling vm.updateConnectivity() first (simulates unmounted return)
    setOnlineOverride(false);
    await vm.search({ query: 'nolan', filter: 'title', language: 'it-IT' });
    assert.equal(vm.state.isOffline, true);
    assert.ok(calls.length > countOnline);
  } finally {
    setOnlineOverride(null);
  }
});

test('empty query invalidates an in-flight search without loading flicker or stale restoration', async () => {
  let resolveSlow;
  let rejectSlow;
  const slowMovies = {
    searchMovies: () => new Promise((resolve, reject) => {
      resolveSlow = resolve;
      rejectSlow = reject;
    })
  };
  const series = { searchSeries: async () => ({ page: 1, total_pages: 0, results: [] }) };
  const people = { searchPeople: async () => ({ page: 1, total_pages: 0, results: [] }) };
  const vm = new SearchViewModel({ movies: slowMovies, series, people });

  const slowPromise = vm.search({ query: 'slow', filter: 'title', language: 'it-IT' });
  assert.equal(vm.state.loading, true);

  await vm.search({ query: '   ', filter: 'all', language: 'it-IT' });
  assert.equal(vm.state.loading, false);
  assert.equal(vm.state.hasSearched, false);
  assert.equal(vm.state.error, null);
  assert.deepEqual(vm.state.sections, []);

  resolveSlow({ page: 1, total_pages: 2, results: [new Movie({ id: 99, title: 'Stale' })] });
  await slowPromise;
  assert.equal(vm.state.loading, false);
  assert.equal(vm.state.hasSearched, false);
  assert.equal(vm.state.error, null);
  assert.deepEqual(vm.state.sections, []);
  assert.equal(vm.state.categoryResults.movie, undefined);

  // Also verify stale rejection cannot overwrite empty state
  const failingPromise = vm.search({ query: 'fail', filter: 'title', language: 'it-IT' });
  await vm.search({ query: '', filter: 'all', language: 'it-IT' });
  rejectSlow(new Error('Late failure'));
  await failingPromise;
  assert.equal(vm.state.error, null);
  assert.equal(vm.state.hasSearched, false);
  assert.equal(vm.state.loading, false);
});

test('getSharedSearchViewModel returns a singleton cleared by resetSharedViewModels', () => {
  resetSharedViewModels();
  const first = getSharedSearchViewModel({ language: 'it-IT' });
  const second = getSharedSearchViewModel({ language: 'en-US' });
  assert.strictEqual(first, second);
  resetSharedViewModels();
  const third = getSharedSearchViewModel({ language: 'it-IT' });
  assert.notStrictEqual(first, third);
  resetSharedViewModels();
});

test('search labels are properly localized in IT and EN and search.genres is removed', () => {
  assert.equal(translations.it.search.all, 'Tutti');
  assert.equal(translations.en.search.all, 'All');
  assert.equal(translations.it.search.more, 'Altri risultati');
  assert.equal(translations.en.search.more, 'More results');
  assert.equal(translations.it.search.genres, undefined);
  assert.equal(translations.en.search.genres, undefined);
});
