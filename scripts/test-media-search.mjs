import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiService } from '../src/service/ApiService.js';
import { MovieBackend } from '../src/backend/movies/MovieBackend.js';
import { SeriesBackend } from '../src/backend/series/SeriesBackend.js';
import { MovieRepository } from '../src/repository/movies/MovieRepository.js';
import { SeriesRepository } from '../src/repository/series/SeriesRepository.js';
import { Movie } from '../src/models/Movie.js';
import { Series } from '../src/models/Series.js';
import { IndexedDBService, STORES } from '../src/storage/IndexedDBService.js';
import { normalizeMediaSearch } from '../src/utils/media/search.js';

const types = [
  { mediaType: 'movie', name: 'Movies', Backend: MovieBackend, Repository: MovieRepository, Model: Movie, store: STORES.MOVIES },
  { mediaType: 'tv', name: 'Series', Backend: SeriesBackend, Repository: SeriesRepository, Model: Series, store: STORES.SERIES }
];
const pageOf = (results, page = 1) => ({ page, results, total_pages: 3, total_results: 45 });
const media = (id, popularity = id) => ({ id, title: `Movie ${id}`, name: `Series ${id}`, popularity, genre_ids: [18] });

function makeApi() {
  const calls = [];
  const api = {
    searchMovie: async (params) => { calls.push(['title', params]); return pageOf([media(1)], params.page); },
    searchTv: async (params) => { calls.push(['title', params]); return pageOf([media(1)], params.page); },
    searchMoviesByGenre: async (params) => { calls.push(['genre', params]); return pageOf([media(2)], params.page); },
    searchSeriesByGenre: async (params) => { calls.push(['genre', params]); return pageOf([media(2)], params.page); },
    getGenres: async (type, params) => {
      calls.push(['genres', type, params]);
      return { genres: [{ id: 18, name: params.language?.startsWith('en') ? 'Drama' : 'Dramma' }] };
    }
  };
  return { api, calls };
}

