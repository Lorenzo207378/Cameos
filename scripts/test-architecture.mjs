import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiService } from '../src/service/ApiService.js';
import { createApiRequest } from '../src/service/ApiServiceHelpers.js';
import { BaseViewModel } from '../src/viewmodel/base/BaseViewModel.js';
import { MediaCatalogViewModel } from '../src/viewmodel/base/MediaCatalogViewModel.js';
import { BaseRepository } from '../src/repository/base/BaseRepository.js';
import { IndexedDBService, STORES } from '../src/storage/IndexedDBService.js';
import {
  DEFAULT_CAMEO_MIN_POPULARITY,
  extractCameosFromMovieCast,
  extractCameosFromSeriesCast,
  extractAllActorCareerCameos
} from '../src/utils/media/cameoClassification.js';
import { Movie } from '../src/models/Movie.js';
import { Series } from '../src/models/Series.js';
import { Person } from '../src/models/Person.js';
import { MovieBackend } from '../src/backend/movies/MovieBackend.js';
import { SeriesBackend } from '../src/backend/series/SeriesBackend.js';
import { PersonBackend } from '../src/backend/person/PersonBackend.js';
import { MovieRepository } from '../src/repository/movies/MovieRepository.js';
import { SeriesRepository } from '../src/repository/series/SeriesRepository.js';
import { buildPersonFilmography } from '../src/utils/media/personFilmography.js';
import { UserBackend } from '../src/backend/user/UserBackend.js';
import { SocialBackend } from '../src/backend/social/SocialBackend.js';
import { ReviewBackend } from '../src/backend/reviews/ReviewBackend.js';
import { UserRepository } from '../src/repository/user/UserRepository.js';
import { SocialRepository } from '../src/repository/social/SocialRepository.js';
import { ReviewRepository } from '../src/repository/reviews/ReviewRepository.js';
import { User } from '../src/models/User.js';
import { buildMediaReference, createMediaReference } from '../src/utils/media/mediaReference.js';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function mockFetch(t, fetcher) {
  const original = globalThis.fetch;
  globalThis.fetch = fetcher;
  t.after(() => { globalThis.fetch = original; });
}

test('state snapshots stay immutable and unchanged patches do not notify subscribers', () => {
  const vm = new BaseViewModel({ value: 1 });
  let notifications = 0;
  const unsubscribe = vm.subscribe(() => notifications++);
  const previous = vm.state;
  vm.setState({ value: 1 });
  assert.equal(vm.state, previous);
  vm.setState((state) => ({ value: state.value + 1 }));
  assert.equal(previous.value, 1);
  assert.equal(vm.state.value, 2);
  assert.ok(Object.isFrozen(vm.state));
  assert.equal(notifications, 1);
  unsubscribe();
  vm.setState({ value: 3 });
  assert.equal(notifications, 1);
  Object.create(vm).setState({ value: 4 });
  assert.equal(vm.state.value, 4);
  vm.setLanguage('en');
  assert.equal(vm.language, 'en-US');
  assert.equal(vm.state.language, 'en-US');
  assert.equal('isOffline' in vm.state, false);
});

test('an older async response still resolves for its caller but cannot overwrite the latest state', async () => {
  const vm = new BaseViewModel();
  const oldRequest = deferred();
  const old = vm.runAsync('search', () => oldRequest.promise, (value) => ({ value }));
  await vm.runAsync('search', async () => 'new', (value) => ({ value }));
  oldRequest.resolve('old');
  assert.equal(await old, 'old');
  assert.equal(vm.state.value, 'new');
  assert.equal(vm.state.loading, false);
});

test('pagination replaces duplicate items in place and stops when reaching total_pages', async () => {
  const vm = new MediaCatalogViewModel({ categories: {}, categoryPagination: {} });
  const load = (params, response) => vm.loadPagination({
    categoryKey: 'entries', listMapProp: 'categories',
    params, fetchPage: async () => response
  });
  await load({}, { results: [{ id: 1, title: 'first' }, { id: 2 }], total_pages: 2 });
  await load({ append: true }, { results: [{ id: 1, title: 'updated' }, { id: 3 }], total_pages: 2 });
  assert.deepEqual(vm.state.categories.entries, [{ id: 1, title: 'updated' }, { id: 2 }, { id: 3 }]);
  assert.deepEqual(vm.state.categoryPagination.entries, { page: 2, totalPages: 2, hasMore: false, loadingMore: false, loading: false, error: null, language: 'it-IT' });
  await load({ append: true }, { results: [{ id: 4 }], total_pages: 2 });
  assert.equal(vm.state.categories.entries.length, 3);
});

test('concurrent category pagination preserves both category maps', async () => {
  const vm = new MediaCatalogViewModel({ categoryPagination: {}, categories: {} });
  const first = deferred();
  const load = (categoryKey, fetchPage) => vm.loadPagination({ categoryKey, listMapProp: 'categories', fetchPage });
  const pending = load('first', () => first.promise);
  await load('second', async () => ({ results: [{ id: 2 }], total_pages: 3 }));
  first.resolve({ results: [{ id: 1 }], total_pages: 2 });
  await pending;
  assert.deepEqual(vm.state.categories, { second: [{ id: 2 }], first: [{ id: 1 }] });
  assert.equal(vm.state.categoryPagination.first.totalPages, 2);
  assert.equal(vm.state.categoryPagination.second.totalPages, 3);
});

test('unset language parameters retain the configured API default while explicit languages win', () => {
  const api=new ApiService({defaultLanguage:'it-IT',apiKey:'0'.repeat(32)});
  for (const params of [{},{language:undefined},{language:null},{language:''}]) {
    assert.equal(createApiRequest(api,'/movie/1',params,{}).url.searchParams.get('language'),'it-IT');
  }
  assert.equal(createApiRequest(api,'/movie/1',{language:'en-US'},{}).url.searchParams.get('language'),'en-US');
  assert.equal(
    createApiRequest(api, '/discover/movie', { page: 1, sort_by: 'popularity.desc' }, {}).requestKey,
    createApiRequest(api, '/discover/movie', { sort_by: 'popularity.desc', page: 1 }, {}).requestKey
  );
});

test('API deduplicates in-flight requests and returns independent enriched payloads', async (t) => {
  const response = deferred();
  const calls = [];
  mockFetch(t, (url, options) => { calls.push({ url, options }); return response.promise; });
  const api = new ApiService({ apiKey: '1234567890abcdef1234567890abcdef' });
  const first = api.fetch('/movie/1');
  const second = api.fetch('/movie/1');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].options.headers, undefined);
  assert.equal(new URL(calls[0].url).searchParams.get('language'), 'it-IT');
  response.resolve(Response.json({ id: 1, poster_path: '/poster.jpg', nested: { value: 1 } }));
  const [a, b] = await Promise.all([first, second]);
  a.nested.value = 2;
  assert.equal(b.nested.value, 1);
  assert.match(b.posterUrl, /\/w500\/poster.jpg$/);
  assert.equal('poster_path' in b, false);
});

