import assert from 'node:assert/strict';
import test from 'node:test';
import { Movie } from '../src/models/Movie.js';
import { isVideoMedia, isExcludedMedia } from '../src/utils/media/mediaLabels.js';
import { MovieBackend } from '../src/backend/movies/MovieBackend.js';
import { Person } from '../src/models/Person.js';
import { PersonBackend } from '../src/backend/person/PersonBackend.js';
import { buildPersonFilmography } from '../src/utils/media/personFilmography.js';
import { MovieRepository } from '../src/repository/movies/MovieRepository.js';
import { SearchViewModel } from '../src/viewmodel/search/SearchViewModel.js';
import { IndexedDBService, STORES } from '../src/storage/IndexedDBService.js';

const records = [
  { id: 1, title: 'Popular production', video: true, genre_ids: [28], vote_count: 10000, runtime: 240 },
  { id: 2, title: 'Workout', video: false, genre_ids: [], vote_count: 0, runtime: 11 },
  { id: 3, title: 'Short film', genre_ids: [], vote_count: 0, runtime: 5 }
];

test('the rule depends only on the explicit TMDb boolean, retaining short, unrated and unclassified films', () => {
  assert.equal(isVideoMedia(records[0]), true);
  assert.equal(isVideoMedia(records[1]), false);
  assert.equal(isVideoMedia(records[2]), false);
  assert.equal(isVideoMedia({ video: 'true' }), false);
  assert.equal(isVideoMedia(null), false);
  assert.equal(isExcludedMedia(records[0]), true);
  assert.equal(isExcludedMedia(records[1]), false);
  const original = new Movie(records[0]);
  assert.equal(original.video, true);
  assert.equal(new Movie(structuredClone(original)).video, true);
  assert.equal(new Movie(JSON.parse(JSON.stringify(original))).video, true);
});

test('movie title search excludes video records before model construction and preserves remote page metadata', async () => {
  const page = (params) => ({ page: params.page, total_pages: 8, total_results: 151, results: records });
  const api = {
    searchMovie: async (params) => page(params)
  };
  const backend = new MovieBackend(api);
  for (const query of ['Any partial name', 'Workout', 'Completely different title']) {
    const result = await backend.searchMovies({ query, page: 2 });
    assert.deepEqual(result.results.map((item) => item.id), [2, 3]);
    assert.equal(result.page, 2);
    assert.equal(result.total_pages, 8);
    assert.equal(result.total_results, 151);
  }
});

test('offline local title search excludes known videos while retaining valid cached movies', async () => {
  const storage = new IndexedDBService();
  const repository = new MovieRepository(new MovieBackend(), storage);
  for (const item of records) {
    await storage.put(STORES.MOVIES, {
      cacheKey: `movie:${item.id}:it-IT`,
      id: item.id,
      language: 'it-IT',
      data: { ...item, title: 'Shared title' }
    });
  }
  repository.setOnlineOverride(false);
  const local = await repository.searchMovies({ query: 'Shared title', language: 'it-IT' });
  assert.deepEqual(local.results.map((item) => item.id), [2, 3]);
  assert.ok(local.results.every((item) => item instanceof Movie));
  assert.equal(local.page, 1);
  assert.equal(local.total_pages, 1);
  assert.equal(local.total_results, 2);
});

test('filmography applies the same rule to cast, crew and cached creative credits', async () => {
  const backend = new PersonBackend({ getPersonDetails: async () => ({ id: 42,
    movie_credits: { cast: records, crew: records.map((item) => ({ ...item, job: 'Director' })) } }) });
  const profile = await backend.getPersonProfile({ personId: 42 });
  const filmography = buildPersonFilmography(profile);
  assert.deepEqual(filmography.credits.map((item) => item.id), [2, 3]);
  assert.deepEqual(filmography.creativeCredits.map((item) => item.id), [2, 3]);
  const cachedProfile = new Person(structuredClone(profile));
  const cached = buildPersonFilmography(cachedProfile);
  assert.deepEqual(cached.credits.map((item) => item.id), [2, 3]);
  assert.deepEqual(cached.creativeCredits.map((item) => item.id), [2, 3]);
});

function pagedSearch(pages) {
  const requested = [];
  const api = { searchMovie: async ({ page }) => {
    requested.push(page);
    const results = pages[page - 1];
    if (results instanceof Error) throw results;
    return { page, total_pages: pages.length, total_results: pages.length * 20, results };
  } };
  const movies = new MovieRepository(new MovieBackend(api), new IndexedDBService());
  const series = { searchSeries: async () => ({ page: 1, total_pages: 0, results: [] }) };
  return { requested, vm: new SearchViewModel({ movies, series }) };
}

test('search loads one page per request and manual loadMore advances cleanly across filtered pages and failures', async () => {
  const excluded = [{ id: 1, video: true, title: 'Video' }];
  const { vm, requested } = pagedSearch([
    [{ id: 2, title: 'First film' }],
    excluded,
    [{ id: 3, title: 'Last film' }]
  ]);
  await vm.search({ query: 'Any query', filter: 'title' });
  assert.deepEqual(requested, [1]);
  assert.equal(vm.state.categoryPagination.movie.page, 1);
  assert.equal(vm.state.categoryPagination.movie.hasMore, true);
  assert.deepEqual(vm.state.categoryResults.movie.map((item) => item.id), [2]);

  await vm.searchMedia('movie', { append: true });
  assert.deepEqual(requested, [1, 2]);
  assert.equal(vm.state.categoryPagination.movie.page, 2);
  assert.equal(vm.state.categoryPagination.movie.hasMore, true);
  assert.deepEqual(vm.state.categoryResults.movie.map((item) => item.id), [2]);

  await vm.searchMedia('movie', { append: true });
  assert.deepEqual(requested, [1, 2, 3]);
  assert.deepEqual(vm.state.categoryResults.movie.map((item) => item.id), [2, 3]);
  assert.equal(vm.state.categoryPagination.movie.hasMore, false);

  const failure = pagedSearch([[{ id: 1, title: 'Film' }], new Error('Network failed')]);
  await failure.vm.search({ query: 'Requested title', filter: 'title' });
  await failure.vm.searchMedia('movie', { append: true });
  assert.deepEqual(failure.requested, [1, 2]);
  assert.ok(failure.vm.state.categoryPagination.movie.error);
  assert.equal(failure.vm.state.categoryPagination.movie.page, 1);
  assert.equal(failure.vm.state.categoryPagination.movie.hasMore, true);
  assert.deepEqual(failure.vm.state.categoryResults.movie.map((item) => item.id), [1]);
});
