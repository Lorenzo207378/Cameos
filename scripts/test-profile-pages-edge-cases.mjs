import assert from 'node:assert/strict';
import test from 'node:test';
import { UserViewModel } from '../src/viewmodel/user/UserViewModel.js';
import { ProfileMediaViewModel } from '../src/viewmodel/profile/ProfileMediaViewModel.js';
import { filterByMediaType } from '../src/utils/media/mediaLabels.js';
import { UserRepository } from '../src/repository/user/UserRepository.js';
import { Movie } from '../src/models/Movie.js';
import { Series } from '../src/models/Series.js';
import { Season } from '../src/models/Season.js';
import { Episode } from '../src/models/Episode.js';
import { PREFERENCE_FIELDS, User } from '../src/models/User.js';
import { Review } from '../src/models/Review.js';
import { SeriesRepository } from '../src/repository/series/SeriesRepository.js';
import { IndexedDBService, STORES } from '../src/storage/IndexedDBService.js';
import { setOnlineOverride } from '../src/utils/network/networkStatus.js';
import { APP_ROUTES } from '../src/utils/appRoutes.js';
import { buildMediaReference, createMediaReference } from '../src/utils/media/mediaReference.js';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test('Domain models expose standard mediaType, Review stores mediaTitle, and filterByMediaType filters models and raw refs', () => {
  const movie = new Movie({ id: 10, title: 'Film' });
  const series = new Series({ id: 20, name: 'Serie' });
  const season = new Season({ id: 30, seriesId: 20, seasonNumber: 1 });
  const episode = new Episode({ id: 40, seriesId: 20, seasonNumber: 1, episodeNumber: 2 });

  assert.equal(movie.mediaType, 'movie');
  assert.equal(series.mediaType, 'tv');
  assert.equal(season.mediaType, 'season');
  assert.equal(episode.mediaType, 'episode');

  const review = new Review({ mediaType: 'episode', mediaId: 1396, seasonNumber: 5, episodeNumber: 14, uid: 'u1', rating: 5, mediaTitle: '  Breaking Bad  ' });
  assert.equal(review.mediaTitle, 'Breaking Bad');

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
  assert.deepEqual(filterByMediaType(/** @type {any} */ (null), 'movie'), []);

  const reviews = [
    review,
    new Review({ mediaType: 'movie', mediaId: 10, uid: 'u1', rating: 4, mediaTitle: 'Film' })
  ];
  assert.equal(filterByMediaType(reviews, 'episode').length, 1);
  assert.equal(filterByMediaType(reviews, 'tv').length, 0);
});

test('PREFERENCE_FIELDS and APP_ROUTES.profileCollectionOf enforce standard slugs and optional ?type=', () => {
  assert.deepEqual([...PREFERENCE_FIELDS], ['watchlist', 'favorites', 'watched']);
  assert.equal(PREFERENCE_FIELDS.includes(/** @type {any} */ ('voted')), false);
  assert.equal(PREFERENCE_FIELDS.includes(/** @type {any} */ ('favourites')), false);
  assert.equal(PREFERENCE_FIELDS.includes(/** @type {any} */ ('constructor')), false);

  assert.equal(APP_ROUTES.profileCollectionOf('watchlist'), '/Cameos/profile/collection/watchlist');
  assert.equal(APP_ROUTES.profileCollectionOf('favorites'), '/Cameos/profile/collection/favorites');
  assert.equal(APP_ROUTES.profileCollectionOf('watchlist', undefined, 'all'), '/Cameos/profile/collection/watchlist');
  assert.equal(APP_ROUTES.profileCollectionOf('watchlist', undefined, 'episode'), '/Cameos/profile/collection/watchlist?type=episode');
  assert.equal(APP_ROUTES.profileCollectionOf('watched', 'u_friend', 'season'), '/Cameos/profile/u_friend/collection/watched?type=season');
});