test('network retry falls back to Bearer and retains the first error if both attempts fail', async (t) => {
  const firstError = new Error('first network error');
  const calls = [];
  mockFetch(t, async (url, options) => { calls.push({ url, options }); throw calls.length === 1 ? firstError : new Error('second'); });
  const api = new ApiService({ apiKey: '1234567890abcdef1234567890abcdef', token: 'test-token' });
  await assert.rejects(api.fetch('/movie/1'), (error) => error === firstError);
  assert.equal(calls.length, 2);
  assert.equal(new URL(calls[1].url).searchParams.has('api_key'), false);
  assert.equal(calls[1].options.headers.Authorization, 'Bearer test-token');
  assert.equal(api._activeRequests, 0);
});

test('HTTP throttling retries once and custom headers keep Bearer authorization', async (t) => {
  const calls = [];
  mockFetch(t, async (url, options) => {
    calls.push({ url, options });
    return calls.length === 1 ? new Response('', { status: 429 }) : Response.json({ id: 2 });
  });
  const api = new ApiService({ token: 'test-token' });
  assert.equal((await api.fetch('/movie/2', { language: 'en-US', page: 0, ignored: null }, { headers: { 'X-Test': 'value' } })).id, 2);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.headers['X-Test'], 'value');
  assert.equal(new URL(calls[0].url).searchParams.get('page'), '0');
  assert.equal(new URL(calls[0].url).searchParams.has('ignored'), false);
});

test('request queue never runs more than ten network operations concurrently', async (t) => {
  const responses = [];
  let active = 0;
  let peak = 0;
  mockFetch(t, async () => {
    active++;
    peak = Math.max(peak, active);
    const response = deferred();
    responses.push(response);
    try { return await response.promise; } finally { active--; }
  });
  const api = new ApiService();
  const requests = Array.from({ length: 12 }, (_, id) => api.fetch(`/movie/${id}`));
  assert.equal(responses.length, 10);
  for (let index = 0; index < requests.length; index++) {
    responses[index].resolve(Response.json({ id: index }));
    await requests[index];
  }
  assert.equal(peak, 10);
  assert.equal(api._activeRequests, 0);
  assert.equal(api._requestQueue.length, 0);
});

test('repository preserves network-first results and falls back on network errors or offline access', async () => {
  const repository = new BaseRepository(new IndexedDBService());
  const cached = { id: 1, source: 'cache' };
  const fresh = { id: 1, source: 'network' };
  let saved;
  const config = { context: 'test', fetchRemote: async () => fresh, saveLocal: async (value) => { saved = value; }, getLocal: async () => cached };
  repository.setOnlineOverride(true);
  assert.equal(await repository.executeWithFallback(config), fresh);
  assert.equal(saved, fresh);
  assert.equal(await repository.executeWithFallback({ ...config, fetchRemote: async () => { throw new Error('offline'); } }), cached);
  repository.setOnlineOverride(false);
  assert.equal(await repository.executeWithFallback(config), cached);
  await assert.rejects(repository.executeWithFallback({ ...config, getLocal: async () => null }), /nessun dato locale/);
});

test('headless storage isolates saved and retrieved records and supports compound indexes', async () => {
  const storage = new IndexedDBService();
  const record = { cacheKey: 'episode', seriesId: 1, seasonNumber: 2, episodeNumber: 3, data: { name: 'Episode' } };
  await storage.put(STORES.EPISODES, record);
  record.data.name = 'changed';
  const [saved] = await storage.getByIndex(STORES.EPISODES, 'episodeKey', [1, 2, 3]);
  assert.equal(saved.data.name, 'Episode');
  saved.data.name = 'changed again';
  assert.equal((await storage.get(STORES.EPISODES, 'episode')).data.name, 'Episode');
  await storage.delete(STORES.EPISODES, 'episode');
  assert.equal(await storage.get(STORES.EPISODES, 'episode'), null);
});

test('upcoming seasons retain returning-season detection and reject ongoing or failed items', async () => {
  let detail;
  const backend = new SeriesBackend({ getTvSeriesSummary: async () => {
    if (detail instanceof Error) throw detail;
    return detail;
  } });
  const today = '2030-01-01';
  detail = { status: 'Returning Series', seasons: [{ season_number: 2, air_date: today }], next_episode_to_air: { season_number: 3, episode_number: 1, air_date: today } };
  let result = await backend._enrichUpcomingSeasonItem({ id: 1, firstAirDate: '2020-01-01' }, today);
  assert.equal(result?.upcomingSeason?.seasonNumber, 2);
  detail.seasons = [];
  result = await backend._enrichUpcomingSeasonItem({ id: 1, firstAirDate: '2020-01-01' }, today);
  assert.equal(result?.upcomingSeason?.seasonNumber, 3);
  detail.next_episode_to_air.episode_number = 2;
  assert.equal(await backend._enrichUpcomingSeasonItem({ id: 1, firstAirDate: '2020-01-01' }, today), null);
  detail = new Error('detail unavailable');
  assert.equal(await backend._enrichUpcomingSeasonItem({ id: 1, firstAirDate: '2020-01-01' }, today), null);
});

test('career cameos preserve movie billing thresholds, TV episode limits, explicit roles and exclusions', () => {
  const person = new Person({
    id: 42,
    name: 'Actor',
    popularity: DEFAULT_CAMEO_MIN_POPULARITY + 1,
    movie_credits: { cast: [
      { id: 1, title: 'Lead', order: 7 },
      { id: 2, title: 'Guest', order: 8, popularity: 2, release_date: '2020-01-01' },
      { id: 3, title: 'Self role', character: 'Himself', popularity: 3 },
      { id: 4, title: 'Oscars', character: 'Himself', popularity: 20 }
    ] },
    tv_credits: { cast: [
      { id: 5, name: 'Long role', episode_count: 3 },
      { id: 6, name: 'Guest', episode_count: 2, popularity: 1, first_air_date: '2021-01-01' },
      { id: 7, name: 'Explicit', character: 'Cameo', episode_count: 20, popularity: 4 },
      { id: 8, name: 'Unknown duration', episode_count: 0 }
    ] }
  });
  const combined = extractAllActorCareerCameos(person);
  const movies = combined.filter((item) => item.mediaType === 'movie');
  const series = combined.filter((item) => item.mediaType === 'tv');
  assert.deepEqual(movies.map((item) => item.id), [3, 2]);
  assert.deepEqual(series.map((item) => item.id), [7, 6]);
  assert.deepEqual(combined.map((item) => item.id), [7, 3, 2, 6]);
  assert.equal(movies[1].releaseDate, '2020-01-01');
  assert.equal(series[1].firstAirDate, '2021-01-01');
  assert.equal('order' in movies[1], false);
  assert.equal('episodeCount' in series[1], false);
});

