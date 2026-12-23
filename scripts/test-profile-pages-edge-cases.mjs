import assert from 'node:assert/strict';
import test from 'node:test';
import {
  UserViewModel,
  PROFILE_COLLECTION_KEYS,
  filterByMediaType
} from '../src/viewmodel/user/UserViewModel.js';
import { UserRepository } from '../src/repository/user/UserRepository.js';
import { Movie } from '../src/models/Movie.js';
import { Series } from '../src/models/Series.js';
import { Season } from '../src/models/Season.js';
import { Episode } from '../src/models/Episode.js';
import { User } from '../src/models/User.js';
import { APP_ROUTES } from '../src/utils/appRoutes.js';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('Domain models expose canonical mediaType and filterByMediaType filters models and raw refs', () => {
  const movie = new Movie({ id: 10, title: 'Film' });
  const series = new Series({ id: 20, name: 'Serie' });
  const season = new Season({ id: 30, seriesId: 20, seasonNumber: 1 });
  const episode = new Episode({ id: 40, seriesId: 20, seasonNumber: 1, episodeNumber: 2 });

  assert.equal(movie.mediaType, 'movie');
  assert.equal(series.mediaType, 'tv');
  assert.equal(season.mediaType, 'season');
  assert.equal(episode.mediaType, 'episode');

  const mixed = [movie, series, season, episode];
  assert.equal(filterByMediaType(mixed, 'all').length, 4);
  assert.deepEqual(filterByMediaType(mixed, 'movie'), [movie]);
  assert.deepEqual(filterByMediaType(mixed, 'tv'), [series]);
  assert.deepEqual(filterByMediaType(mixed, 'season'), [season]);
  assert.deepEqual(filterByMediaType(mixed, 'episode'), [episode]);

  const rawRefs = [
    { mediaType: 'movie', mediaId: 10 },
    { mediaType: 'episode', mediaId: 20, seasonNumber: 1, episodeNumber: 2 }
  ];
  assert.equal(filterByMediaType(rawRefs, 'episode').length, 1);
  assert.equal(filterByMediaType(rawRefs, 'season').length, 0);
});

test('PROFILE_COLLECTION_KEYS and APP_ROUTES.profileCollectionOf enforce canonical slugs and optional ?type=', () => {
  assert.deepEqual([...PROFILE_COLLECTION_KEYS], ['watchlist', 'favorites', 'watched']);
  assert.equal(PROFILE_COLLECTION_KEYS.includes(/** @type {any} */ ('voted')), false);
  assert.equal(PROFILE_COLLECTION_KEYS.includes(/** @type {any} */ ('favourites')), false);
  assert.equal(PROFILE_COLLECTION_KEYS.includes(/** @type {any} */ ('constructor')), false);

  assert.equal(APP_ROUTES.profileCollectionOf('watchlist'), '/Cameos/profile/collection/watchlist');
  assert.equal(APP_ROUTES.profileCollectionOf('favourites'), '/Cameos/profile/collection/favorites');
  assert.equal(APP_ROUTES.profileCollectionOf('watchlist', undefined, 'all'), '/Cameos/profile/collection/watchlist');
  assert.equal(APP_ROUTES.profileCollectionOf('watchlist', undefined, 'episode'), '/Cameos/profile/collection/watchlist?type=episode');
  assert.equal(APP_ROUTES.profileCollectionOf('watched', 'u_friend', 'season'), '/Cameos/profile/u_friend/collection/watched?type=season');
});

