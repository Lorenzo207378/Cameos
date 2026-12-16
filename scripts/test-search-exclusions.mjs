import assert from 'node:assert/strict';
import test from 'node:test';
import { Movie } from '../src/models/Movie.js';
import { Series } from '../src/models/Series.js';
import { MovieBackend } from '../src/backend/movies/MovieBackend.js';
import { SeriesBackend } from '../src/backend/series/SeriesBackend.js';
import { MovieRepository } from '../src/repository/movies/MovieRepository.js';
import { SeriesRepository } from '../src/repository/series/SeriesRepository.js';
import { SearchViewModel } from '../src/viewmodel/search/SearchViewModel.js';
import { IndexedDBService, STORES } from '../src/storage/IndexedDBService.js';

const types = [
  { kind: 'movie', search: 'searchMovies', Backend: MovieBackend, Repository: MovieRepository, Model: Movie, store: STORES.MOVIES },
  { kind: 'tv', search: 'searchSeries', Backend: SeriesBackend, Repository: SeriesRepository, Model: Series, store: STORES.SERIES }
];

function entries() {
  const named = (id, suffix, metadata = {}) => ({ id, title: `Shared ${suffix}`, name: `Shared ${suffix}`, popularity: id, ...metadata });
  return [
    named(1, 'story', { genre_ids: [18] }),
    named(2, 'documentary', { genre_ids: [99] }),
    named(3, 'talk show', { genreIds: ['10767'] }),
    named(4, 'reality', { genres: [{ id: 10764, name: 'Reality' }] }),
    named(5, 'news', { genre_ids: [18, 10763] }),
    named(6, 'Academy Awards', { genre_ids: [] }),
    named(7, 'video', { video: true }),
    named(8, 'short', { genre_ids: [], vote_count: 0, runtime: 5 }),
    named(9, 'TV movie', { genre_ids: [10770] }),
    { id: 10, title: 'Shared Emmy Awards', name: 'Shared Emmy Awards' },
    named(11, 'guest appearance', { character: 'Self - Presenter' })
  ];
}

const ids = (items) => items.map((item) => item.id).sort((a, b) => a - b);
const pageOf = (results, page = 2) => ({ page, total_pages: 8, total_results: 151, results });

for (const { kind, search, Backend, Repository, Model, store } of types) {
  test(`${kind}: title search applies the existing filmography exclusions without extra detail requests`, async () => {
    const calls = [];
    const respond = (params) => { calls.push('title'); return pageOf(entries(), params.page); };
    const api = {
      searchMovie: async (params) => respond(params),
      searchTv: async (params) => respond(params)
    };
    const backend = new Backend(api);
    const response = await backend[search]({ query: 'Shared', page: 2 });
    assert.deepEqual(ids(response.results), [1, 8, 9]);
    assert.ok(response.results.every((item) => item instanceof Model));
    assert.equal(response.page, 2);
    assert.equal(response.total_pages, 8);
    assert.equal(response.total_results, 151);
    assert.deepEqual(calls, ['title']);
  });

  test(`${kind}: offline local search filters excluded saved entities for title`, async () => {
    const storage = new IndexedDBService();
    const repository = new Repository(new Backend(), storage);
    repository.setOnlineOverride(false);
    const records = entries().filter((item) => item.id !== 11 && (kind === 'movie' || item.id !== 7));
    for (const record of records) {
      await storage.put(store, { cacheKey: `${kind}:${record.id}:it-IT`, id: record.id, language: 'it-IT', data: new Model(record) });
    }
    const byTitle = await repository[search]({ query: 'Shared', language: 'it-IT' });
    assert.deepEqual(ids(byTitle.results), [1, 8, 9]);
    assert.equal(byTitle.page, 1);
    assert.equal(byTitle.total_pages, 1);
    assert.equal(byTitle.total_results, 3);
  });
}

test('movie and TV search loads one page per request and manual loadMore advances page by page', async () => {
  const calls = [];
  const fetchPage = (kind, { page }) => {
    calls.push([kind, page]);
    const genre = [18, 99, 18][page - 1];
    return { page, total_pages: 3, total_results: 30,
      results: [{ id: page, title: `Story ${page}`, name: `Story ${page}`, genre_ids: [genre] }] };
  };
  const api = {
    searchMovie: async (params) => fetchPage('movie', params),
    searchTv: async (params) => fetchPage('tv', params)
  };
  const storage = new IndexedDBService();
  const vm = new SearchViewModel({
    movies: new MovieRepository(new MovieBackend(api), storage),
    series: new SeriesRepository(new SeriesBackend(api), storage)
  });
  await vm.search({ query: 'Requested title', filter: 'title' });
  for (const kind of ['movie', 'tv']) {
    assert.deepEqual(ids(vm.state.categoryResults[kind]), [1]);
    assert.equal(vm.state.categoryPagination[kind].page, 1);
    assert.equal(vm.state.categoryPagination[kind].hasMore, true);
    assert.deepEqual(calls.filter(([type]) => type === kind).map(([, page]) => page), [1]);

    await vm.searchMedia(kind, { append: true });
    await vm.searchMedia(kind, { append: true });
    assert.deepEqual(ids(vm.state.categoryResults[kind]), [1, 3]);
    assert.equal(vm.state.categoryPagination[kind].page, 3);
    assert.equal(vm.state.categoryPagination[kind].hasMore, false);
  }
  assert.equal(Object.values(vm.state.categoryPagination).some((p) => Boolean(p?.error)), false);
});