test('career cameos and media cameos enforce symmetric popularity threshold and explicit/self bypass', () => {
  const highPop = DEFAULT_CAMEO_MIN_POPULARITY + 1.12;
  const lowPop = Math.max(0, DEFAULT_CAMEO_MIN_POPULARITY - 0.8);

  const highPopPerson = new Person({
    id: 11824,
    name: 'Tom Welling',
    popularity: highPop,
    movie_credits: { cast: [{ id: 500, title: 'Guest Movie', character: 'Guest', order: 8, popularity: 25 }] },
    tv_credits: { cast: [{ id: 89247, name: 'Batwoman', character: 'Clark Kent', episode_count: 1, popularity: 18 }] }
  });
  const lowPopPerson = new Person({
    id: 20001,
    name: 'Background Actor',
    popularity: lowPop,
    movie_credits: { cast: [
      { id: 500, title: 'Guest Movie', character: 'Waiter', order: 8, popularity: 25 },
      { id: 501, title: 'Self Movie', character: 'Himself', order: 12, popularity: 10 }
    ] },
    tv_credits: { cast: [
      { id: 89247, name: 'Batwoman', character: 'Guard', episode_count: 1, popularity: 18 },
      { id: 89248, name: 'Meta Show', character: 'Himself', episode_count: 5, popularity: 12 }
    ] }
  });

  const highCameos = extractAllActorCareerCameos(highPopPerson);
  const lowCameos = extractAllActorCareerCameos(lowPopPerson);

  const mediaMovie = extractCameosFromMovieCast(new Movie({
    id: 500,
    title: 'Guest Movie',
    cast: [
      { id: 11824, name: 'Tom Welling', character: 'Guest', order: 8, popularity: highPop },
      { id: 20001, name: 'Background Actor', character: 'Waiter', order: 8, popularity: lowPop }
    ]
  }), { excludeMainCast: false });

  const mediaSeries = extractCameosFromSeriesCast(new Series({
    id: 89247,
    name: 'Batwoman',
    aggregate_credits: {
      cast: [
        { id: 11824, name: 'Tom Welling', total_episode_count: 1, popularity: highPop, roles: [{ character: 'Clark Kent' }] },
        { id: 20001, name: 'Background Actor', total_episode_count: 1, popularity: lowPop, roles: [{ character: 'Guard' }] }
      ]
    }
  }));

  const metaSeries = extractCameosFromSeriesCast(new Series({
    id: 89248,
    name: 'Meta Show',
    aggregate_credits: {
      cast: [
        { id: 20001, name: 'Background Actor', total_episode_count: 5, popularity: lowPop, roles: [{ character: 'Himself' }] }
      ]
    }
  }));

  // High-popularity actor matches symmetrically on both Person and Media sides
  assert.deepEqual(highCameos.map((item) => [item.mediaType, item.id]), [['movie', 500], ['tv', 89247]]);
  assert.deepEqual(mediaMovie.map((item) => item.id), [11824]);
  assert.deepEqual(mediaSeries.map((item) => item.id), [11824]);

  // Low-popularity actor is excluded on both sides for non-explicit minor/short roles,
  // while explicit self roles pass on both sides regardless of popularity or episode count
  assert.deepEqual(lowCameos.map((item) => [item.mediaType, item.id]), [['tv', 89248], ['movie', 501]]);
  assert.deepEqual(metaSeries.map((item) => item.id), [20001]);
});

test('career cameos and series cameos deduplicate repeated TMDB credits per media or actor', () => {
  const person = new Person({
    id: 57755,
    name: 'Woody Harrelson',
    popularity: 6.93,
    movie_credits: {
      cast: [
        { id: 1300968, title: "Hunger Games - L'alba sulla mietitura", character: 'Haymitch', order: 8, popularity: 373 },
        { id: 1300968, title: "Hunger Games - L'alba sulla mietitura", character: 'Older Haymitch Abernathy', order: 42, popularity: 373 },
        { id: 999, title: 'Lead Dual Role', character: 'Protagonist', order: 0, popularity: 50 },
        { id: 999, title: 'Lead Dual Role', character: 'Minor Extra', order: 30, popularity: 50 }
      ]
    }
  });

  const careerMovies = extractAllActorCareerCameos(person);
  assert.deepEqual(careerMovies.map((c) => c.id), [1300968]);
  assert.equal(careerMovies[0].character, 'Haymitch / Older Haymitch Abernathy');
  assert.equal('order' in careerMovies[0], false);

  const seriesCameos = extractCameosFromSeriesCast(new Series({
    id: 500,
    name: 'Test Series',
    credits: {
      cast: [
        { id: 57755, name: 'Woody Harrelson', character: 'Haymitch', total_episode_count: 1, popularity: 6.93 },
        { id: 57755, name: 'Woody Harrelson', character: 'Older Haymitch Abernathy', total_episode_count: 1, popularity: 6.93 }
      ]
    }
  }));
  assert.equal(seriesCameos.length, 1);
  assert.equal(seriesCameos[0].character, 'Haymitch / Older Haymitch Abernathy');
});

test('filmography retains TV-first ties, exclusions, field projection, cameo split and popularity sorting', async () => {
  const backend = new PersonBackend({ getPersonDetails: async () => ({
    id: 42,
    tvCredits: { cast: [{ id: 1, name: 'Series', popularity: 3, first_air_date: '2020-01-01' }], crew: [] },
    movieCredits: { cast: [
      { id: 2, title: 'Movie', popularity: 3, release_date: '2022-01-01' },
      { id: 3, title: 'Documentary', genreIds: [99], popularity: 100 }
    ], crew: [{ id: 4, title: 'Crew movie', job: 'Director' }] }
  }) });
  const profile = await backend.getPersonProfile({ personId: 42 });
  const all = buildPersonFilmography(profile);
  assert.deepEqual(all.credits.map((item) => item.id), [1, 2]);
  assert.equal(all.credits[1].title, 'Movie');
  assert.equal(all.credits[1].mediaType, 'movie');
  assert.equal(all.credits[1].releaseDate, '2022-01-01');
  assert.equal(all.credits[1].firstAirDate, '2022-01-01');
  assert.equal(all.creativeCredits[0].mediaType, 'movie');
  assert.deepEqual(all.creativeCredits[0].creditRoleKeys, ['detail.directing']);
  assert.deepEqual(all.cameos, []);
  assert.deepEqual(buildPersonFilmography(null), { cameos: [], credits: [], creativeCredits: [] });
});