test('UserViewModel.loadProfile reuses loaded state across routes, forces refresh on retry, and guards stale requests', async () => {
  let getUserCalls = 0;
  let resolveCalls = 0;
  const movie = new Movie({ id: 10, title: 'Matrix' });

  const userA = new User({
    uid: 'u_a',
    username: 'Alice',
    watchlist: [{ mediaType: 'movie', mediaId: 10 }]
  });
  const userB = new User({
    uid: 'u_b',
    username: 'Bob',
    watchlist: [{ mediaType: 'movie', mediaId: 10 }]
  });

  const movieRepoStub = /** @type {any} */ ({
    getMovieDetails: async () => {
      resolveCalls += 1;
      return movie;
    }
  });
  const seriesRepoStub = /** @type {any} */ ({
    getSeriesDetails: async () => null,
    getSeasonDetails: async () => null,
    getEpisodeDetails: async () => null
  });

  const vm = new UserViewModel(/** @type {any} */ ({
    getUser: async (uid) => {
      getUserCalls += 1;
      return uid === 'u_a' ? userA : userB;
    }
  }), { language: 'it-IT', movieRepository: movieRepoStub, seriesRepository: seriesRepoStub });

  await vm.loadProfile('u_a');
  assert.equal(vm.state.loadedUid, 'u_a');
  assert.equal(vm.state.resolvedWatchlist.length, 1);
  assert.equal(getUserCalls, 1);
  assert.equal(resolveCalls, 1);

  // Second call for same UID without force must reuse in-memory state (0 extra calls)
  await vm.loadProfile('u_a');
  assert.equal(getUserCalls, 1);
  assert.equal(resolveCalls, 1);

  // Explicit retry with force: true must refetch & rehydrate
  await vm.loadProfile('u_a', { force: true });
  assert.equal(getUserCalls, 2);
  assert.equal(resolveCalls, 2);

  // Rapid profile switch: slow u_slow must not overwrite newer u_fast
  const slowLoad = deferred();
  const fastLoad = deferred();
  const raceVm = new UserViewModel(/** @type {any} */ ({
    getVisitorProfile: (uid) => (uid === 'u_slow' ? slowLoad.promise : fastLoad.promise)
  }), { language: 'it-IT', movieRepository: movieRepoStub, seriesRepository: seriesRepoStub });

  const slowRun = raceVm.loadProfile('u_slow', { isVisitor: true });
  const fastRun = raceVm.loadProfile('u_fast', { isVisitor: true });

  fastLoad.resolve(new User({ uid: 'u_fast', username: 'Fast', watchlist: [{ mediaType: 'movie', mediaId: 10 }] }));
  await fastRun;
  assert.equal(raceVm.state.loadedUid, 'u_fast');
  assert.equal(raceVm.state.currentUser?.username, 'Fast');

  slowLoad.resolve(new User({ uid: 'u_slow', username: 'Slow', watchlist: [] }));
  await slowRun;
  assert.equal(raceVm.state.loadedUid, 'u_fast', 'Stale profile load must not overwrite newer loadedUid');
  assert.equal(raceVm.state.currentUser?.uid, 'u_fast', 'Stale profile load must not overwrite newer currentUser');
});

test('UserViewModel.syncFromUser keeps loadedUid on language-only change and invalidates on list swap or UID change', async () => {
  const movie1 = new Movie({ id: 1, title: 'One' });
  const vm = new UserViewModel(/** @type {any} */ ({
    getUser: async () => new User({ uid: 'u1', language: 'en-US', watchlist: [{ mediaType: 'movie', mediaId: 1 }] })
  }), {
    language: 'it-IT',
    movieRepository: /** @type {any} */ ({ getMovieDetails: async () => movie1 }),
    seriesRepository: /** @type {any} */ ({})
  });

  await vm.loadProfile('u1');
  assert.equal(vm.state.loadedUid, 'u1');
  assert.equal(vm.state.language, 'it-IT', 'loadProfile must preserve active UI language');

  // Language-only update (from LanguageContext -> AuthContext) must NOT invalidate loadedUid
  vm.syncFromUser(new User({
    uid: 'u1',
    language: 'en-US',
    updatedAt: '2026-11-27T12:00:00Z',
    watchlist: [{ mediaType: 'movie', mediaId: 1 }]
  }));
  assert.equal(vm.state.loadedUid, 'u1', 'Language-only profile update must not force re-fetch');

  // Same-length list swap (movie:1 -> movie:2) must invalidate loadedUid
  vm.syncFromUser(new User({
    uid: 'u1',
    language: 'en-US',
    updatedAt: '2026-11-27T12:05:00Z',
    watchlist: [{ mediaType: 'movie', mediaId: 2 }]
  }));
  assert.equal(vm.state.loadedUid, null, 'Replacing an item at the same list length must invalidate loadedUid');

  // Switching UID must clear stale resolved lists
  vm.setState({ loadedUid: 'u1' });
  vm.syncFromUser(new User({ uid: 'u2', watchlist: [] }));
  assert.equal(vm.state.loadedUid, null);
  assert.deepEqual(vm.state.resolvedWatchlist, []);
});