test('UserViewModel.loadUser reuses loaded state, forces refresh on retry, and guards stale requests', async () => {
  let getUserCalls = 0;
  const userA = new User({ uid: 'u_a', username: 'Alice', watchlist: [{ mediaType: 'movie', mediaId: 10 }] });
  const userB = new User({ uid: 'u_b', username: 'Bob', watchlist: [] });

  const vm = new UserViewModel(/** @type {any} */ ({
    getUser: async (uid) => {
      getUserCalls += 1;
      return uid === 'u_a' ? userA : userB;
    }
  }), { language: 'it-IT' });

  await vm.loadUser('u_a');
  assert.equal(vm.state.loadedUid, 'u_a');
  assert.equal(vm.state.currentUser?.username, 'Alice');
  assert.equal(getUserCalls, 1);

  // Second call for same UID without force must reuse in-memory state (0 extra calls)
  await vm.loadUser('u_a');
  assert.equal(getUserCalls, 1);

  // Explicit force: true must refetch
  await vm.loadUser('u_a', { force: true });
  assert.equal(getUserCalls, 2);

  // Rapid profile switch: slow u_slow must not overwrite newer u_fast
  const slowLoad = deferred();
  const fastLoad = deferred();
  const raceVm = new UserViewModel(/** @type {any} */ ({
    getVisitorProfile: (uid) => (uid === 'u_slow' ? slowLoad.promise : fastLoad.promise)
  }), { language: 'it-IT' });

  const slowRun = raceVm.loadUser('u_slow', { isVisitor: true });
  const fastRun = raceVm.loadUser('u_fast', { isVisitor: true });

  fastLoad.resolve(new User({ uid: 'u_fast', username: 'Fast' }));
  await fastRun;
  assert.equal(raceVm.state.loadedUid, 'u_fast');
  assert.equal(raceVm.state.currentUser?.username, 'Fast');

  slowLoad.resolve(new User({ uid: 'u_slow', username: 'Slow' }));
  await slowRun;
  assert.equal(raceVm.state.loadedUid, 'u_fast', 'Stale loadUser must not overwrite newer loadedUid');
  assert.equal(raceVm.state.currentUser?.uid, 'u_fast', 'Stale loadUser must not overwrite newer currentUser');
});

test('UserViewModel.syncFromUser keeps loadedUid on same-UID updates and resets on UID change or logout', async () => {
  const vm = new UserViewModel(/** @type {any} */ ({
    getUser: async () => new User({ uid: 'u1', language: 'en-US', friends: ['alice'], reviews: [] })
  }), { language: 'it-IT' });

  await vm.loadUser('u1');
  assert.equal(vm.state.loadedUid, 'u1');
  assert.equal(vm.state.language, 'it-IT', 'loadUser must preserve active UI language');

  // Review / friend updates keep loadedUid intact (no infinite reload loop)
  vm.syncFromUser(new User({
    uid: 'u1',
    friends: ['bob'],
    reviews: [{ id: 'r1', targetKey: 'movie:10', mediaType: 'movie', mediaId: 10, rating: 5, text: 'New', updatedAt: '2026-01-02' }]
  }));
  assert.equal(vm.state.loadedUid, 'u1');
  assert.deepEqual(vm.state.currentUser?.friends, ['bob']);
  assert.equal(vm.state.currentUser?.reviews.length, 1);

  // Partial Firebase Auth user must not clobber loaded domain User
  vm.syncFromUser(/** @type {any} */ ({ uid: 'u1', email: 'partial@cameos.app' }));
  assert.deepEqual(vm.state.currentUser?.friends, ['bob']);

  // Switching UID resets loadedUid
  vm.syncFromUser(new User({ uid: 'u2', watchlist: [] }));
  assert.equal(vm.state.loadedUid, null);
  assert.equal(vm.state.currentUser?.uid, 'u2');
});