function socialFixture() {
  const documents = new Map();
  let txQueue = Promise.resolve();
  const counters = { reads: 0, writes: 0, failOnWrite: null };
  const adapter = {
    async getDocument(_, collection, id) {
      counters.reads += 1;
      return structuredClone(documents.get(`${collection}/${id}`) ?? null);
    },
    async setDocument(_, collection, id, data, options = {}) {
      counters.writes += 1;
      if (counters.failOnWrite && counters.writes === counters.failOnWrite) {
        throw new Error('simulated write failure');
      }
      const key = `${collection}/${id}`;
      documents.set(key, structuredClone({ ...(options.merge ? documents.get(key) : {}), ...data }));
    },
    async deleteDocument(_, collection, id) {
      counters.writes += 1;
      if (counters.failOnWrite && counters.writes === counters.failOnWrite) {
        throw new Error('simulated write failure');
      }
      documents.delete(`${collection}/${id}`);
    },
    async queryByField(_, collection, field, value) {
      return [...documents].filter(([key, data]) => key.startsWith(`${collection}/`) && data[field] === value)
        .map(([, data]) => structuredClone(data));
    },
    async getCollection(_, collection) {
      return [...documents].filter(([key]) => key.startsWith(`${collection}/`))
        .map(([, data]) => structuredClone(data));
    },
    async runTransaction(db, updateFunction) {
      const run = async () => {
        const snapshot = new Map(structuredClone([...documents.entries()]));
        const stagedWrites = [];
        const tx = {
          getDocument: (collection, id) => adapter.getDocument(db, collection, id),
          setDocument(collection, id, data, options = {}) {
            stagedWrites.push({ type: 'set', collection, id, data: structuredClone(data), options });
          },
          deleteDocument(collection, id) {
            stagedWrites.push({ type: 'delete', collection, id });
          }
        };
        const result = await updateFunction(tx);
        try {
          for (const op of stagedWrites) {
            if (op.type === 'set') {
              await adapter.setDocument(db, op.collection, op.id, op.data, op.options);
            } else {
              await adapter.deleteDocument(db, op.collection, op.id);
            }
          }
          return result;
        } catch (err) {
          documents.clear();
          for (const [k, v] of snapshot.entries()) documents.set(k, v);
          throw err;
        }
      };
      const next = txQueue.then(run, run);
      txQueue = next.catch(() => {});
      return next;
    },
    timestamp: () => '2030-01-01T00:00:00.000Z'
  };
  const storage = new IndexedDBService();
  const userBackend = new UserBackend({}, adapter);
  const social = new SocialBackend({}, adapter);
  const reviews = new ReviewBackend({}, adapter);
  return { documents, storage, userBackend, social, reviews, counters };
}

test('friend requests preserve serialized fields, authorization, User model and atomicity', async () => {
  const { documents, social, counters } = socialFixture();
  documents.set('users/alice', { uid: 'alice', username: 'Alice', friends: [] });
  documents.set('users/bob', { uid: 'bob', username: 'Bob', friends: [] });
  const request = await social.sendFriendRequest('alice', 'bob');
  assert.deepEqual(documents.get(`friend_requests/${request.id}`), { ...request });
  await assert.rejects(social.sendFriendRequest('alice', 'bob'), /already pending/);
  await assert.rejects(social.rejectFriendRequest(request.id, ''), /actingUid is required/);
  await assert.rejects(social.acceptFriendRequest(request.id, ''), /actingUid is required/);
  await assert.rejects(social.rejectFriendRequest(request.id, 'outsider'), /Only sender or recipient/);

  counters.writes = 0;
  counters.failOnWrite = 2;
  await assert.rejects(social.acceptFriendRequest(request.id, 'bob'), /simulated write failure/);
  counters.failOnWrite = null;
  assert.deepEqual(documents.get('users/alice').friends, []);
  assert.deepEqual(documents.get('users/bob').friends, []);
  assert.equal(documents.has(`friend_requests/${request.id}`), true);

  const accepted = await social.acceptFriendRequest(request.id, 'bob');
  assert.ok(accepted.senderProfile instanceof User);
  assert.deepEqual(accepted.senderFriends, ['bob']);
  assert.deepEqual(accepted.recipientFriends, ['alice']);
  assert.equal(documents.has(`friend_requests/${request.id}`), false);

  counters.writes = 0;
  counters.failOnWrite = 2;
  await assert.rejects(social.removeFriendship('alice', 'bob'), /simulated write failure/);
  counters.failOnWrite = null;
  assert.deepEqual(documents.get('users/alice').friends, ['bob']);
  assert.deepEqual(documents.get('users/bob').friends, ['alice']);
});

test('reverse friend request is rejected without auto-accepting', async () => {
  const { documents, social, counters } = socialFixture();
  documents.set('users/alice', { uid: 'alice', username: 'Alice', friends: [] });
  documents.set('users/bob', { uid: 'bob', username: 'Bob', friends: [] });
  await social.sendFriendRequest('alice', 'bob');
  counters.reads = 0;
  await assert.rejects(social.sendFriendRequest('bob', 'alice'), /Incoming friend request already pending/);
  assert.equal(counters.reads, 4);
  assert.deepEqual(documents.get('users/alice').friends, []);
  assert.deepEqual(documents.get('users/bob').friends, []);
  assert.equal(documents.has('friend_requests/alice_bob'), true);
});

test('offline session preserves ownership while profile writes require connectivity', async () => {
  const { storage, userBackend, reviews, documents } = socialFixture();
  const repository = new UserRepository(userBackend, storage, { reviewRepository: new ReviewRepository(reviews, storage) });
  documents.set('users/alice', {
    uid: 'alice',
    username: 'Alice',
    language: 'it-IT',
    friends: ['bob'],
    reviews: [{ id: 'rev_1', targetKey: 'movie:1' }],
    watchlist: [{ targetKey: 'movie:999', mediaType: 'movie', mediaId: 999 }],
    favorites: []
  });
  await repository._saveUserLocal(new User({ uid: 'alice', username: 'Alice', language: 'it-IT', friends: ['bob'], reviews: [], watchlist: [] }), { isSessionUser: true });
  repository.setOnlineOverride(false);
  assert.equal((await repository.getSessionUser('alice'))?.username, 'Alice');
  assert.equal(await repository.getSessionUser('bob'), null);
  await assert.rejects(repository.saveUser({ uid: 'alice', email: 'a@b.it' }), /offline/i);
  await assert.rejects(repository.updateUser('alice', { language: 'en-US' }), /offline/i);
  await assert.rejects(repository.changePreference('alice', 'watchlist', createMediaReference({ mediaType: 'movie', mediaId: 550 }), true), /offline/i);
  assert.equal((await storage.get(STORES.USERS, 'user:alice')).data.language, 'it-IT');
  assert.deepEqual((await storage.get(STORES.USERS, 'user:alice')).data.watchlist, []);
  assert.equal(documents.get('users/alice').language, 'it-IT');
});