test('UserViewModel.loadProfile handles offline error + retry recovery and missing visitor cleanly', async () => {
  let shouldFail = true;
  const vm = new UserViewModel(/** @type {any} */ ({
    getVisitorProfile: async (uid) => {
      if (uid === 'ghost') return null;
      if (shouldFail) throw new Error('Network error');
      return new User({ uid, username: 'Recovered', watchlist: [] });
    }
  }), { language: 'it-IT', movieRepository: /** @type {any} */ ({}), seriesRepository: /** @type {any} */ ({}) });

  await vm.loadProfile('u_err', { isVisitor: true });
  assert.equal(vm.state.error, 'Network error');
  assert.equal(vm.state.loadedUid, null, 'Failed load must not mark target as loaded');

  shouldFail = false;
  await vm.loadProfile('u_err', { isVisitor: true, force: true });
  assert.equal(vm.state.error, null);
  assert.equal(vm.state.loadedUid, 'u_err');
  assert.equal(vm.state.currentUser?.username, 'Recovered');

  const missingVm = new UserViewModel(/** @type {any} */ ({
    getVisitorProfile: async () => null
  }), { language: 'it-IT', movieRepository: /** @type {any} */ ({}), seriesRepository: /** @type {any} */ ({}) });
  await missingVm.loadProfile('ghost', { isVisitor: true });
  assert.equal(missingVm.state.error, null);
  assert.equal(missingVm.state.currentUser, null);
  assert.equal(missingVm.state.loadedUid, 'ghost', 'Missing visitor must finish loading cleanly');
});

test('UserRepository.getVisitorProfile reads directly from UserBackend and UserViewModel enrichment does not mutate cached Season/Episode', async () => {
  const cachedSeason = new Season({ id: 301, seriesId: 30, seasonNumber: 2, name: 'Stagione 2' });
  const cachedEpisode = new Episode({ id: 401, seriesId: 30, seasonNumber: 2, episodeNumber: 5, name: 'Ep 5' });
  const parentSeries = new Series({
    id: 30,
    name: 'Serie Madre',
    posterUrl: 'https://img/poster-it.jpg'
  });

  const repo = new UserRepository(
    /** @type {any} */ ({
      getUserById: async (uid) => new User({ uid, username: 'DirectVisitor' })
    }),
    /** @type {any} */ ({ get: async () => null, put: async () => {}, delete: async () => {} })
  );

  repo.setOnlineOverride(true);
  const visitor = await repo.getVisitorProfile('u_direct');
  assert.equal(visitor?.username, 'DirectVisitor');

  const calls = [];
  const vm = new UserViewModel(repo, {
    seriesRepository: /** @type {any} */ ({
      getSeasonDetails: async (params) => { calls.push(['season', params]); return cachedSeason; },
      getEpisodeDetails: async (params) => { calls.push(['episode', params]); return cachedEpisode; },
      getSeriesDetails: async (params) => { calls.push(['series', params]); return parentSeries; }
    }),
    movieRepository: /** @type {any} */ ({
      getMovieDetails: async (params) => { calls.push(['movie', params]); return new Movie({ id: params.movieId, title: 'M' }); }
    })
  });

  await vm._loadMediaDetails({ mediaType: 'movie', mediaId: 10 }, 'it-IT');
  await vm._loadMediaDetails({ mediaType: 'tv', mediaId: 30 }, 'it-IT');
  const resolvedSeason = await vm._loadMediaDetails({ mediaType: 'season', mediaId: 30, seasonNumber: 2 }, 'it-IT');
  assert.ok(resolvedSeason instanceof Season, 'Enriched season must preserve Season prototype');
  assert.equal(resolvedSeason.mediaType, 'season');
  assert.equal(resolvedSeason.seriesName, 'Serie Madre');
  assert.equal(cachedSeason.seriesName, '', 'Cached Season instance must not be mutated in place');

  const resolvedEpisode = await vm._loadMediaDetails({ mediaType: 'episode', mediaId: 30, seasonNumber: 2, episodeNumber: 5 }, 'it-IT');
  assert.ok(resolvedEpisode instanceof Episode, 'Enriched episode must preserve Episode prototype');
  assert.equal(resolvedEpisode.mediaType, 'episode');
  assert.equal(resolvedEpisode.seriesName, 'Serie Madre');
  assert.equal(cachedEpisode.seriesName, '', 'Cached Episode instance must not be mutated in place');
  assert.deepEqual(calls, [
    ['movie', { movieId: 10, appendCredits: false, language: 'it-IT' }],
    ['series', { seriesId: 30, appendAggregateCredits: false, language: 'it-IT' }],
    ['season', { seriesId: 30, seasonNumber: 2, appendAggregateCredits: false, language: 'it-IT' }],
    ['series', { seriesId: 30, appendAggregateCredits: false, language: 'it-IT' }],
    ['episode', { seriesId: 30, seasonNumber: 2, episodeNumber: 5, appendCredits: false, language: 'it-IT' }],
    ['series', { seriesId: 30, appendAggregateCredits: false, language: 'it-IT' }]
  ], 'Profile media resolution must request lightweight payloads without credits for all entities and parent series');

  repo.setOnlineOverride(false);
  await assert.rejects(
    () => repo.getVisitorProfile('u_direct'),
    /offline/i,
    'getVisitorProfile must fail cleanly when offline'
  );
});