test('UserViewModel.loadUser handles offline error + retry recovery and missing visitor cleanly', async () => {
  let shouldFail = true;
  const vm = new UserViewModel(/** @type {any} */ ({
    getVisitorProfile: async (uid) => {
      if (uid === 'ghost') return null;
      if (shouldFail) throw new Error('Network error');
      return new User({ uid, username: 'Recovered' });
    }
  }), { language: 'it-IT' });

  await vm.loadUser('u_err', { isVisitor: true });
  assert.equal(vm.state.error, 'Network error');
  assert.equal(vm.state.loadedUid, null, 'Failed load must not mark target as loaded');

  shouldFail = false;
  await vm.loadUser('u_err', { isVisitor: true, force: true });
  assert.equal(vm.state.error, null);
  assert.equal(vm.state.loadedUid, 'u_err');
  assert.equal(vm.state.currentUser?.username, 'Recovered');

  const missingVm = new UserViewModel(/** @type {any} */ ({
    getVisitorProfile: async () => null
  }), { language: 'it-IT' });
  await missingVm.loadUser('ghost', { isVisitor: true });
  assert.equal(missingVm.state.error, null);
  assert.equal(missingVm.state.currentUser, null);
  assert.equal(missingVm.state.loadedUid, 'ghost', 'Missing visitor must finish loading cleanly');
});

test('UserRepository.getVisitorProfile reads visitor profiles only online', async () => {
  const repo = new UserRepository(
    /** @type {any} */ ({ getUserById: async (uid) => new User({ uid, username: 'DirectVisitor' }) }),
    /** @type {any} */ ({ get: async () => null, put: async () => {}, delete: async () => {} })
  );

  repo.setOnlineOverride(true);
  const visitor = await repo.getVisitorProfile('u_direct');
  assert.equal(visitor?.username, 'DirectVisitor');
  repo.setOnlineOverride(false);
  await assert.rejects(() => repo.getVisitorProfile('u_direct'), /offline/i);
});

test('ProfileMediaViewModel resolves a mixed page in order without changing cached models', async () => {
  const cachedSeason = new Season({ id: 301, seriesId: 30, seasonNumber: 2, name: 'Stagione 2' });
  const cachedEpisode = new Episode({ id: 401, seriesId: 30, seasonNumber: 2, episodeNumber: 5, name: 'Ep 5', stillUrl: 'https://img/ep5.jpg' });
  const parentSeries = new Series({ id: 30, name: 'Serie Madre', posterUrl: 'https://img/poster-it.jpg' });
  const calls = [];
  const vm = new ProfileMediaViewModel({
    movies: {
      getMovieDetails: async (params) => { calls.push(['movie', params]); return new Movie({ id: params.movieId, title: 'M' }); }
    },
    series: {
      getSeasonDetails: async (params) => { calls.push(['season', params]); return cachedSeason; },
      getEpisodeDetails: async (params) => { calls.push(['episode', params]); return cachedEpisode; },
      getSeriesDetails: async (params) => { calls.push(['series', params]); return parentSeries; }
    }
  });
  const targets = [
    buildMediaReference('movie', 10),
    buildMediaReference('tv', 30),
    buildMediaReference('season', 30, 2),
    buildMediaReference('episode', 30, 2, 5)
  ];
  const items = await vm.loadMediaFromRefs('profile:u1:watchlist:all', targets, { language: 'it-IT' });
  assert.deepEqual(items.map(item => item.mediaType), ['movie', 'tv', 'season', 'episode']);
  const [, , resolvedSeason, resolvedEpisode] = items;
  assert.equal(resolvedSeason.posterUrl, parentSeries.posterUrl);
  assert.equal(resolvedSeason.seriesName, 'Serie Madre');
  assert.equal(cachedSeason.posterUrl, null);
  assert.equal(cachedSeason.seriesName, '', 'Cached Season instance must not be mutated in place');

  assert.equal(resolvedEpisode.stillUrl, cachedEpisode.stillUrl);
  assert.equal(resolvedEpisode.posterUrl, undefined, 'The series poster must not override the episode still');
  assert.equal(resolvedEpisode.seriesName, 'Serie Madre');
  assert.equal(cachedEpisode.seriesName, '', 'Cached Episode instance must not be mutated in place');
  assert.deepEqual(calls, [
    ['movie', { movieId: 10, appendCredits: false, language: 'it-IT' }],
    ['series', { seriesId: 30, appendAggregateCredits: false, language: 'it-IT' }],
    ['season', { seriesId: 30, seasonNumber: 2, appendAggregateCredits: false, language: 'it-IT' }],
    ['series', { seriesId: 30, appendAggregateCredits: false, language: 'it-IT' }],
    ['episode', { seriesId: 30, seasonNumber: 2, episodeNumber: 5, appendCredits: false, language: 'it-IT' }],
    ['series', { seriesId: 30, appendAggregateCredits: false, language: 'it-IT' }]
  ], 'Summary loaders must request lightweight payloads without credits for all entities and parent series');
});