test('UserBackend protects language, trims username, keeps concurrent preferences and fails without getCollection', async () => {
  const { userBackend, documents } = socialFixture();
  const created = await userBackend.upsertUser({ uid: 'u1', email: 'a@b.it', language: 'en-US' }, '  Alice  ');
  assert.equal(created.username, 'Alice');
  await userBackend.upsertUser(new User({ uid: 'u1', email: 'a@b.it' }), '  Alice2  ');
  assert.equal(documents.get('users/u1').language, 'en-US');
  assert.equal(documents.get('users/u1').username, 'Alice2');

  await Promise.all([
    userBackend.updatePreference('u1', 'watchlist', createMediaReference({ mediaType: 'movie', mediaId: 10 }), true),
    userBackend.updatePreference('u1', 'watchlist', createMediaReference({ mediaType: 'movie', mediaId: 20 }), true)
  ]);
  assert.deepEqual(documents.get('users/u1').watchlist.map((item) => item.targetKey), ['movie:10', 'movie:20']);

  await userBackend.updateUser('u1', { friends: ['hacker'], reviews: [{ id: 'fake' }], language: 'fr-FR' });
  assert.deepEqual(documents.get('users/u1').friends, []);
  assert.deepEqual(documents.get('users/u1').reviews, []);
  assert.equal(documents.get('users/u1').language, 'fr-FR');

  await assert.rejects(userBackend.updateUser('ghost', { language: 'en-US' }), /User profile not found/);
  await assert.rejects(userBackend.updatePreference('ghost', 'watchlist', createMediaReference({ mediaType: 'movie', mediaId: 10 }), true), /User profile not found/);
  assert.equal(documents.has('users/ghost'), false);

  const brokenBackend = new UserBackend({}, { getCollection: undefined });
  await assert.rejects(brokenBackend.getUsersByUsername('ali'), TypeError);
});

test('UserRepository dedupes getUser, syncs media_stats on preference updates and clears deleted users', async () => {
  const { storage, userBackend, reviews, documents } = socialFixture();
  const reviewRepo = new ReviewRepository(reviews, storage);
  let reads = 0;
  const countingBackend = {
    ...userBackend,
    getUserById: async (uid) => { reads += 1; return userBackend.getUserById(uid); },
    updateUser: (uid, data) => userBackend.updateUser(uid, data),
    updatePreference: (uid, list, item, add) => userBackend.updatePreference(uid, list, item, add)
  };
  const repository = new UserRepository(/** @type {any} */ (countingBackend), storage, { reviewRepository: reviewRepo });
  documents.set('users/alice', { uid: 'alice', username: 'Alice', language: 'it-IT', watchlist: [], friends: [] });

  repository.setOnlineOverride(true);
  const [first, second] = await Promise.all([repository.getUser('alice'), repository.getUser('alice')]);
  assert.equal(reads, 1);
  assert.equal(first?.username, 'Alice');
  assert.equal(second?.username, 'Alice');

  await Promise.all([
    repository.changePreference('alice', 'watchlist', createMediaReference({ mediaType: 'movie', mediaId: 550 }), true),
    repository.changePreference('alice', 'watchlist', createMediaReference({ mediaType: 'movie', mediaId: 680 }), true)
  ]);
  assert.deepEqual(documents.get('users/alice').watchlist.map((i) => i.targetKey), ['movie:550', 'movie:680']);
  assert.deepEqual(documents.get('media_stats/movie:550').watchlistedBy, ['alice']);
  assert.deepEqual(documents.get('media_stats/movie:680').watchlistedBy, ['alice']);

  // Remote deleted user clears stale local cache.
  documents.delete('users/alice');
  assert.equal(await repository.getUser('alice'), null);
  assert.equal(await storage.get(STORES.USERS, 'user:alice'), null);
});

test('UserRepository handles IDB failure best-effort, ignores stale getUser overwrites and avoids duplicate session writes', async () => {
  const { storage, userBackend, reviews, documents } = socialFixture();
  const reviewRepo = new ReviewRepository(reviews, storage);
  documents.set('users/alice', { uid: 'alice', username: 'Alice', language: 'it-IT', watchlist: [], friends: [] });

  // C. Active session getSessionUser writes at most twice (user + session) online and 0 times offline.
  let putCount = 0;
  const origPut = storage.put.bind(storage);
  storage.put = async (store, record) => {
    if (store === STORES.USERS) putCount += 1;
    return origPut(store, record);
  };
  const sessionRepo = new UserRepository(userBackend, storage, { reviewRepository: reviewRepo });
  sessionRepo.setOnlineOverride(true);
  await sessionRepo.getSessionUser('alice');
  putCount = 0;
  await sessionRepo.getSessionUser('alice');
  assert.equal(putCount, 2);
  sessionRepo.setOnlineOverride(false);
  putCount = 0;
  await sessionRepo.getSessionUser('alice');
  assert.equal(putCount, 0);

  // B. Stale in-flight getUser must not overwrite a newer preference write in IndexedDB.
  let releaseRead;
  const slowRead = new Promise((resolve) => { releaseRead = resolve; });
  const racingBackend = {
    ...userBackend,
    getUserById: async (uid) => {
      const snapshot = await userBackend.getUserById(uid);
      await slowRead;
      return snapshot;
    },
    updatePreference: (uid, list, item, add) => userBackend.updatePreference(uid, list, item, add)
  };
  const raceRepo = new UserRepository(/** @type {any} */ (racingBackend), storage, { reviewRepository: reviewRepo });
  raceRepo.setOnlineOverride(true);
  const pendingRead = raceRepo.getUser('alice');
  await raceRepo.changePreference('alice', 'watchlist', createMediaReference({ mediaType: 'movie', mediaId: 550 }), true);
  releaseRead();
  await pendingRead;
  assert.deepEqual((await storage.get(STORES.USERS, 'user:alice')).data.watchlist.map((i) => i.targetKey), ['movie:550']);

  // A. IndexedDB failure after remote commit must not reject or skip media_stats sync.
  const failingStorage = {
    ...storage,
    get: storage.get.bind(storage),
    delete: storage.delete.bind(storage),
    put: async (store, record) => {
      if (store === STORES.USERS) throw new Error('IDB quota exceeded');
      return origPut(store, record);
    }
  };
  const resilientRepo = new UserRepository(userBackend, /** @type {any} */ (failingStorage), { reviewRepository: reviewRepo });
  resilientRepo.setOnlineOverride(true);
  const updated = await resilientRepo.changePreference('alice', 'watchlist', createMediaReference({ mediaType: 'movie', mediaId: 680 }), true);
  assert.deepEqual(updated.watchlist.map((i) => i.targetKey), ['movie:550', 'movie:680']);
  assert.deepEqual(documents.get('media_stats/movie:680').watchlistedBy, ['alice']);
  const savedProfile = await resilientRepo.updateUser('alice', { language: 'en-US' });
  assert.equal(savedProfile.language, 'en-US');
});