for (const { mediaType, name, Backend, Repository, Model, store } of types) {
  const searchMethod = `search${name}`;

  test(`${name}: title and genre search support existing IDs and localized names`, async () => {
    const { api, calls } = makeApi();
    const backend = new Backend(api);
    let response = await backend[searchMethod]({ query: '  Sample title  ', page: 2, language: 'en-US' });
    assert.ok(response.results[0] instanceof Model);
    assert.deepEqual(calls.at(-1), ['title', { query: 'Sample title', page: 2, language: 'en-US' }]);
    const before = calls.length;
    assert.deepEqual(await backend[searchMethod]({ query: '  ' }), { page: 1, total_pages: 0, total_results: 0, results: [] });
    assert.equal(calls.length, before);
    response = await backend[searchMethod]({ searchBy: 'genre', genreId: '18', page: 2 });
    assert.equal(response.page, 2);
    assert.ok(response.results[0] instanceof Model);
    assert.equal(calls.some(([kind]) => kind === 'genres'), false);
    await backend[searchMethod]({ searchBy: 'genre', query: ' drAMMa ', language: 'it-IT' });
    assert.equal(calls.at(-1)[1].genreId, 18);
    await backend[searchMethod]({ searchBy: 'genre', query: 'Drama', language: 'en-US' });
    assert.equal(calls.at(-1)[1].genreId, 18);
    response = await backend[searchMethod]({ searchBy: 'genre', query: 'Unknown' });
    assert.equal(response.total_results, 0);
  });

  test(`${name}: title and genre searches cross repository and backend and work from cache offline`, async () => {
    const { api, calls } = makeApi();
    const storage = new IndexedDBService();
    const repository = new Repository(new Backend(api), storage);
    const cases = [
      { query: 'Sample', page: 2, language: 'en-US' },
      { searchBy: 'genre', genreId: 18, page: 2, language: 'en-US' }
    ];
    for (const params of cases) {
      repository.setOnlineOverride(true);
      const online = await repository[searchMethod](params);
      assert.ok(online.results[0] instanceof Model);
      repository.setOnlineOverride(false);
      const callCount = calls.length;
      const offline = await repository[searchMethod](params);
      assert.ok(offline.results[0] instanceof Model);
      assert.deepEqual(offline.results.map((item) => item.id), online.results.map((item) => item.id));
      assert.equal(calls.length, callCount);
    }
    const keys = (await storage.getAll(STORES.QUERIES)).map((entry) => entry.cacheKey);
    const prefix = name === 'Movies' ? 'search_movies' : 'search_series';
    assert.ok(keys.includes(`${prefix}:language=en-US&page=2&query=sample`));
    assert.ok(keys.includes(`${prefix}_by_genre:genreId=18&language=en-US&page=2`));
    assert.equal(keys.length, 2);
    assert.ok((await storage.getAll(store)).length > 0);
  });

  test(`${name}: repository search distinguishes genre IDs, localized names, language, pages and falls back on error`, async () => {
    const { api } = makeApi();
    const repository = new Repository(new Backend(api), new IndexedDBService());
    await repository[searchMethod]({ searchBy: 'genre', genreId: '18', language: 'it' });
    await repository[searchMethod]({ searchBy: 'genre', genreId: 18, language: 'it-IT' });
    await repository[searchMethod]({ searchBy: 'genre', genreId: 18, language: 'en-US' });
    await repository[searchMethod]({ searchBy: 'genre', genreId: 18, page: 2 });
    await repository[searchMethod]({ searchBy: 'genre', query: ' Dramma ' });
    await repository[searchMethod]({ searchBy: 'genre', query: 'dramma' });
    assert.equal((await repository.storage.getAll(STORES.QUERIES)).length, 4);
    api.searchMoviesByGenre = async () => { throw new Error('Network failed'); };
    api.searchSeriesByGenre = async () => { throw new Error('Network failed'); };
    const cached = await repository[searchMethod]({ searchBy: 'genre', genreId: 18 });
    assert.ok(cached.results[0] instanceof Model);
    await assert.rejects(repository[searchMethod]({ searchBy: 'genre', genreId: 999 }), /Network failed/);
    repository.setOnlineOverride(false);
    await assert.rejects(repository[searchMethod]({ searchBy: 'genre', query: 'Not cached' }), /cache/);
  });

  test(`${name}: title fallback searches cached entities offline without matching uncached genre queries`, async () => {
    const storage = new IndexedDBService();
    const repository = new Repository(new Backend(makeApi().api), storage);
    const entity = new Model({ ...media(1), title: 'Sample', name: 'Sample', original_title: 'Sample', original_name: 'Sample' });
    await storage.put(store, { cacheKey: 'cached', id: 1, language: 'it-IT', data: entity });
    repository.setOnlineOverride(false);
    const result = await repository[searchMethod]({ query: 'Sample' });
    assert.equal(result.results[0].id, 1);
    await assert.rejects(repository[searchMethod]({ searchBy: 'genre', query: 'Sample' }), /cache/);
  });

  test(`${name}: ApiService routes title and genre search and keeps localized results through repository`, async () => {
    const api = new ApiService({ apiKey: 'test' });
    const calls = [];
    api.fetch = async (endpoint, params) => {
      calls.push([endpoint, params]);
      if (endpoint === `/genre/${mediaType}/list`) {
        return { genres: [{ id: 18, name: params.language === 'en-US' ? 'Drama' : 'Dramma' }] };
      }
      const item = { ...media(1), title: params.language === 'it-IT' ? 'Titolo' : 'Title', name: params.language === 'it-IT' ? 'Titolo' : 'Title' };
      assert.ok([`/search/${mediaType}`, `/discover/${mediaType}`].includes(endpoint), endpoint);
      return pageOf([item], params.page);
    };
    const repository = new Repository(new Backend(api), new IndexedDBService());
    for (const [searchBy, query] of [['title', 'Sample'], ['genre', 'Dramma']]) {
      const resultIt = await repository[searchMethod]({ searchBy, query, language: 'it-IT' });
      const itemIt = resultIt.results[0];
      const getTitleIt = mediaType === 'movie' ? itemIt.getTitle.bind(itemIt) : itemIt.getName.bind(itemIt);
      assert.equal(getTitleIt('it'), 'Titolo');

      const queryEn = searchBy === 'genre' ? 'Drama' : query;
      const resultEn = await repository[searchMethod]({ searchBy, query: queryEn, language: 'en-US' });
      const itemEn = resultEn.results[0];
      const getTitleEn = mediaType === 'movie' ? itemEn.getTitle.bind(itemEn) : itemEn.getName.bind(itemEn);
      assert.equal(getTitleEn('en'), 'Title');
    }
    assert.ok(calls.some(([endpoint]) => endpoint === `/search/${mediaType}`));
    assert.ok(calls.some(([endpoint, params]) => endpoint === `/discover/${mediaType}` && params.with_genres === 18));
  });
}

test('shared input validation rejects unsupported criteria, invalid genre identifiers and pages before network access', () => {
  for (const params of [{ searchBy: 'unknown' }, { searchBy: 'actor', query: 'Name' }, { searchBy: 'director', query: 'Name' },
    { page: 0 }, { page: 1.5 }, { searchBy: 'genre' }, { searchBy: 'genre', genreId: 0 }, { searchBy: 'genre', genreId: '18x' }]) {
    assert.throws(() => normalizeMediaSearch(params));
  }
  assert.equal(normalizeMediaSearch({ query: null }).query, '');
  assert.equal(normalizeMediaSearch({ searchBy: 'genre', genreId: '18,28|35' }).genreId, '18,28|35');
});