test('ProfileMediaViewModel retries failed items on the next online load', async () => {
  const key = 'profile:u1:watchlist:movie';
  const targets = [buildMediaReference('movie', 10)];
  let failMovie10 = true;
  const healVm = new ProfileMediaViewModel({
    movies: {
      getMovieDetails: async ({ movieId }) => {
        if (failMovie10) throw new Error('Offline unavailable');
        return new Movie({ id: movieId, title: 'Recovered Film' });
      }
    }
  });
  try {
    setOnlineOverride(false);
    await healVm.loadMediaFromRefs(key, targets);
    assert.ok(healVm.state.categoryMedia[key][0].resolutionError);

    failMovie10 = false;
    setOnlineOverride(true);
    await healVm.loadMediaFromRefs(key, targets);
    assert.equal(healVm.state.categoryMedia[key][0].title, 'Recovered Film');
  } finally {
    setOnlineOverride(null);
  }
});

test('ProfileMediaViewModel ignores stale responses and preserves the newest list signature', async () => {
  const key = 'profile:u1:watchlist:movie';
  const slowRef = deferred();
  let calls = 0;
  const vm = new ProfileMediaViewModel({
    movies: {
      getMovieDetails: async ({ movieId }) => {
        calls++;
        if (movieId === 10) return slowRef.promise;
        return new Movie({ id: movieId, title: 'Film 20' });
      }
    }
  });
  const latest = [buildMediaReference('movie', 20)];
  const staleRun = vm.loadMediaFromRefs(key, [buildMediaReference('movie', 10)]);
  await vm.loadMediaFromRefs(key, latest);
  slowRef.resolve(new Movie({ id: 10, title: 'Film 10' }));
  await staleRun;
  assert.equal(vm.state.categoryMedia[key][0].id, 20);
  await vm.loadMediaFromRefs(key, latest);
  assert.equal(calls, 2, 'The stale response must not trigger a duplicate fetch');
});

test('SeriesRepository fills full episode details from the cached parent series without extra TMDB calls', async () => {
  const epStorage = new IndexedDBService();
  await epStorage.put(STORES.SERIES, {
    cacheKey: 'series:1396:it-IT',
    id: 1396,
    language: 'it-IT',
    isComplete: false,
    data: { id: 1396, name: 'Breaking Bad IT', originalName: 'Breaking Bad' }
  });
  let seriesBackendCalls = 0;
  const epRepo = new SeriesRepository(/** @type {any} */ ({
    getEpisodeDetails: async () => new Episode({ id: 62162, seriesId: 1396, seasonNumber: 5, episodeNumber: 14, name: 'Declino' }),
    getSeriesDetails: async () => { seriesBackendCalls += 1; return null; }
  }), epStorage);
  epRepo.setOnlineOverride(true);
  const fullEpisode = await epRepo.getEpisodeDetails({ seriesId: 1396, seasonNumber: 5, episodeNumber: 14, language: 'it-IT' });
  assert.equal(fullEpisode.seriesName, 'Breaking Bad');
  assert.equal(seriesBackendCalls, 0, 'Local parent series lookup must never issue TMDB calls');
  const lightEpisode = await epRepo.getEpisodeDetails({ seriesId: 1396, seasonNumber: 5, episodeNumber: 14, appendCredits: false, language: 'it-IT', force: true });
  assert.equal(lightEpisode.seriesName, '', 'Lightweight episode detail must skip local parent series lookup');
});