test('review persistence stores full review objects, ratings, likes and serialized fields', async () => {
  const { storage, reviews, documents } = socialFixture();
  const repository = new ReviewRepository(reviews, storage);
  repository.setOnlineOverride(true);
  await storage.put(STORES.USERS, { cacheKey: 'user:alice', data: { uid: 'alice', reviews: [] } });
  documents.set('media_stats/movie:42', { targetKey: 'movie:42', mediaType: 'movie', mediaId: 42, ratingCount: 0, ratingSum: 0 });
  const { review, stats, userReviews } = await repository.saveReview('alice', { ...buildMediaReference('movie', 42), rating: 4.5 });
  assert.deepEqual(documents.get(`media_reviews/${review.id}`), { ...review });
  assert.deepEqual(userReviews, [{ ...review }]);
  assert.equal('liked' in userReviews[0], false);
  assert.equal(review.text, '', 'Review comments must be optional');
  assert.equal(stats.averageRating, 4.5);
  assert.equal('likedBy' in stats, false);
  assert.equal('id' in stats, false);
  assert.equal('averageRating' in documents.get('media_stats/movie:42'), false);
  const updated = await repository.saveReview('alice', { ...buildMediaReference('movie', 42), rating: 4 });
  assert.equal(updated.stats.ratingCount, 1);
  assert.equal(updated.stats.averageRating, 4);
  await assert.rejects(repository.saveReview('alice', { ...buildMediaReference('movie', 43) }), /rating from 1 to 5/);
  await assert.rejects(repository.saveReview('alice', { ...buildMediaReference('movie', 43), rating: 5.5 }), /rating from 1 to 5/);
  const seasonReview = await repository.saveReview('alice', {
    ...buildMediaReference('season', 42, 1),
    rating: 4
  });
  assert.equal(seasonReview.review.targetKey, 'season:42:1');
  const episodeReview = await repository.saveReview('alice', {
    ...buildMediaReference('episode', 42, 1, 2),
    rating: 4
  });
  assert.equal(episodeReview.review.targetKey, 'episode:42:1:2');
  const removed = await repository.removeReview('alice', review.id);
  assert.equal(removed.stats?.ratingCount, 0);
});

test('media stats reuse the requested target and preserve stored ratings on a preference update', async () => {
  const { reviews, documents } = socialFixture();
  const target = buildMediaReference('episode', 1418, 0, 1);
  const key = `media_stats/${target.targetKey}`;
  documents.set(key, { ratingCount: 2, ratingSum: 7, watchlistedBy: ['bob'] });

  const before = await reviews.getMediaStats(target);
  const stats = await reviews.syncMediaPreference('alice', target, 'watchlist', true);
  assert.equal(before.targetKey, target.targetKey);
  assert.deepEqual(before.watchlistedBy, ['bob']);
  assert.deepEqual(stats.watchlistedBy, ['bob', 'alice']);
  assert.equal(stats.averageRating, 3.5);
  assert.deepEqual(documents.get(key), {
    ...stats,
    targetKey: target.targetKey,
    mediaType: target.mediaType,
    mediaId: target.mediaId,
    seasonNumber: target.seasonNumber,
    episodeNumber: target.episodeNumber
  });
});

test('review writes validate rating, require targetKey and never recreate deleted users', async () => {
  const { reviews, counters, documents } = socialFixture();
  const target = buildMediaReference('tv', 42);
  await assert.rejects(reviews.saveReview({ uid: 'alice', ...target, rating: 6 }), /rating from 1 to 5/);
  assert.equal(counters.reads, 0);
  await assert.rejects(reviews.saveReview({ uid: 'alice', mediaType: 'series', mediaId: 42, rating: 4 }), /review\.targetKey is required/);
  assert.throws(() => buildMediaReference('series', 42), /Unsupported media type/);
  const { review } = await reviews.saveReview({ uid: 'alice', ...target, rating: 4 });
  assert.equal(review.targetKey, 'tv:42');
  assert.equal(documents.has('users/alice'), false);
});

test('review edits recover missing or empty stats and only the author can delete', async () => {
  const { reviews, documents } = socialFixture();
  const input = { uid: 'alice', ...buildMediaReference('movie', 42), rating: 4 };
  const { review } = await reviews.saveReview(input);
  const key = 'media_stats/movie:42';
  documents.delete(key);
  const { stats } = await reviews.saveReview({ ...input, rating: 5 });
  assert.equal(stats.ratingCount, 1);
  assert.equal(stats.ratingSum, 5);

  documents.get(key).ratingCount = 0;
  const edited = await reviews.saveReview(input);
  assert.equal(edited.stats.ratingCount, 1);
  assert.equal(edited.stats.ratingSum, 4);
  await assert.rejects(reviews.deleteReview(review.id), /actingUid is required/);
  await assert.rejects(reviews.deleteReview(review.id, 'bob'), /Only the author/);
  documents.get(key).ratingSum = 5;
  const removed = await reviews.deleteReview(review.id, 'alice');
  assert.equal(removed.stats.ratingCount, 0);
  assert.equal(removed.stats.ratingSum, 0);
});

