import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiService } from '../src/service/ApiService.js';
import { enrichWithImageUrls } from '../src/service/ApiServiceHelpers.js';
import { MovieBackend } from '../src/backend/movies/MovieBackend.js';
import { CameoViewModel } from '../src/viewmodel/cameos/CameoViewModel.js';
import { MovieRepository } from '../src/repository/movies/MovieRepository.js';
import { CATALOG_CACHE_TTL_MS } from '../src/repository/catalogCache.js';
import { IndexedDBService, STORES } from '../src/storage/IndexedDBService.js';
import { Movie } from '../src/models/Movie.js';
import { Series } from '../src/models/Series.js';
import { Season } from '../src/models/Season.js';
import { Episode } from '../src/models/Episode.js';

function mockApi(responses, defaultLanguage = 'it-IT') {
  const api = new ApiService({ defaultLanguage, apiKey: '0'.repeat(32) });
  api.calls = [];
  api._performFetch = async (url) => {
    const parsed = new URL(url);
    const endpoint = parsed.pathname.replace(/^\/3/, '');
    const language = parsed.searchParams.get('language');
    api.calls.push({ endpoint, url: parsed, language });
    const response = responses[language];
    if (response instanceof Error) throw response;
    return {
      ok: true,
      status: 200,
      json: async () => structuredClone(response)
    };
  };
  return api;
}

test('lists, details and episodes perform a single remote GET in the normalized requested language', async () => {
  const api = mockApi({
    'it-IT': {
      id: 1,
      page: 2,
      total_pages: 3,
      total_results: 2,
      title: 'Titolo IT',
      name: 'Serie IT',
      overview: 'Trama IT',
      tagline: 'Slogan IT',
      poster_path: '/poster-it.jpg',
      results: [{ id: 10, title: 'Uno IT', overview: 'Trama Uno', poster_path: '/uno.jpg' }],
      seasons: [{ season_number: 1, name: 'Stagione 1' }],
      episodes: [{ episode_number: 1, name: 'Episodio 1', still_path: '/ep-it.jpg' }]
    },
    'en-US': {
      id: 1,
      page: 2,
      total_pages: 3,
      total_results: 2,
      title: 'Title EN',
      name: 'Series EN',
      overview: 'Plot EN',
      tagline: 'Tagline EN',
      poster_path: '/poster-en.jpg',
      results: [{ id: 10, title: 'One EN', overview: 'Plot One', poster_path: '/one.jpg' }],
      seasons: [{ season_number: 1, name: 'Season 1' }],
      episodes: [{ episode_number: 1, name: 'Episode 1', still_path: '/ep-en.jpg' }]
    }
  });

  const listEn = await api.searchMovie({ query: 'test', page: 2, language: 'en' });
  assert.equal(api.calls.length, 1);
  assert.equal(api.calls[0].language, 'en-US');
  assert.equal(listEn.results[0].title, 'One EN');
  assert.match(listEn.results[0].posterUrl, /\/w500\/one\.jpg$/);
  assert.equal('poster_path' in listEn.results[0], false);
  assert.equal(new Movie(listEn.results[0]).title, 'One EN');

  api.calls.length = 0;
  const detailIt = await api.getTvSeriesDetails(1, { language: 'IT-it' });
  assert.equal(api.calls.length, 1);
  assert.equal(api.calls[0].language, 'it-IT');
  assert.equal(api.calls[0].url.searchParams.get('include_image_language'), 'it,null');
  assert.equal(api.calls[0].url.searchParams.get('include_video_language'), 'it,en,null');
  assert.ok(api.calls[0].url.searchParams.get('append_to_response').includes('images'));
  assert.equal(new Series(detailIt).name, 'Serie IT');
  assert.equal(new Season(detailIt.seasons[0]).name, 'Stagione 1');
  assert.equal(new Episode(detailIt.episodes[0]).name, 'Episodio 1');
  assert.match(detailIt.episodes[0].stillUrl, /\/w300\/ep-it\.jpg$/);

  api.calls.length = 0;
  const epEn = await api.getEpisodeDetails(1, 1, 1, { language: 'en-US' });
  assert.equal(api.calls.length, 1);
  assert.equal(api.calls[0].language, 'en-US');
  assert.equal(api.calls[0].url.searchParams.get('include_video_language'), 'en,null');
  assert.equal(new Episode(epEn).name, 'Series EN');
});