test('ProfileMediaViewModel paginates distinct targets, respects TTL and keeps an ongoing append', async () => {
  const key = 'profile:u1:watchlist:all';
  const lastMovie = deferred();
  const calls = [];
  const vm = new ProfileMediaViewModel({
    movies: {
      getMovieDetails: async (params) => {
        calls.push(params);
        if (params.movieId === 25) return lastMovie.promise;
        return new Movie({ id: params.movieId, title: 'Film ' + params.movieId });
      }
    }
  });
  const refs = Array.from({ length: 25 }, (_, i) => buildMediaReference('movie', i + 1));
  const targets = refs;
  assert.equal(targets.length, 25);
  await vm.loadMediaFromRefs(key, targets);
  assert.equal(vm.state.categoryMedia[key].length, 20);
  assert.equal(vm.state.categoryPagination[key].hasMore, true);
  assert.equal(calls.length, 20);
  const append = vm.loadMediaFromRefs(key, targets, { append: true });
  await vm.loadMediaFromRefs(key, targets);
  assert.equal(vm.state.categoryPagination[key].loadingMore, true);
  lastMovie.resolve(new Movie({ id: 25, title: 'Film 25' }));
  await append;
  assert.deepEqual(vm.state.categoryMedia[key].map(item => item.id), refs.map(ref => ref.mediaId));
  assert.equal(vm.state.categoryPagination[key].hasMore, false);
  assert.equal(calls.length, 25);

  await vm.loadMediaFromRefs(key, [...refs, buildMediaReference('movie', 26)]);
  assert.equal(vm.state.categoryMedia[key].length, 20);
  assert.equal(calls.length, 45);
  assert.ok(calls.every(({ force }) => !force), 'A changed list must still respect the Repository TTL');
});