test('review transactions preserve concurrent likes and remote users.reviews without local user cache', async () => {
  const { storage, reviews, documents } = socialFixture();
  const repository = new ReviewRepository(reviews, storage);
  repository.setOnlineOverride(true);
  documents.set('users/alice', { uid: 'alice', reviews: [] });

  const first = await repository.saveReview('alice', { ...buildMediaReference('movie', 10), rating: 4 });
  // Empty local user cache must never drop existing remote references on save or remove.
  await storage.delete(STORES.USERS, 'user:alice');
  const second = await repository.saveReview('alice', { ...buildMediaReference('movie', 20), rating: 5 });
  assert.equal(documents.get('users/alice').reviews.length, 2);
  assert.equal(second.userReviews.length, 2);

  await repository.removeReview('alice', first.review.id);
  assert.equal(documents.get('users/alice').reviews.length, 1);
  assert.equal(documents.get('users/alice').reviews[0].id, second.review.id);

  await Promise.all([
    reviews.toggleReviewLike(second.review.id, 'u1'),
    reviews.toggleReviewLike(second.review.id, 'u2')
  ]);
  assert.deepEqual(documents.get(`media_reviews/${second.review.id}`).likes, ['u1', 'u2']);
});

test('User preserves ISO timestamps directly without conversion helpers', () => {
  const user = new User({
    uid: 'alice',
    createdAt: '2026-01-02T03:04:05.000Z',
    updatedAt: '2026-01-02T03:04:05.000Z'
  });
  assert.equal(user.createdAt, '2026-01-02T03:04:05.000Z');
  assert.equal(user.updatedAt, '2026-01-02T03:04:05.000Z');
});

test('social and review mutations remain unavailable offline', async () => {
  const { storage, userBackend, social, reviews, documents } = socialFixture();
  const socialRepository = new SocialRepository(social, userBackend, storage);
  const reviewRepository = new ReviewRepository(reviews, storage);
  for (const repository of [socialRepository, reviewRepository]) repository.setOnlineOverride(false);
  await assert.rejects(socialRepository.sendFriendRequest('alice', 'bob'), /offline/);
  await assert.rejects(socialRepository.acceptFriendRequest('alice_bob', 'bob'), /offline/);
  await assert.rejects(socialRepository.rejectFriendRequest('alice_bob', 'bob'), /offline/);
  await assert.rejects(socialRepository.removeFriend('alice', 'bob'), /offline/);
  await assert.rejects(socialRepository.getIncomingFriendRequests('alice'), /offline/);
  await assert.rejects(socialRepository.getOutgoingFriendRequests('alice'), /offline/);
  await assert.rejects(socialRepository.getFriendsProfiles('alice'), /offline/);
  await assert.rejects(socialRepository.searchUsersByUsername('bob'), /offline/);
  await assert.rejects(reviewRepository.saveReview('alice', { mediaId: 42 }), /offline/);
  assert.equal(documents.size, 0);
});

test('accepting and removing a friend updates only the current profile and its offline session', async () => {
  const { documents, storage, userBackend, social } = socialFixture();
  const users = new UserRepository(userBackend, storage);
  const repository = new SocialRepository(social, userBackend, storage);
  documents.set('users/alice', { uid: 'alice', friends: [] });
  documents.set('users/bob', { uid: 'bob', friends: [] });
  repository.setOnlineOverride(true);
  users.setOnlineOverride(true);
  await users.getSessionUser('bob');
  users.setOnlineOverride(false);

  const request = await repository.sendFriendRequest('alice', 'bob');
  await repository.acceptFriendRequest(request.id, 'bob');
  assert.deepEqual((await users.getSessionUser('bob')).friends, ['alice']);
  assert.deepEqual((await users.getSessionUser()).friends, ['alice']);

  await repository.removeFriend('bob', 'alice');
  assert.deepEqual((await users.getSessionUser('bob')).friends, []);
  assert.deepEqual((await users.getSessionUser()).friends, []);
  assert.equal(await storage.get(STORES.USERS, 'user:alice'), null);
  assert.deepEqual(await storage.getAll(STORES.FRIEND_REQUESTS), []);
});

test('social user search and requests run online-only without local fallback or caching other users', async () => {
  const { documents, storage, userBackend, social, reviews } = socialFixture();
  const repository = new SocialRepository(social, userBackend, storage);
  repository.setOnlineOverride(true);
  documents.set('users/alice', { uid: 'alice', username: 'Alice', photoURL: 'https://img/alice.png', friends: [] });
  documents.set('users/bob', { uid: 'bob', username: 'BobRoss', photoURL: 'https://img/bob.png', friends: [] });

  const sent = await repository.sendFriendRequest('alice', 'bob');
  assert.equal(sent.fromPhotoURL, 'https://img/alice.png');
  assert.equal(sent.toPhotoURL, 'https://img/bob.png');
  const outgoing = await repository.getOutgoingFriendRequests('alice');
  assert.equal(outgoing[0]?.toPhotoURL, 'https://img/bob.png');

  const byPrefix = await repository.searchUsersByUsername('bob', { excludeUid: 'alice' });
  assert.deepEqual(byPrefix.map((u) => u.uid), ['bob']);
  const byUid = await repository.searchUsersByUsername('bob', { excludeUid: 'alice' });
  assert.deepEqual(byUid.map((u) => u.uid), ['bob']);
  assert.equal((await storage.getAll(STORES.USERS)).length, 0);
  assert.equal((await storage.getAll(STORES.FRIEND_REQUESTS)).length, 0);

  // Best-effort IndexedDB failure must not fail committed social/review writes, and offline getMediaStats miss rejects.
  const failingStorage = {
    ...storage,
    get: async () => { throw new Error('IDB unavailable'); },
    put: async () => { throw new Error('IDB quota exceeded'); },
    putMany: async () => { throw new Error('IDB quota exceeded'); },
    delete: async () => { throw new Error('IDB unavailable'); }
  };
  const resilientSocial = new SocialRepository(social, userBackend, /** @type {any} */ (failingStorage));
  resilientSocial.setOnlineOverride(true);
  const accepted = await resilientSocial.acceptFriendRequest(sent.id, 'bob');
  assert.deepEqual(accepted.recipientFriends, ['alice']);

  const resilientReviews = new ReviewRepository(reviews, /** @type {any} */ (failingStorage));
  resilientReviews.setOnlineOverride(true);
  const savedReview = await resilientReviews.saveReview('alice', { ...buildMediaReference('movie', 99), rating: 5 });
  assert.equal(savedReview.review.targetKey, 'movie:99');

  const offlineReviews = new ReviewRepository(reviews, storage);
  offlineReviews.setOnlineOverride(false);
  await assert.rejects(offlineReviews.getMediaStats(buildMediaReference('movie', 404)), /Connettività assente/);

  const failingRepo = new SocialRepository(
    /** @type {any} */ ({ getOutgoingFriendRequests: async () => { throw new Error('permission-denied'); } }),
    /** @type {any} */ ({ getUsersByUsername: async () => { throw new Error('permission-denied'); } }),
    storage
  );
  failingRepo.setOnlineOverride(true);
  await assert.rejects(failingRepo.getOutgoingFriendRequests('alice'), /permission-denied/);
  await assert.rejects(failingRepo.searchUsersByUsername('bob'), /permission-denied/);
});

