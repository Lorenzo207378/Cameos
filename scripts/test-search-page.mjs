import assert from 'node:assert/strict';
import test from 'node:test';
import { SearchViewModel } from '../src/viewmodel/search/SearchViewModel.js';
import { MediaCatalogViewModel } from '../src/viewmodel/base/MediaCatalogViewModel.js';
import { PersonBackend } from '../src/backend/person/PersonBackend.js';
import { PersonRepository } from '../src/repository/person/PersonRepository.js';
import { IndexedDBService, STORES } from '../src/storage/IndexedDBService.js';
import { Movie } from '../src/models/Movie.js';
import { Series } from '../src/models/Series.js';
import { normalizeSearchRequest } from '../src/utils/media/search.js';

function fixture() {
  const calls = [];
  const media = (type, Model) => ({
    [type === 'movie' ? 'searchMovies' : 'searchSeries']: async (params) => {
      calls.push({ kind: 'media', type, ...params });
      return {
        page: params.page,
        total_pages: 2,
        results: [new Model({ id: params.page, title: `${params.query} movie`, name: `${params.query} series`, popularity: 10, release_date: '2020-01-01', first_air_date: '2020-01-01' })]
      };
    }
  });
  const peopleBackend = new PersonBackend({
    searchPeople: async (params) => {
      calls.push({ kind: 'people', ...params });
      return {
        page: params.page,
        total_pages: 2,
        results: [
          { id: 10, name: `${params.query} Actor`, known_for_department: 'Acting' },
          { id: 11, name: `${params.query} Director`, known_for_department: 'Directing' },
          { id: 12, name: `${params.query} Producer`, known_for_department: 'Production' }
        ]
      };
    }
  });
  const repositories = {
    movies: media('movie', Movie),
    series: media('tv', Series),
    people: new PersonRepository(peopleBackend, new IndexedDBService())
  };
  return { calls, repositories, vm: new SearchViewModel(repositories) };
}

test('all prepares simultaneous movie, TV, actor and director carousels via MediaCatalogViewModel pagination with deduplicated people request', async () => {
  const { vm, calls } = fixture();
  assert.ok(vm instanceof MediaCatalogViewModel);
  assert.equal('searchAll' in vm, false);
  await vm.search({ query: ' nolan ', filter: 'all' });
  assert.deepEqual(vm.state.sections.map((section) => section.id), ['movie', 'tv', 'actor', 'director']);
  assert.equal(calls.filter((call) => call.kind === 'people').length, 1);
  assert.equal(vm.state.categoryResults.movie[0].title, 'nolan movie');
  assert.equal(vm.state.categoryResults.tv[0].name, 'nolan series');
  assert.equal(vm.state.categoryResults.actor[0].knownForDepartment, 'Acting');
  assert.equal(vm.state.categoryResults.director[0].knownForDepartment, 'Directing');
  assert.equal(vm.state.query, 'nolan');
  assert.equal(vm.state.hasSearched, true);
  assert.equal(vm.state.loading, false);
});

test('targeted filters and category methods call only their repositories and blank/invalid filters behave safely', async () => {
  for (const filter of ['title', 'actor', 'director']) {
    const { vm, calls } = fixture();
    await vm.search({ query: 'nolan', filter });
    if (filter === 'title') {
      assert.deepEqual(calls.map((call) => call.kind), ['media', 'media']);
      assert.equal(vm.state.sections.length, 2);
    } else {
      assert.equal(calls.length, 1);
      assert.equal(calls[0].kind, 'people');
      assert.equal(vm.state.sections[0].id, filter);
    }
  }

  // Direct category method invocations (searchMedia, searchPeople)
  const direct = fixture();
  const movieItems = await direct.vm.searchMedia('movie', { query: 'nolan' });
  assert.equal(movieItems.length, 1);
  assert.equal(direct.vm.state.categoryResults.movie.length, 1);
  const directorItems = await direct.vm.searchPeople('director', { query: 'nolan' });
  assert.equal(directorItems[0].knownForDepartment, 'Directing');
  assert.equal(direct.vm.state.categoryResults.director[0].knownForDepartment, 'Directing');

  const { vm, calls } = fixture();
  await vm.search({ query: '   ', filter: 'all' });
  assert.equal(calls.length, 0);
  assert.equal(vm.state.hasSearched, false);
  assert.equal(vm.state.loading, false);
  assert.deepEqual(normalizeSearchRequest(' Name ', 'genre'), { query: 'Name', filter: 'all' });
  assert.deepEqual(normalizeSearchRequest(' Name ', 'invalid'), { query: 'Name', filter: 'all' });
});

test('pagination deduplicates results, preserves pure state and stops at total_pages', async () => {
  const { vm, calls } = fixture();
  await vm.search({ query: 'nolan' });
  // Pure serializable sections must never embed closures inside state
  assert.ok(vm.state.sections.every((section) => typeof section.fetchPage === 'undefined' && typeof section.onLoadMore === 'undefined'));
  const peopleCallsBefore = calls.filter((call) => call.kind === 'people').length;
  await Promise.all([vm.searchPeople('actor', { append: true }), vm.searchPeople('director', { append: true })]);
  assert.equal(calls.filter((call) => call.kind === 'people').length - peopleCallsBefore, 1);
  assert.equal(vm.state.categoryResults.actor.length, 1);
  assert.equal(vm.state.categoryPagination.actor.hasMore, false);

  await vm.searchMedia('movie', { append: true });
  assert.equal(vm.state.categoryResults.movie.length, 2);
  assert.equal(vm.state.categoryPagination.movie.hasMore, false);
  const count = calls.length;
  await vm.searchMedia('movie', { append: true });
  assert.equal(calls.length, count);
});