test('enrichWithImageUrls resolves gallery images for the active language and cleans raw TMDB fields', () => {
  const api = new ApiService({ defaultLanguage: 'it-IT' });

  const itPayload = enrichWithImageUrls(api, {
    images: {
      posters: [{ iso_639_1: 'it', file_path: '/italiano.jpg' }, { iso_639_1: 'en', file_path: '/english.jpg' }],
      backdrops: [{ iso_639_1: null, file_path: '/textless.jpg' }]
    },
    poster_path: '/default.jpg',
    profile_path: '/profile.jpg',
    episodes: [{ still_path: '/still.jpg' }]
  }, 'it-IT');

  assert.match(itPayload.posterUrl, /\/w500\/italiano\.jpg$/);
  assert.match(itPayload.backdropUrl, /\/w780\/textless\.jpg$/);
  assert.match(itPayload.profileUrl, /\/w185\/profile\.jpg$/);
  assert.match(itPayload.episodes[0].stillUrl, /\/w300\/still\.jpg$/);
  assert.equal('images' in itPayload, false);
  assert.equal('poster_path' in itPayload, false);

  const enPayload = enrichWithImageUrls(api, {
    images: {
      posters: [{ iso_639_1: 'it', file_path: '/italiano.jpg' }, { iso_639_1: 'en', file_path: '/english.jpg' }]
    },
    poster_path: '/default.jpg'
  }, 'en-US');
  assert.match(enPayload.posterUrl, /\/w500\/english\.jpg$/);
});

test('per-language cache copies maintain independent TTLs and never overwrite each other', async () => {
  const storage = new IndexedDBService();
  let version = 1;
  const calls = [];
  const api = mockApi({
    'it-IT': { id: 550, title: 'Fight Club IT', status: 'Released', runtime: 139, credits: { cast: [], crew: [] } },
    'en-US': { id: 550, title: 'Fight Club EN', status: 'Released', runtime: 139, credits: { cast: [], crew: [] } }
  });
  const basePerform = api._performFetch;
  api._performFetch = async (url) => {
    const parsed = new URL(url);
    const lang = parsed.searchParams.get('language');
    calls.push(lang);
    const res = await basePerform(url);
    const data = await res.json();
    return { ok: true, status: 200, json: async () => ({ ...data, title: `${data.title} v${version}` }) };
  };

  const repo = new MovieRepository(new MovieBackend(api), storage);

  // 1. Cold fetch in IT and EN creates two independent records
  const movieIt = await repo.getMovieDetails({ movieId: 550, language: 'it-IT' });
  const movieEn = await repo.getMovieDetails({ movieId: 550, language: 'en-US' });
  assert.equal(movieIt.title, 'Fight Club IT v1');
  assert.equal(movieEn.title, 'Fight Club EN v1');
  assert.deepEqual(calls, ['it-IT', 'en-US']);

  // 2. Both copies hit local cache within TTL (0 network calls)
  const cachedIt = await repo.getMovieDetails({ movieId: 550, language: 'it-IT' });
  const cachedEn = await repo.getMovieDetails({ movieId: 550, language: 'en-US' });
  assert.equal(cachedIt.title, 'Fight Club IT v1');
  assert.equal(cachedEn.title, 'Fight Club EN v1');
  assert.equal(calls.length, 2);

  // 3. Expire ONLY the en-US TTL: en-US refetches & overwrites, while it-IT remains fresh and untouched
  const rawEn = await storage.get(STORES.MOVIES, 'movie:550:en-US');
  await storage.put(STORES.MOVIES, { ...rawEn, cachedAt: Date.now() - CATALOG_CACHE_TTL_MS - 1000 });
  version = 2;

  const refreshedEn = await repo.getMovieDetails({ movieId: 550, language: 'en-US' });
  const stillCachedIt = await repo.getMovieDetails({ movieId: 550, language: 'it-IT' });
  assert.equal(refreshedEn.title, 'Fight Club EN v2');
  assert.equal(stillCachedIt.title, 'Fight Club IT v1');
  assert.deepEqual(calls, ['it-IT', 'en-US', 'en-US']);
});