test('ProfileMediaViewModel handles 0/20/21 items, pre-pagination filtering, cross-type IDs, parallel parent fetch, UID isolation and season 0', async () => {
  // 1. 0 items trigger zero repository calls
  let anyCalls = 0;
  const emptyVm = new ProfileMediaViewModel({
    movies: { getMovieDetails: async () => { anyCalls++; return null; } },
    series: { getSeriesDetails: async () => { anyCalls++; return null; } }
  });
  await emptyVm.loadMediaFromRefs('profile:u1:watchlist:all', []);
  assert.equal(anyCalls, 0);
  assert.deepEqual(emptyVm.state.categoryMedia['profile:u1:watchlist:all'], []);
  assert.equal(emptyVm.state.categoryPagination['profile:u1:watchlist:all'].hasMore, false);

  // 2. Same numeric ID across movie/tv stays distinct
  const crossTypeTargets = [buildMediaReference('movie', 42), buildMediaReference('tv', 42)];
  assert.deepEqual(crossTypeTargets.map((t) => t.targetKey), ['movie:42', 'tv:42']);

  // 3. 20 distinct movies -> 1 page of 20, 1 call per movie, hasMore: false
  const calls20 = [];
  const vm20 = new ProfileMediaViewModel({
    movies: {
      getMovieDetails: async ({ movieId }) => {
        calls20.push(movieId);
        return new Movie({ id: movieId, title: `Movie ${movieId}` });
      }
    }
  });
  const targets20 = Array.from({ length: 20 }, (_, i) => buildMediaReference('movie', i + 1));
  assert.equal(targets20.length, 20);
  await vm20.loadMediaFromRefs('profile:u1:watchlist:movie', targets20);
  assert.equal(vm20.state.categoryMedia['profile:u1:watchlist:movie'].length, 20);
  assert.equal(calls20.length, 20);
  assert.equal(vm20.state.categoryPagination['profile:u1:watchlist:movie'].hasMore, false);

  // 4. 21 distinct movies -> 20 + 1, unchanged signature triggers zero refetch
  let calls21 = 0;
  const vm21 = new ProfileMediaViewModel({
    movies: {
      getMovieDetails: async ({ movieId }) => {
        calls21++;
        return new Movie({ id: movieId, title: `Movie ${movieId}` });
      }
    }
  });
  const targets21 = Array.from({ length: 21 }, (_, i) => buildMediaReference('movie', i + 1));
  assert.equal(targets21.length, 21);
  await vm21.loadMediaFromRefs('profile:u1:watchlist:movie', targets21);
  assert.equal(vm21.state.categoryMedia['profile:u1:watchlist:movie'].length, 20);
  assert.equal(vm21.state.categoryPagination['profile:u1:watchlist:movie'].hasMore, true);
  await vm21.loadMediaFromRefs('profile:u1:watchlist:movie', targets21, { append: true });
  assert.equal(vm21.state.categoryMedia['profile:u1:watchlist:movie'].length, 21);
  assert.equal(vm21.state.categoryPagination['profile:u1:watchlist:movie'].hasMore, false);
  assert.equal(calls21, 21);
  await vm21.loadMediaFromRefs('profile:u1:watchlist:movie', [...targets21]);
  assert.equal(calls21, 21, 'Same reference signature must trigger zero refetch');

  // 5. First movie at position 21 -> filtering before pagination resolves only that movie (0 series calls)
  let seriesCallsForMovieFilter = 0;
  const movieCallsPos21 = [];
  const vmPos21 = new ProfileMediaViewModel({
    movies: {
      getMovieDetails: async ({ movieId }) => {
        movieCallsPos21.push(movieId);
        return new Movie({ id: movieId, title: `Movie ${movieId}` });
      }
    },
    series: {
      getSeriesDetails: async () => { seriesCallsForMovieFilter++; return null; }
    }
  });
  const refsPos21 = [
    ...Array.from({ length: 20 }, (_, i) => buildMediaReference('tv', i + 1)),
    buildMediaReference('movie', 999)
  ];
  const movieOnlyTargets = filterByMediaType(refsPos21, 'movie');
  await vmPos21.loadMediaFromRefs('profile:u1:watchlist:movie', movieOnlyTargets);
  assert.deepEqual(movieCallsPos21, [999]);
  assert.equal(seriesCallsForMovieFilter, 0);
  assert.equal(vmPos21.state.categoryMedia['profile:u1:watchlist:movie'][0].id, 999);

  // 6. Parallel parent series fetch starts before season/episode resolves + season 0 & special episode routes + UID isolation
  const seasonGate = deferred();
  let parentStartedWhileSeasonPending = false;
  let seasonResolved = false;
  const parallelVm = new ProfileMediaViewModel({
    series: {
      getSeasonDetails: async ({ seriesId, seasonNumber }) => {
        await seasonGate.promise;
        seasonResolved = true;
        return new Season({ seriesId, seasonNumber, name: 'Specials' });
      },
      getEpisodeDetails: async ({ seriesId, seasonNumber, episodeNumber }) => new Episode({
        id: 901,
        seriesId,
        seasonNumber,
        episodeNumber,
        name: 'Special Ep 1'
      }),
      getSeriesDetails: async ({ seriesId }) => {
        if (!seasonResolved) parentStartedWhileSeasonPending = true;
        return new Series({ id: seriesId, name: 'Parent Show', posterUrl: 'https://img/parent.jpg' });
      }
    }
  });
  const specialTargets = [buildMediaReference('season', 1418, 0), buildMediaReference('episode', 1418, 0, 1)];
  const specialPromise = parallelVm.loadMediaFromRefs('profile:u1:watchlist:all', specialTargets);
  await Promise.resolve();
  assert.equal(parentStartedWhileSeasonPending, true, 'Parent series lookup must start in parallel without waiting for season details');
  seasonGate.resolve();
  const [season0, specialEp1] = await specialPromise;
  assert.equal(season0.seasonNumber, 0);
  assert.equal(season0.seriesName, 'Parent Show');
  assert.equal(specialEp1.seasonNumber, 0);
  assert.equal(specialEp1.episodeNumber, 1);
  assert.equal(APP_ROUTES.seriesOf(season0.seriesId, season0.seasonNumber), '/Cameos/series/1418');
  assert.equal(APP_ROUTES.episode(specialEp1.seriesId, specialEp1.seasonNumber, specialEp1.episodeNumber), '/Cameos/series/1418/season/0/episode/1');

  await parallelVm.loadMediaFromRefs('profile:u2:watchlist:all', [buildMediaReference('episode', 1418, 0, 1)]);
  assert.equal(parallelVm.state.categoryMedia['profile:u1:watchlist:all'].length, 2);
  assert.equal(parallelVm.state.categoryMedia['profile:u2:watchlist:all'].length, 1);
});