test('UserViewModel.togglePreference: optimistic update, per-target isolation, surgical rollback, rapid double-click and syncFromUser recency guard', async () => {
  const deferred = () => {
    let resolve;
    let reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
  };

  const gates = new Map();
  let storedWatchlist = [];
  const vm = new UserViewModel(/** @type {any} */ ({
    changePreference: async (uid, _listName, target, isAdded) => {
      const action = isAdded ? 'add' : 'remove';
      const gate = gates.get(`${action}:${target.targetKey}`);
      if (gate) await gate.promise;
      if (isAdded) {
        if (!storedWatchlist.some((entry) => entry.targetKey === target.targetKey)) {
          storedWatchlist = [...storedWatchlist, target];
        }
        return new User({ uid, username: 'Tester', watchlist: storedWatchlist, updatedAt: '2026-12-01T15:00:00.000Z' });
      }
      storedWatchlist = storedWatchlist.filter((entry) => entry.targetKey !== target.targetKey);
      return new User({ uid, username: 'Tester', watchlist: storedWatchlist, updatedAt: '2026-12-01T15:05:00.000Z' });
    }
  }), { language: 'it-IT' });

  vm.syncFromUser(new User({ uid: 'u1', username: 'Tester', watchlist: [], updatedAt: '2026-12-01T14:00:00.000Z' }));
  vm.setState({ loadedUid: 'u1' });

  // 1. Concurrent toggles on two different episodes: ep1 fails, ep2 succeeds -> surgical rollback preserves ep2
  const ep1 = { mediaType: 'episode', seriesId: 10, seasonNumber: 1, episodeNumber: 1 };
  const ep2 = { mediaType: 'episode', seriesId: 10, seasonNumber: 1, episodeNumber: 2 };
  const g1 = deferred();
  const g2 = deferred();
  gates.set('add:episode:10:1:1', g1);
  gates.set('add:episode:10:1:2', g2);

  const p1 = vm.togglePreference('watchlist', ep1);
  const p2 = vm.togglePreference('watchlist', ep2);
  assert.equal(vm.state.watchlist.length, 2, 'Both toggles must appear optimistically before remote resolves');

  g2.resolve();
  const r2 = await p2;
  assert.equal(r2.error, null);
  assert.ok(r2.user instanceof User);
  assert.equal(vm.state.loadedUid, null, 'Successful preference mutation must invalidate loadedUid');

  g1.reject(new Error('Firestore write failed'));
  const r1 = await p1;
  assert.equal(r1.user, null);
  assert.equal(r1.error, 'Firestore write failed', 'Failed toggle must return exact fresh error message');
  assert.deepEqual(
    vm.state.watchlist.map((entry) => entry.targetKey),
    ['episode:10:1:2'],
    'Surgical rollback must remove only ep1 and keep ep2 intact'
  );

  // 2. Rapid double-click on the same target: failing superseded first op must not rollback second op
  const gRemove = deferred();
  const gReAdd = deferred();
  gates.set('remove:episode:10:1:2', gRemove);
  gates.set('add:episode:10:1:2', gReAdd);

  const firstClick = vm.togglePreference('watchlist', ep2); // optimistically removes ep2
  const secondClick = vm.togglePreference('watchlist', ep2); // optimistically re-adds ep2
  assert.deepEqual(vm.state.watchlist.map((entry) => entry.targetKey), ['episode:10:1:2']);

  gRemove.reject(new Error('Superseded error'));
  const supersededResult = await firstClick;
  assert.deepEqual(supersededResult, { user: null, error: null });
  assert.deepEqual(vm.state.watchlist.map((entry) => entry.targetKey), ['episode:10:1:2']);

  gReAdd.resolve();
  const finalResult = await secondClick;
  assert.equal(finalResult.error, null);
  assert.ok(finalResult.user instanceof User);

  // 3. syncFromUser must ignore an older stale userProfile snapshot for the same uid
  vm.syncFromUser(new User({ uid: 'u1', username: 'Tester', watchlist: [], updatedAt: '2026-12-01T14:00:00.000Z' }));
  assert.equal(vm.state.watchlist.length, 1, 'Stale older AuthContext snapshot must not clobber fresher sharedUserVM state');
});