test('a slow older search and an older pagination request cannot overwrite a newer search', async () => {
  const { vm, repositories } = fixture();
  const original = repositories.movies.searchMovies;
  let release;
  repositories.movies.searchMovies = (params) => params.query === 'old'
    ? new Promise((resolve) => { release = resolve; }) : original(params);
  const older = vm.search({ query: 'old', filter: 'title' });
  await vm.search({ query: 'new', filter: 'title' });
  release({ page: 1, total_pages: 2, results: [new Movie({ id: 999, title: 'Old' })] });
  await older;
  assert.equal(vm.state.query, 'new');
  assert.equal(vm.state.categoryResults.movie[0].title, 'new movie');
  repositories.movies.searchMovies = () => new Promise((resolve) => { release = resolve; });
  const pagination = vm.searchMedia('movie', { append: true });
  await vm.search({ query: 'director', filter: 'director' });
  release({ page: 2, total_pages: 2, results: [new Movie({ id: 999 })] });
  await pagination;
  assert.deepEqual(vm.state.sections.map((section) => section.id), ['director']);
  assert.equal(vm.state.categoryResults.movie, undefined);
});

test('individual failures retain successful sections and retry restores the failed section', async () => {
  const { vm, repositories } = fixture();
  const original = repositories.movies.searchMovies;
  repositories.movies.searchMovies = async () => { throw new Error('Unavailable'); };
  await vm.search({ query: 'Name', filter: 'title' });
  assert.ok(vm.state.categoryPagination.movie.error);
  assert.equal(vm.state.categoryPagination.tv.error, null);
  assert.equal(vm.state.categoryResults.tv.length, 1);
  repositories.movies.searchMovies = original;
  await vm.retrySearch();
  assert.equal(vm.state.categoryPagination.movie.error, null);
  assert.equal(vm.state.categoryResults.movie.length, 1);
});

test('person search retains all matches online, searches local STORES.PERSONS offline and never overwrites full profiles', async () => {
  const storage = new IndexedDBService();
  let requests = 0;
  const backend = new PersonBackend({ searchPeople: async (params) => {
    requests++;
    assert.equal(params.query, 'No');
    return { page: params.page, total_pages: 1, results: [{ id: 1, name: 'Nolan', known_for_department: 'Directing' }, { id: 2, name: 'Noah', known_for_department: 'Acting' }] };
  } });
  const repository = new PersonRepository(backend, storage);
  await storage.put(STORES.PERSONS, {
    cacheKey: 'person:1:it-IT',
    id: 1,
    language: 'it-IT',
    isComplete: true,
    data: { id: 1, name: 'Christopher Nolan', knownForDepartment: 'Directing', biography: 'Full biography', popularity: 50 }
  });
  await storage.put(STORES.PERSONS, {
    cacheKey: 'person:2:en-US',
    id: 2,
    language: 'en-US',
    isComplete: true,
    data: { id: 2, name: 'Noah English', knownForDepartment: 'Acting', popularity: 30 }
  });
  const online = await repository.searchPeople({ query: ' No ' });
  assert.equal(online.results.length, 2);
  assert.equal(online.results[0].knownForDepartment, 'Directing');
  const indexCalls = [];
  const originalGetByIndex = storage.getByIndex.bind(storage);
  storage.getByIndex = (storeName, indexName, value) => {
    indexCalls.push({ storeName, indexName, value });
    return originalGetByIndex(storeName, indexName, value);
  };
  storage.getAll = async () => { throw new Error('getAll must not be used for local person search'); };

  repository.setOnlineOverride(false);
  const offlineIt = await repository.searchPeople({ query: 'nolan', language: 'it-IT' });
  assert.equal(offlineIt.results.length, 1);
  assert.equal(offlineIt.results[0].name, 'Christopher Nolan');
  assert.deepEqual(indexCalls.at(-1), { storeName: STORES.PERSONS, indexName: 'language', value: 'it-IT' });
  const offlineEn = await repository.searchPeople({ query: 'nolan', language: 'en-US' });
  assert.equal(offlineEn.results.length, 0);
  await assert.rejects(repository.searchPeople({ query: 'nolan', page: 2, language: 'it-IT' }), /Connettività assente/);
  assert.equal(requests, 1);
  assert.equal((await storage.get(STORES.PERSONS, 'person:1:it-IT')).data.biography, 'Full biography');

  // Online network error on page > 1 must propagate error instead of falling back to local page 1
  const failingBackend = new PersonBackend({ searchPeople: async () => { throw new Error('People page 2 failed'); } });
  const failingRepo = new PersonRepository(failingBackend, storage);
  failingRepo.setOnlineOverride(true);
  await assert.rejects(failingRepo.searchPeople({ query: 'nolan', page: 2, language: 'it-IT' }), /People page 2 failed/);
});

test('retry preserves the language supplied to the last search', async () => {
  const { vm, calls } = fixture();
  await vm.search({ query: 'Name', filter: 'title', language: 'en-US' });
  await vm.retrySearch();
  assert.ok(calls.length > 0);
  assert.ok(calls.every((call) => call.language === 'en-US'));
});