test('incomplete list records and query TTLs stay isolated per language without cross-language offline fallback', async () => {
  const storage = new IndexedDBService();
  const apiCalls = [];
  const repo = new MovieRepository(/** @type {any} */ ({
    async getMoviesByCategory(_category, { language, page }) {
      apiCalls.push({ language, page });
      return {
        page,
        total_pages: 2,
        total_results: 1,
        results: [new Movie({ id: 77, title: language === 'it-IT' ? 'Azione IT' : 'Action EN' })]
      };
    },
    async getMovieDetails({ movieId, language }) {
      apiCalls.push({ detail: movieId, language });
      return new Movie({
        id: movieId,
        title: language === 'it-IT' ? 'Dettaglio IT' : 'Detail EN',
        status: 'Released',
        runtime: 120
      });
    },
    async searchMovies({ query, language, page }) {
      apiCalls.push({ search: query, language, page });
      return {
        page,
        total_pages: 1,
        total_results: 1,
        results: [new Movie({ id: 77, title: language === 'it-IT' ? 'Dettaglio IT' : 'Detail EN' })]
      };
    }
  }), storage);

  // Fetch full detail in IT, then list in IT and EN, and cache an IT search query
  await repo.getMovieDetails({ movieId: 77, language: 'it-IT' });
  await repo.getMoviesByCategory('action', { page: 1, language: 'it-IT' });
  await repo.getMoviesByCategory('action', { page: 1, language: 'en-US' });
  await repo.searchMovies({ query: 'Dettaglio', language: 'it-IT' });

  // IT record remains complete; EN record is stored independently as incomplete summary
  const itStored = await storage.get(STORES.MOVIES, 'movie:77:it-IT');
  const enStored = await storage.get(STORES.MOVIES, 'movie:77:en-US');
  assert.equal(itStored.isComplete, true);
  assert.equal(itStored.data.title, 'Dettaglio IT');
  assert.equal(enStored.isComplete, false);
  assert.equal(enStored.data.title, 'Action EN');

  // Re-querying both lists within TTL hits cache (0 new remote calls)
  const callsBeforeHit = apiCalls.length;
  assert.equal((await repo.getMoviesByCategory('action', { page: 1, language: 'it-IT' })).results[0].title, 'Azione IT');
  assert.equal((await repo.getMoviesByCategory('action', { page: 1, language: 'en-US' })).results[0].title, 'Action EN');
  assert.equal(apiCalls.length, callsBeforeHit);

  // Offline query cache lookup must stay strictly isolated per language (no cross-language fallback, no full-store scan)
  repo.setOnlineOverride(false);
  const enSearch = await repo.searchMovies({ query: 'Dettaglio', language: 'en-US' }).catch((err) => err);
  assert.ok(enSearch instanceof Error, 'Offline EN search must not return IT-only cached queries');
  const uncachedItSearch = await repo.searchMovies({ query: 'Azione', language: 'it-IT' }).catch((err) => err);
  assert.ok(uncachedItSearch instanceof Error, 'Offline uncached title search must fail without scanning STORES.MOVIES');
  const itSearch = await repo.searchMovies({ query: 'Dettaglio', language: 'it-IT' });
  assert.equal(itSearch.results.length, 1);
  assert.equal(itSearch.results[0].title, 'Dettaglio IT');
});

test('CameoViewModel keeps media titles while actor names remain intact', () => {
  const actor = { id: 2, name: 'Actor', character: 'Self', popularity: 20, total_episode_count: 1, roles: [{ character: 'Self' }] };
  const cameoVm = new CameoViewModel();
  const movieCameos = cameoVm.extractMovieCameos(
    { id: 1, title: 'EN title', credits: { cast: [actor] } },
    { excludeMainCast: false }
  );
  assert.equal(movieCameos[0].mediaTitle, 'EN title');
  assert.equal(movieCameos[0].name, 'Actor');
  const seriesCameos = cameoVm.extractSeriesCameos(
    { id: 1, name: 'Titolo IT', aggregate_credits: { cast: [actor] } }
  );
  assert.equal(seriesCameos[0].mediaTitle, 'Titolo IT');
  assert.equal(seriesCameos[0].name, 'Actor');
});