test('UserViewModel.togglePreference: server-confirmed updates, per-target error isolation, superseded suppression and recency guard', async () => {
  const gates = new Map();
  let storedWatchlist = [];
  let writeSeq = 0;
  const nextUpdatedAt = () => new Date(Date.parse('2026-12-01T15:00:00.000Z') + (++writeSeq * 1000)).toISOString();
  const vm = new UserViewModel(/** @type {any} */ ({
    changePreference: async (uid, _listName, target, isAdded) => {
      const action = isAdded ? 'add' : 'remove';
      const gate = gates.get(`${action}:${target.targetKey}`);
      if (gate) await gate.promise;
      if (isAdded) {
        if (!storedWatchlist.some((entry) => entry.targetKey === target.targetKey)) {
          storedWatchlist = [...storedWatchlist, target];
        }
        return new User({ uid, username: 'Tester', watchlist: storedWatchlist, updatedAt: nextUpdatedAt() });
      }
      storedWatchlist = storedWatchlist.filter((entry) => entry.targetKey !== target.targetKey);
      return new User({ uid, username: 'Tester', watchlist: storedWatchlist, updatedAt: nextUpdatedAt() });
    }
  }), { language: 'it-IT' });

  vm.syncFromUser(new User({ uid: 'u1', username: 'Tester', watchlist: [], updatedAt: '2026-12-01T14:00:00.000Z' }));
  vm.setState({ loadedUid: 'u1' });

  // 1. Concurrent toggles on two different episodes: state stays unchanged until remote confirms
  const ep1 = createMediaReference({ mediaType: 'episode', seriesId: 10, seasonNumber: 1, episodeNumber: 1 });
  const ep2 = createMediaReference({ mediaType: 'episode', seriesId: 10, seasonNumber: 1, episodeNumber: 2 });
  const g1 = deferred();
  const g2 = deferred();
  gates.set('add:episode:10:1:1', g1);
  gates.set('add:episode:10:1:2', g2);

  const p1 = vm.togglePreference('watchlist', ep1);
  const p2 = vm.togglePreference('watchlist', ep2);
  assert.equal(vm.state.currentUser?.watchlist.length, 0, 'State must wait for remote confirmation (no optimistic mutation)');

  g2.resolve();
  const r2 = await p2;
  assert.equal(r2.error, null);
  assert.ok(r2.user instanceof User);
  assert.equal(vm.state.loadedUid, 'u1', 'Preference mutation must keep loadedUid intact');

  g1.reject(new Error('Firestore write failed'));
  const r1 = await p1;
  assert.equal(r1.user, null);
  assert.equal(r1.error, 'Firestore write failed', 'Failed toggle must return exact fresh error message');
  assert.deepEqual(
    vm.state.currentUser?.watchlist.map((entry) => entry.targetKey),
    ['episode:10:1:2'],
    'Failed ep1 must leave confirmed ep2 intact'
  );

  // 2. Concurrent requests on the same target: failing superseded first op must suppress its stale error
  const gFirst = deferred();
  const gSecond = deferred();
  let removeCalls = 0;
  gates.set('remove:episode:10:1:2', { get promise() { return (++removeCalls === 1 ? gFirst : gSecond).promise; } });

  const firstClick = vm.togglePreference('watchlist', ep2);
  const secondClick = vm.togglePreference('watchlist', ep2);
  assert.deepEqual(vm.state.currentUser?.watchlist.map((entry) => entry.targetKey), ['episode:10:1:2']);

  gFirst.reject(new Error('Superseded error'));
  assert.deepEqual(await firstClick, { user: null, error: null });

  gSecond.resolve();
  const finalResult = await secondClick;
  assert.equal(finalResult.error, null);
  assert.ok(finalResult.user instanceof User);
  assert.deepEqual(vm.state.currentUser?.watchlist, []);

  // 3. Superseded positive toggle must return { user: null, error: null }
  const gPos1 = deferred();
  const gPos2 = deferred();
  let addCalls = 0;
  gates.set('add:episode:10:1:2', { get promise() { return (++addCalls === 1 ? gPos1 : gPos2).promise; } });

  const firstAdd = vm.togglePreference('watchlist', ep2);
  const secondAdd = vm.togglePreference('watchlist', ep2);
  gPos2.resolve();
  assert.ok((await secondAdd).user instanceof User);
  gPos1.resolve();
  assert.deepEqual(await firstAdd, { user: null, error: null });

  // 4. Logout / UID switch during in-flight loadUser and togglePreference must discard stale results
  const inflightUser = deferred();
  const inflightToggle = deferred();
  const switchVm = new UserViewModel(/** @type {any} */ ({
    getUser: () => inflightUser.promise,
    changePreference: () => inflightToggle.promise
  }), { language: 'it-IT' });
  switchVm.syncFromUser(new User({ uid: 'u1', username: 'Alice', watchlist: [] }));
  const userRun = switchVm.loadUser('u1');
  const toggleRun = switchVm.togglePreference('watchlist', ep1);
  switchVm.syncFromUser(null);
  assert.equal(switchVm.state.currentUser, null);
  assert.equal(switchVm.state.loading, false);
  inflightUser.resolve(new User({ uid: 'u1', username: 'Alice', watchlist: [] }));
  inflightToggle.resolve(new User({ uid: 'u1', username: 'Alice', watchlist: [ep1], updatedAt: '2026-12-01T16:00:00.000Z' }));
  await userRun;
  assert.equal(switchVm.state.currentUser, null, 'Logout must discard in-flight loadUser/togglePreference');
  assert.deepEqual(await toggleRun, { user: null, error: null });

  // 5. syncFromUser and loadUser must ignore an older stale snapshot for the same uid
  vm.syncFromUser(new User({ uid: 'u1', username: 'Tester', watchlist: [{ mediaType: 'movie', mediaId: 99 }], updatedAt: '2026-12-01T14:00:00.000Z' }));
  assert.deepEqual(
    vm.state.currentUser?.watchlist.map((entry) => entry.targetKey),
    ['episode:10:1:2'],
    'Stale older AuthContext snapshot must not clobber fresher sharedUserVM state'
  );
  const olderLoadVm = new UserViewModel(/** @type {any} */ ({
    getUser: async () => new User({ uid: 'u1', username: 'Tester', watchlist: [], updatedAt: '2026-12-01T14:00:00.000Z' })
  }), { language: 'it-IT' });
  olderLoadVm.syncFromUser(new User({ uid: 'u1', username: 'Tester', watchlist: [ep2], updatedAt: '2026-12-01T15:00:00.000Z' }));
  await olderLoadVm.loadUser('u1', { force: true });
  assert.deepEqual(
    olderLoadVm.state.currentUser?.watchlist,
    [ep2],
    'Older loadUser response must not overwrite a fresher confirmed preference'
  );
});