test('media details fetch TMDB + Firestore in parallel, store community data separately and recompose on TTL hit or offline', async () => {
  const { storage, reviews, documents } = socialFixture();
  documents.set('users/alice', { uid: 'alice', username: 'Alice', reviews: [] });
  const reviewRepo = new ReviewRepository(reviews, storage);
  reviewRepo.setOnlineOverride(true);
  await reviewRepo.saveReview('alice', { ...buildMediaReference('movie', 550), rating: 4.5, text: 'Great film' });

  let tmdbCalls = 0;
  let firestoreStatsCalls = 0;
  let firestoreReviewsCalls = 0;
  const countingReviewBackend = {
    getMediaStats: (target) => { firestoreStatsCalls += 1; return reviews.getMediaStats(target); },
    getMediaReviews: (target) => { firestoreReviewsCalls += 1; return reviews.getMediaReviews(target); }
  };
  const fakeApi = {
    getMovieDetails: async (movieId, { language }) => {
      tmdbCalls += 1;
      return {
        id: Number(movieId),
        title: language === 'en-US' ? 'Fight Club' : 'Fight Club IT',
        overview: 'Plot'
      };
    }
  };
  const movieBackend = new MovieBackend(/** @type {any} */ (fakeApi), /** @type {any} */ (countingReviewBackend));
  const movieRepo = new MovieRepository(movieBackend, storage);
  movieRepo.setOnlineOverride(true);

  // 1. Lightweight fetch must not query Firestore community data.
  const light = await movieRepo.getMovieDetails({ movieId: 550, appendCredits: false, language: 'it-IT' });
  assert.equal(light.title, 'Fight Club IT');
  assert.equal(light.stats, undefined);
  assert.equal(light.reviews, undefined);
  assert.equal(tmdbCalls, 1);
  assert.equal(firestoreStatsCalls, 0);
  assert.equal(firestoreReviewsCalls, 0);

  // 2. Full online fetch retrieves TMDB + Firestore in parallel and stores TMDB without embedded stats/reviews.
  const full = await movieRepo.getMovieDetails({ movieId: 550, language: 'it-IT' });
  assert.equal(tmdbCalls, 2);
  assert.equal(firestoreStatsCalls, 1);
  assert.equal(firestoreReviewsCalls, 1);
  assert.equal(full.stats?.averageRating, 4.5);
  assert.equal(full.reviews?.length, 1);
  const storedMovie = await storage.get(STORES.MOVIES, 'movie:550:it-IT');
  assert.equal('stats' in storedMovie.data, false);
  assert.equal('reviews' in storedMovie.data, false);

  // 3. Review mutation + TTL cache hit refresh reflects updated stats/reviews with 0 TMDB and 0 Firestore reads.
  await reviewRepo.saveReview('alice', { ...buildMediaReference('movie', 550), rating: 5, text: 'Updated' });
  const refreshed = await movieRepo.getMovieDetails({ movieId: 550, language: 'it-IT' });
  assert.equal(tmdbCalls, 2);
  assert.equal(firestoreStatsCalls, 1);
  assert.equal(firestoreReviewsCalls, 1);
  assert.equal(refreshed.stats?.averageRating, 5);
  assert.equal(refreshed.reviews?.[0]?.text, 'Updated');

  // 4. Offline with cached detail recomposes movie + shared stats/reviews; missing detail offline rejects.
  movieRepo.setOnlineOverride(false);
  const offline = await movieRepo.getMovieDetails({ movieId: 550, language: 'it-IT' });
  assert.equal(offline.title, 'Fight Club IT');
  assert.equal(offline.stats?.averageRating, 5);
  assert.equal(offline.reviews?.[0]?.text, 'Updated');
  await assert.rejects(movieRepo.getMovieDetails({ movieId: 999, language: 'it-IT' }), /Connettività assente/);
});

test('series details aggregate tv, season and episode reviews while excluding same-ID movie reviews across online, TTL hit and offline', async () => {
  const { storage, reviews, documents } = socialFixture();
  documents.set('users/alice', { uid: 'alice', username: 'Alice', reviews: [] });
  const reviewRepo = new ReviewRepository(reviews, storage);
  reviewRepo.setOnlineOverride(true);
  await reviewRepo.saveReview('alice', { ...buildMediaReference('movie', 550), rating: 3, text: 'Movie review same ID' });
  await reviewRepo.saveReview('alice', { ...buildMediaReference('tv', 550), rating: 4, text: 'Series review' });
  await reviewRepo.saveReview('alice', { ...buildMediaReference('season', 550, 1), rating: 4.5, text: 'Season 1 review' });
  await reviewRepo.saveReview('alice', { ...buildMediaReference('episode', 550, 1, 2), rating: 5, text: 'Episode review' });

  let seriesCalls = 0;
  const fakeApi = {
    getTvSeriesDetails: async (seriesId) => {
      seriesCalls += 1;
      return { id: Number(seriesId), name: 'Series 550', overview: 'Overview' };
    }
  };
  const seriesBackend = new SeriesBackend(/** @type {any} */ (fakeApi), reviews);
  const seriesRepo = new SeriesRepository(seriesBackend, storage);
  seriesRepo.setOnlineOverride(true);

  const onlineSeries = await seriesRepo.getSeriesDetails({ seriesId: 550, language: 'it-IT' });
  assert.equal(seriesCalls, 1);
  assert.deepEqual(
    onlineSeries.reviews?.map((r) => r.targetKey).sort(),
    ['episode:550:1:2', 'season:550:1', 'tv:550']
  );

  // TTL hit recomposes all non-movie reviews from STORES.REVIEWS mediaId index.
  const cachedSeries = await seriesRepo.getSeriesDetails({ seriesId: 550, language: 'it-IT' });
  assert.equal(seriesCalls, 1);
  assert.deepEqual(
    cachedSeries.reviews?.map((r) => r.targetKey).sort(),
    ['episode:550:1:2', 'season:550:1', 'tv:550']
  );

  // Offline recomposition preserves tv + season + episode reviews without leaking movie:550.
  seriesRepo.setOnlineOverride(false);
  const offlineSeries = await seriesRepo.getSeriesDetails({ seriesId: 550, language: 'it-IT' });
  assert.deepEqual(
    offlineSeries.reviews?.map((r) => r.targetKey).sort(),
    ['episode:550:1:2', 'season:550:1', 'tv:550']
  );
  const movieRecords = await storage.getByIndex(STORES.REVIEWS, 'targetKey', 'movie:550');
  assert.equal(movieRecords.length, 1);
});
