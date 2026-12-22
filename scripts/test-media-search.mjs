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

const types = [
  { mediaType: 'movie', name: 'Movies', Backend: MovieBackend, Repository: MovieRepository, Model: Movie, store: STORES.MOVIES },
  { mediaType: 'tv', name: 'Series', Backend: SeriesBackend, Repository: SeriesRepository, Model: Series, store: STORES.SERIES }
];
const pageOf = (results, page = 1) => ({ page, results, total_pages: 3, total_results: 45 });
const media = (id, title = `Sample ${id}`, popularity = id) => ({
  id,
  title,
  name: title,
  popularity,
  genre_ids: [18]
});

function makeApi() {
  const calls = [];
  const api = {
    searchMovie: async (params) => { calls.push(['title', params]); return pageOf([media(1, 'Sample Movie')], params.page); },
    searchTv: async (params) => { calls.push(['title', params]); return pageOf([media(1, 'Sample Series')], params.page); }
  };
  return { api, calls };
}

for (const { mediaType, name, Backend, Repository, Model, store } of types) {
  const searchMethod = `search${name}`;

  test(`${name}: backend search routes title cleanly without empty calls`, async () => {
    const { api, calls } = makeApi();
    const backend = new Backend(api);
    const response = await backend[searchMethod]({ query: '  Sample title  ', page: 2, language: 'en-US' });
    assert.ok(response.results[0] instanceof Model);
    assert.deepEqual(calls.at(-1), ['title', { query: 'Sample title', page: 2, language: 'en-US' }]);

    const before = calls.length;
    assert.deepEqual(await backend[searchMethod]({ query: '  ' }), { page: 1, total_pages: 0, total_results: 0, results: [] });
    assert.equal(calls.length, before);
  });

  test(`${name}: repository routes online search to TMDB (warming entity store) and offline search to local cached entities`, async () => {
    const { api, calls } = makeApi();
    const storage = new IndexedDBService();
    const repository = new Repository(new Backend(api), storage);

    // Online title search fetches TMDB and warms entity store without writing STORES.QUERIES
    const onlineTitle = await repository[searchMethod]({ query: 'Sample', page: 2, language: 'en-US' });
    assert.ok(onlineTitle.results[0] instanceof Model);
    assert.equal(onlineTitle.page, 2);
    assert.equal((await storage.getAll(STORES.QUERIES)).length, 0);
    assert.equal((await storage.getAll(store)).length, 1);

    // Offline title search queries language index strictly for en-US (0 remote calls, no getAll)
    const indexCalls = [];
    const originalGetByIndex = storage.getByIndex.bind(storage);
    storage.getByIndex = (storeName, indexName, value) => {
      indexCalls.push({ storeName, indexName, value });
      return originalGetByIndex(storeName, indexName, value);
    };
    storage.getAll = async () => { throw new Error('getAll must not be used for local media search'); };

    repository.setOnlineOverride(false);
    const callsBeforeOffline = calls.length;
    const offlineTitle = await repository[searchMethod]({ query: 'sample', language: 'en-US' });
    assert.equal(calls.length, callsBeforeOffline);
    assert.equal(offlineTitle.page, 1);
    assert.equal(offlineTitle.total_pages, 1);
    assert.deepEqual(offlineTitle.results.map((item) => item.id), [1]);
    assert.deepEqual(indexCalls.at(-1), { storeName: store, indexName: 'language', value: 'en-US' });

    // Strict language isolation offline: it-IT has 0 cached items -> empty page cleanly (no throw)
    const offlineWrongLang = await repository[searchMethod]({ query: 'Sample', language: 'it-IT' });
    assert.deepEqual(offlineWrongLang, { page: 1, total_pages: 1, total_results: 0, results: [] });

    // Unmatched query offline -> empty page cleanly
    const offlineUnmatched = await repository[searchMethod]({ query: 'NoMatchXYZ', language: 'en-US' });
    assert.deepEqual(offlineUnmatched, { page: 1, total_pages: 1, total_results: 0, results: [] });

    // Offline pagination beyond page 1 must throw instead of returning local page 1
    await assert.rejects(repository[searchMethod]({ query: 'sample', page: 2, language: 'en-US' }), /Connettività assente/);
  });

  test(`${name}: online network failure falls back to local entities only on page 1`, async () => {
    const { api } = makeApi();
    const storage = new IndexedDBService();
    const repository = new Repository(new Backend(api), storage);
    await repository[searchMethod]({ query: 'Sample', language: 'it-IT' });

    api.searchMovie = async () => { throw new Error('Network failed'); };
    api.searchTv = async () => { throw new Error('Network failed'); };

    const fallback = await repository[searchMethod]({ query: 'Sample', language: 'it-IT' });
    assert.ok(fallback.results[0] instanceof Model);
    assert.equal(fallback.results[0].id, 1);

    await assert.rejects(repository[searchMethod]({ query: 'Sample', page: 2, language: 'it-IT' }), /Network failed/);
    await assert.rejects(repository[searchMethod]({ query: 'UnmatchedXYZ', language: 'it-IT' }), /Network failed/);
  });

  test(`${name}: ApiService routes title search and keeps localized results through repository`, async () => {
    const api = new ApiService({ apiKey: 'test' });
    const calls = [];
    api.fetch = async (endpoint, params) => {
      calls.push([endpoint, params]);
      const item = { ...media(1), title: params.language === 'it-IT' ? 'Titolo' : 'Title', name: params.language === 'it-IT' ? 'Titolo' : 'Title' };
      assert.equal(endpoint, `/search/${mediaType}`);
      return pageOf([item], params.page);
    };
    const repository = new Repository(new Backend(api), new IndexedDBService());
    const resultIt = await repository[searchMethod]({ query: 'Sample', language: 'it-IT' });
    const itemIt = resultIt.results[0];
    assert.equal(mediaType === 'movie' ? itemIt.title : itemIt.name, 'Titolo');

    const resultEn = await repository[searchMethod]({ query: 'Sample', language: 'en-US' });
    const itemEn = resultEn.results[0];
    assert.equal(mediaType === 'movie' ? itemEn.title : itemEn.name, 'Title');
    assert.ok(calls.some(([endpoint]) => endpoint === `/search/${mediaType}`));
  });
}
