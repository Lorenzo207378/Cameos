import process from 'node:process';
import assert from 'node:assert/strict';
try {
  process.loadEnvFile('.env');
} catch {
  // Ignora se .env non presente
}

import { IndexedDBService, STORES } from '../src/storage/IndexedDBService.js';
import { BaseRepository } from '../src/repository/BaseRepository.js';
import { SeriesRepository } from '../src/repository/series/SeriesRepository.js';
import { MovieRepository } from '../src/repository/movies/MovieRepository.js';
import { PersonRepository } from '../src/repository/person/PersonRepository.js';
import { UserRepository } from '../src/repository/user/UserRepository.js';
import { SocialRepository } from '../src/repository/social/SocialRepository.js';
import { NotificationRepository } from '../src/repository/notifications/NotificationRepository.js';
import { ReviewRepository } from '../src/repository/reviews/ReviewRepository.js';
import { UserBackend } from '../src/backend/user/UserBackend.js';
import { SocialBackend } from '../src/backend/social/SocialBackend.js';
import { NotificationBackend } from '../src/backend/notifications/NotificationBackend.js';
import { ReviewBackend } from '../src/backend/reviews/ReviewBackend.js';
import { buildPersonFilmography } from '../src/viewmodel/person/personFilmography.js';
import { CameoViewModel } from '../src/viewmodel/cameos/CameoViewModel.js';
import { User } from '../src/models/User.js';
import { Series } from '../src/models/Series.js';
import { Season } from '../src/models/Season.js';
import { Episode } from '../src/models/Episode.js';
import { Movie } from '../src/models/Movie.js';
import { Person } from '../src/models/Person.js';
import { Cameo } from '../src/models/Cameo.js';
import { FriendRequest } from '../src/models/FriendRequest.js';
import { Notification } from '../src/models/Notification.js';
import { Review } from '../src/models/Review.js';
import { MediaStats } from '../src/models/MediaStats.js';
import { normalizeMediaReference } from '../src/models/utils/modelUtils.js';

/**
 * Lightweight W3C-compliant IDBFactory mock to test the native IndexedDB code path
 * (open, onupgradeneeded, createObjectStore, createIndex, transaction, put, get, index.getAll, clear)
 * inside Node.js.
 */
function createMockIDBFactory() {
  const databases = new Map();

  return {
    open(dbName, version) {
      const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null };

      queueMicrotask(() => {
        try {
          let dbEntry = databases.get(dbName);
          const isUpgrade = !dbEntry || dbEntry.version < version;

          if (!dbEntry) {
            const stores = new Map();
            const db = {
              name: dbName,
              version,
              onversionchange: null,
              objectStoreNames: {
                contains: (name) => stores.has(name)
              },
              createObjectStore(name, { keyPath } = { keyPath: 'cacheKey' }) {
                const records = new Map();
                const indexes = new Map();
                const storeMeta = {
                  name,
                  keyPath,
                  records,
                  indexes,
                  createIndex(indexName, keyPathSpec, options = {}) {
                    indexes.set(indexName, { indexName, keyPathSpec, options });
                  }
                };
                stores.set(name, storeMeta);
                return storeMeta;
              },
              transaction(storeName, mode = 'readonly') {
                const storeMeta = stores.get(storeName);
                if (!storeMeta) throw new Error(`Store ${storeName} not found`);

                const tx = {
                  mode,
                  error: null,
                  oncomplete: null,
                  onerror: null,
                  objectStore() {
                    return {
                      put(value) {
                        const r = { result: null, error: null, onsuccess: null, onerror: null };
                        const cloned = JSON.parse(JSON.stringify(value));
                        storeMeta.records.set(cloned[storeMeta.keyPath], cloned);
                        queueMicrotask(() => {
                          r.result = cloned[storeMeta.keyPath];
                          if (r.onsuccess) r.onsuccess({ target: r });
                        });
                        return r;
                      },
                      get(key) {
                        const r = { result: null, error: null, onsuccess: null, onerror: null };
                        const val = storeMeta.records.get(key);
                        queueMicrotask(() => {
                          r.result = val ? JSON.parse(JSON.stringify(val)) : undefined;
                          if (r.onsuccess) r.onsuccess({ target: r });
                        });
                        return r;
                      },
                      getAll() {
                        const r = { result: null, error: null, onsuccess: null, onerror: null };
                        const all = Array.from(storeMeta.records.values()).map((v) => JSON.parse(JSON.stringify(v)));
                        queueMicrotask(() => {
                          r.result = all;
                          if (r.onsuccess) r.onsuccess({ target: r });
                        });
                        return r;
                      },
                      delete(key) {
                        const r = { result: null, error: null, onsuccess: null, onerror: null };
                        storeMeta.records.delete(key);
                        queueMicrotask(() => {
                          if (r.onsuccess) r.onsuccess({ target: r });
                        });
                        return r;
                      },
                      clear() {
                        const r = { result: null, error: null, onsuccess: null, onerror: null };
                        storeMeta.records.clear();
                        queueMicrotask(() => {
                          if (r.onsuccess) r.onsuccess({ target: r });
                        });
                        return r;
                      },
                      index(indexName) {
                        const idxMeta = storeMeta.indexes.get(indexName);
                        if (!idxMeta) throw new Error(`Index ${indexName} not found`);
                        return {
                          getAll(queryVal) {
                            const r = { result: null, error: null, onsuccess: null, onerror: null };
                            const matches = Array.from(storeMeta.records.values())
                              .filter((item) => {
                                if (Array.isArray(idxMeta.keyPathSpec)) {
                                  return idxMeta.keyPathSpec.every((k, i) => item[k] === queryVal[i]);
                                }
                                return item[idxMeta.keyPathSpec] === queryVal;
                              })
                              .map((v) => JSON.parse(JSON.stringify(v)));
                            queueMicrotask(() => {
                              r.result = matches;
                              if (r.onsuccess) r.onsuccess({ target: r });
                            });
                            return r;
                          }
                        };
                      }
                    };
                  }
                };

                queueMicrotask(() => {
                  if (tx.oncomplete) tx.oncomplete({ target: tx });
                });

                return tx;
              },
              close() {}
            };
            dbEntry = { version, db };
            databases.set(dbName, dbEntry);
          }

          req.result = dbEntry.db;
          if (isUpgrade && req.onupgradeneeded) {
            req.onupgradeneeded({ target: req });
          }
          if (req.onsuccess) {
            req.onsuccess({ target: req });
          }
        } catch (err) {
          req.error = err;
          if (req.onerror) req.onerror({ target: req });
        }
      });

      return req;
    }
  };
}

function divider(title) {
  console.log('\n' + '='.repeat(70));
  console.log(`[REPO TEST] ${title}`);
  console.log('='.repeat(70));
}

async function main() {
  console.log('--- AVVIO TEST PACKAGE REPOSITORY (INDEXEDDB + NETWORK-FIRST + OFFLINE FALLBACK) ---');

  const idbFactory = createMockIDBFactory();
  const storage = new IndexedDBService({ dbName: 'cameos_test_db', idbFactory });
  assert.equal(storage.isNativeIndexedDB, true, 'Native IDBFactory path must be active');

  const seriesRepo = new SeriesRepository(undefined, storage);
  const movieRepo = new MovieRepository(undefined, storage);
  const cameoVm = new CameoViewModel({ language: 'it-IT' });
  const personRepo = new PersonRepository(undefined, storage);

  // 1. ONLINE FETCH & INDEXEDDB PERSISTENCE
  divider('1. MODALITÀ ONLINE: Fetch da API e Scrittura in IndexedDB');
  BaseRepository.setGlobalOnlineOverride(true);

  const seriesDetails = await seriesRepo.getSeriesDetails({ seriesId: 1418, language: 'it-IT' });
  assert.ok(seriesDetails instanceof Series, 'seriesRepo.getSeriesDetails must return Series');
  console.log(`Online Series salvata in IndexedDB: "${seriesDetails.name}" (ID: ${seriesDetails.id})`);

  const seasonDetails = await seriesRepo.getSeasonDetails({ seriesId: 1418, seasonNumber: 3, language: 'it-IT' });
  assert.ok(seasonDetails instanceof Season, 'seriesRepo.getSeasonDetails must return Season');
  console.log(`Online Season salvata in IndexedDB: "${seasonDetails.name}" (${seasonDetails.episodes.length} episodi)`);

  const upcomingSeries = await seriesRepo.getUpcomingSeries({ page: 1, language: 'it-IT' });
  assert.ok(Array.isArray(upcomingSeries.results), 'seriesRepo.getUpcomingSeries must return results array');
  assert.ok(upcomingSeries.results.every((s) => s instanceof Series), 'every upcoming result must be Series instance');
  console.log(`Online Upcoming Series salvate in IndexedDB: ${upcomingSeries.results.length} serie.`);

  const categorySeries = await seriesRepo.getSeriesByCategory('crime', { page: 1, language: 'it-IT' });
  assert.ok(Array.isArray(categorySeries.results), 'seriesRepo.getSeriesByCategory must return results array');
  assert.ok(categorySeries.results.every((s) => s instanceof Series), 'every category series result must be Series instance');
  console.log(`Online Category Crime Series salvate in IndexedDB: ${categorySeries.results.length} serie.`);

  const trendingSeries = await seriesRepo.getTrendingSeries({ page: 1, language: 'it-IT' });
  assert.ok(Array.isArray(trendingSeries.results), 'seriesRepo.getTrendingSeries must return results array');
  assert.ok(trendingSeries.results.every((s) => s instanceof Series), 'every trending series result must be Series instance');
  console.log(`Online Trending Series salvate in IndexedDB: ${trendingSeries.results.length} serie.`);

  const onlineSearchMovie = await movieRepo.searchMovies({ query: 'Endgame', language: 'it-IT' });
  assert.ok(onlineSearchMovie.results.length > 0, 'Online searchMovies must return results');
  const onlineSearchSeries = await seriesRepo.searchSeries({ query: 'Big Bang', language: 'it-IT' });
  assert.ok(onlineSearchSeries.results.length > 0, 'Online searchSeries must return results');

  const movieDetails = await movieRepo.getMovieDetails({ movieId: 299534, language: 'it-IT' });
  assert.ok(movieDetails instanceof Movie, 'movieRepo.getMovieDetails must return Movie');
  console.log(`Online Movie salvato in IndexedDB: "${movieDetails.title}" (ID: ${movieDetails.id})`);

  const personProfile = await personRepo.getPersonProfile({ personId: 7624, language: 'it-IT' });
  assert.ok(personProfile instanceof Person, 'personRepo.getPersonProfile must return Person');
  console.log(`Online Person salvato in IndexedDB: "${personProfile.name}"`);

  const actorCareerCameos = cameoVm.extractActorCameos(personProfile);
  assert.ok(Array.isArray(actorCareerCameos) && actorCareerCameos.length > 0, 'cameoVm.extractActorCameos must return non-empty array');
  assert.ok(actorCareerCameos[0] instanceof Cameo, 'cameoVm.extractActorCameos[0] must be Cameo');
  console.log(`Online Actor Career Cameos (Opzione 1A): ${actorCareerCameos.length} camei (es. ${actorCareerCameos[0].mediaTitle})`);

  // 2. FRESH OVERWRITE TEST (ONLINE)
  divider('2. SOVRASCRITTURA DATI LOCALI: Connessione presente preferisce API e aggiorna IndexedDB');
  await storage.put(STORES.MOVIES, {
    cacheKey: 'movie:299534:it-IT',
    id: 299534,
    language: 'it-IT',
    isComplete: true,
    data: { ...movieDetails, title: 'TITOLO_VECCHIO_OBSOLETO' }
  });

  const staleCheck = await storage.get(STORES.MOVIES, 'movie:299534:it-IT');
  assert.equal(staleCheck.data.title, 'TITOLO_VECCHIO_OBSOLETO', 'Pre-check stale title in IndexedDB');

  // Re-fetch online -> must hit API and overwrite IndexedDB with fresh title
  const refreshedMovie = await movieRepo.getMovieDetails({ movieId: 299534, language: 'it-IT' });
  assert.notEqual(refreshedMovie.title, 'TITOLO_VECCHIO_OBSOLETO', 'Online fetch must return fresh API title');

  const updatedInDb = await storage.get(STORES.MOVIES, 'movie:299534:it-IT');
  assert.equal(updatedInDb.data.title, refreshedMovie.title, 'IndexedDB must be overwritten with fresh API version');
  console.log(`IndexedDB sovrascritto con versione fresca: "${updatedInDb.data.title}"`);

  // 3. OFFLINE FALLBACK TEST
  divider('3. MODALITÀ OFFLINE: Assenza connettività legge da IndexedDB e ricostruisce i Modelli');
  BaseRepository.setGlobalOnlineOverride(false);

  const offlineSeries = await seriesRepo.getSeriesDetails({ seriesId: 1418, language: 'it-IT' });
  assert.ok(offlineSeries instanceof Series, 'Offline getSeriesDetails must return Series instance');
  assert.equal(offlineSeries.name, seriesDetails.name);
  assert.ok(offlineSeries.getPosterUrl().startsWith('https://image.tmdb.org/'), 'Offline Series posterUrl must be preserved');
  console.log(`Offline Series recuperata: "${offlineSeries.name}" | Poster: ${offlineSeries.getPosterUrl()}`);

  const offlineEpisode = await seriesRepo.getEpisodeDetails({ seriesId: 1418, seasonNumber: 3, episodeNumber: 16, language: 'it-IT' });
  assert.ok(offlineEpisode instanceof Episode, 'Offline getEpisodeDetails must return Episode instance');
  console.log(`Offline Episode recuperato: "${offlineEpisode.name}" (Still URL: ${offlineEpisode.getStillUrl()})`);

  const offlineMovie = await movieRepo.getMovieDetails({ movieId: 299534, language: 'it-IT' });
  assert.ok(offlineMovie instanceof Movie, 'Offline getMovieDetails must return Movie instance');
  assert.equal(offlineMovie.title, movieDetails.title);
  assert.ok(offlineMovie.getPosterUrl().startsWith('https://image.tmdb.org/'), 'Offline Movie posterUrl must be preserved');
  console.log(`Offline Movie recuperato: "${offlineMovie.title}" | Poster: ${offlineMovie.getPosterUrl()}`);

  const offlineSearch = await movieRepo.searchMovies({ query: 'Endgame', language: 'it-IT' });
  assert.ok(offlineSearch.results.length > 0, 'Offline searchMovies must return matching cached movies from STORES.MOVIES');
  assert.ok(offlineSearch.results[0] instanceof Movie, 'Offline searchMovies result must be Movie instance');
  console.log(`Offline Search Film ("Endgame"): trovato "${offlineSearch.results[0].title}" in STORES.MOVIES`);

  const offlineUncachedSearch = await movieRepo.searchMovies({ query: 'UncachedOfflineQuery12345', language: 'it-IT' });
  assert.deepEqual(offlineUncachedSearch.results, [], 'Offline searchMovies with no local match must return empty results cleanly');

  const offlineCategorySeries = await seriesRepo.getSeriesByCategory('crime', { page: 1, language: 'it-IT' });
  assert.ok(offlineCategorySeries.results.length > 0, 'Offline getSeriesByCategory must return cached items');
  assert.ok(offlineCategorySeries.results[0] instanceof Series, 'Offline getSeriesByCategory must return Series instances');
  console.log(`Offline Category Crime Series recuperate: ${offlineCategorySeries.results.length} serie (es. "${offlineCategorySeries.results[0].name}")`);

  const offlineSearchSeries = await seriesRepo.searchSeries({ query: 'Big Bang', language: 'it-IT' });
  assert.ok(offlineSearchSeries.results.length > 0, 'Offline searchSeries must return matching cached series from STORES.SERIES');
  assert.ok(offlineSearchSeries.results[0] instanceof Series, 'Offline searchSeries result must be Series instance');
  console.log(`Offline Search Series ("Big Bang"): trovata "${offlineSearchSeries.results[0].name}" in STORES.SERIES`);

  const offlinePerson = await personRepo.getPersonProfile({ personId: 7624, language: 'it-IT' });
  assert.ok(offlinePerson instanceof Person, 'Offline getPersonProfile must return Person instance');
  assert.equal(offlinePerson.name, 'Stan Lee');
  console.log(`Offline Person recuperato: "${offlinePerson.name}" (${offlinePerson.getProfileUrl()})`);

  const offlineFilmography = buildPersonFilmography(offlinePerson);
  assert.ok(offlineFilmography.profile instanceof Person && offlineFilmography.cast.length > 0, 'Offline filmography must be derived from cached Person in STORES.PERSONS');

  const offlineCameos = cameoVm.extractActorCameos(offlinePerson);
  assert.ok(Array.isArray(offlineCameos) && offlineCameos.length > 0, 'Offline extractActorCameos must derive cameos from cached Person');
  assert.ok(offlineCameos[0] instanceof Cameo, 'Offline extractActorCameos[0] must be Cameo');
  console.log(`Offline Cameos derivati (Opzione 1A): ${offlineCameos[0].mediaTitle} (${offlineCameos[0].cameoBadge})`);

  // 4. API ERROR FALLBACK TEST (ONLINE BUT NETWORK FAILS)
  divider('4. FALLBACK SU ERRORE DI RETE: Connessione attiva ma chiamata API fallisce');
  BaseRepository.setGlobalOnlineOverride(true);

  const failingMovieBackend = {
    getMovieDetails: async () => {
      throw new Error('Simulated 503 Service Unavailable');
    }
  };
  const resilientMovieRepo = new MovieRepository(/** @type {any} */ (failingMovieBackend), storage);
  const fallbackMovie = await resilientMovieRepo.getMovieDetails({ movieId: 299534, language: 'it-IT' });
  assert.ok(fallbackMovie instanceof Movie, 'Fallback on API error must return Movie instance from IndexedDB');
  assert.equal(fallbackMovie.title, movieDetails.title);
  console.log(`Fallback su errore API riuscito: recuperato "${fallbackMovie.title}" da IndexedDB`);

  // 5. OFFLINE MISS ERROR TEST
  divider('5. GESTIONE CACHE MISS IN ASSENZA DI RETE');
  BaseRepository.setGlobalOnlineOverride(false);
  await assert.rejects(
    () => movieRepo.getMovieDetails({ movieId: 99999999, language: 'it-IT' }),
    /Connettività assente/,
    'Uncached entity when offline must throw clear error'
  );
  console.log('Cache miss offline gestito correttamente con eccezione controllata.');

  // 6. USER REPOSITORY TEST (FIRESTORE + INDEXEDDB + SOCIAL + NOTIFICATIONS + REVIEWS + MEDIA RESOLUTION)
  divider('6. USER REPOSITORY: Rete Sociale, Notifiche, Recensioni/Like e Risoluzione ID Media');
  const mockFirestoreDocs = new Map();
  const docKey = (col, docId) => `${col}:${docId}`;
  const mockFirestoreAdapter = {
    async getDocument(_db, col, docId) {
      const item = mockFirestoreDocs.get(docKey(col, docId));
      return item ? JSON.parse(JSON.stringify(item)) : null;
    },
    async setDocument(_db, col, docId, data, options = {}) {
      const key = docKey(col, docId);
      const existing = options.merge ? (mockFirestoreDocs.get(key) || {}) : {};
      mockFirestoreDocs.set(key, JSON.parse(JSON.stringify({ ...existing, ...data, id: docId })));
    },
    async deleteDocument(_db, col, docId) {
      mockFirestoreDocs.delete(docKey(col, docId));
    },
    async queryByField(_db, col, field, value) {
      const prefix = `${col}:`;
      const results = [];
      for (const [k, v] of mockFirestoreDocs.entries()) {
        if (k.startsWith(prefix) && v[field] === value) {
          results.push(JSON.parse(JSON.stringify(v)));
        }
      }
      return results;
    },
    async getCollection(_db, col) {
      const prefix = `${col}:`;
      const results = [];
      for (const [k, v] of mockFirestoreDocs.entries()) {
        if (k.startsWith(prefix)) {
          results.push(JSON.parse(JSON.stringify(v)));
        }
      }
      return results;
    },
    timestamp: () => new Date().toISOString()
  };

  const customUserBackend = new UserBackend(/** @type {any} */ ({}), mockFirestoreAdapter);
  const customNotificationBackend = new NotificationBackend(/** @type {any} */ ({}), mockFirestoreAdapter);
  const customSocialBackend = new SocialBackend(/** @type {any} */ ({}), mockFirestoreAdapter, customNotificationBackend);
  const customReviewBackend = new ReviewBackend(/** @type {any} */ ({}), mockFirestoreAdapter, customNotificationBackend);

  const socialRepo = new SocialRepository(customSocialBackend, customUserBackend, storage);
  const notificationRepo = new NotificationRepository(customNotificationBackend, storage);
  const reviewRepo = new ReviewRepository(customReviewBackend, customUserBackend, storage);

  const userRepo = new UserRepository(customUserBackend, storage, {
    seriesRepository: seriesRepo,
    movieRepository: movieRepo,
    socialRepository: socialRepo,
    notificationRepository: notificationRepo,
    reviewRepository: reviewRepo
  });

  // Online Login & Save Users
  BaseRepository.setGlobalOnlineOverride(true);
  const loggedUser = await userRepo.saveUser(
    { uid: 'uid_test_1', email: 'lorenzo@example.com', photoURL: 'https://example.com/avatar.png' },
    'lorenzo_cameos'
  );
  const secondUser = await userRepo.saveUser(
    { uid: 'uid_friend_2', email: 'marco@example.com', photoURL: 'https://example.com/marco.png' },
    'marco_cinema'
  );
  const thirdUser = await userRepo.saveUser(
    { uid: 'uid_friend_3', email: 'giulia@example.com', photoURL: 'https://example.com/giulia.png' },
    'giulia_series'
  );
  assert.ok(loggedUser instanceof User, 'saveUser must return User domain instance');
  assert.ok(secondUser instanceof User, 'secondUser must be User domain instance');
  assert.ok(thirdUser instanceof User, 'thirdUser must be User domain instance');
  console.log(`Utenti salvati su Firestore e IndexedDB: ${loggedUser.username}, ${secondUser.username}, ${thirdUser.username}`);

  // Lightweight Media Preferences (only IDs/keys stored in User, no full Movie/Series objects)
  await userRepo.updateLanguage('uid_test_1', 'it-IT');
  await userRepo.addToWatchlist('uid_test_1', movieDetails);
  const seasonReference = { mediaType: 'season', seriesId: 1418, seasonNumber: 3 };
  await userRepo.addToWatchlist('uid_test_1', seasonReference);
  await userRepo.addToFavorites('uid_test_1', seriesDetails);
  await userRepo.addToFavorites('uid_test_1', seasonReference);
  await userRepo.addToWatched('uid_test_1', seasonReference);
  const episodeReference = {
    mediaType: 'episode',
    seriesId: 1418,
    seasonNumber: 3,
    episodeNumber: 16
  };
  await userRepo.addToWatchlist('uid_test_1', episodeReference);
  await userRepo.addToFavorites('uid_test_1', episodeReference);
  const updatedUserAfterPrefs = await userRepo.addToWatched('uid_test_1', episodeReference);

  assert.equal(updatedUserAfterPrefs.watchlist.length, 3);
  assert.equal(updatedUserAfterPrefs.watchlist[0].targetKey, 'movie:299534');
  assert.equal(updatedUserAfterPrefs.watchlist[0].title, undefined, 'Full Movie payload must not be stored in User.watchlist');
  assert.equal(updatedUserAfterPrefs.watchlist[1].targetKey, 'season:1418:3');
  assert.equal(updatedUserAfterPrefs.watchlist[1].mediaType, 'season');
  assert.equal(updatedUserAfterPrefs.watchlist[2].targetKey, 'episode:1418:3:16');
  assert.equal(updatedUserAfterPrefs.watchlist[2].mediaType, 'episode');
  assert.equal(updatedUserAfterPrefs.favorites[0].targetKey, 'tv:1418');
  assert.equal(updatedUserAfterPrefs.favorites[0].name, undefined, 'Full Series payload must not be stored in User.favorites');
  assert.equal(updatedUserAfterPrefs.favorites[1].targetKey, 'season:1418:3');
  assert.equal(updatedUserAfterPrefs.favorites[1].mediaType, 'season');
  assert.equal(updatedUserAfterPrefs.favorites[2].targetKey, 'episode:1418:3:16');
  assert.equal(updatedUserAfterPrefs.favorites[2].mediaType, 'episode');
  assert.equal(updatedUserAfterPrefs.watched.length, 2);
  assert.equal(updatedUserAfterPrefs.watched[0].targetKey, 'season:1418:3');
  assert.equal(updatedUserAfterPrefs.watched[0].mediaType, 'season');
  assert.equal(updatedUserAfterPrefs.watched[1].targetKey, 'episode:1418:3:16');
  assert.equal(updatedUserAfterPrefs.watched[1].mediaType, 'episode');
  const firestoreUser = mockFirestoreDocs.get('users:uid_test_1');
  assert.equal(firestoreUser.watchlist[2].mediaType, 'episode');
  assert.equal(firestoreUser.favorites[2].mediaType, 'episode');
  assert.equal(firestoreUser.watched[1].mediaType, 'episode');

  // On-demand hydration of lightweight IDs into full Domain Models
  const hydratedWatchlist = await userRepo.resolveUserMediaList(updatedUserAfterPrefs.watchlist, 'it-IT');
  assert.ok(hydratedWatchlist[0] instanceof Movie, 'Resolved movie reference must be Movie instance');
  assert.equal(hydratedWatchlist[0].id, 299534);
  assert.ok(hydratedWatchlist[2] instanceof Episode, 'Watchlist episode reference must resolve to an Episode');
  assert.equal(normalizeMediaReference(hydratedWatchlist[2]).mediaType, 'episode');
  assert.ok(Boolean(hydratedWatchlist[2].seriesName), 'Resolved episode must carry parent series name');

  const hydratedFavorites = await userRepo.resolveUserMediaList(updatedUserAfterPrefs.favorites, 'it-IT');
  assert.ok(hydratedFavorites[2] instanceof Episode, 'Favorite episode reference must resolve to an Episode');
  assert.equal(normalizeMediaReference(hydratedFavorites[2]).mediaType, 'episode');

  const hydratedWatched = await userRepo.resolveUserMediaList(updatedUserAfterPrefs.watched, 'it-IT');
  assert.ok(hydratedWatched[0] instanceof Season, 'Resolved season reference must be Season instance');
  assert.ok(hydratedWatched[1] instanceof Episode, 'Resolved episode reference must be Episode instance');
  assert.equal(normalizeMediaReference(hydratedWatched[1]).mediaType, 'episode');

  const partialResolutionRepo = new UserRepository(customUserBackend, storage, {
    seriesRepository: {
      getEpisodeDetails: async () => {
        throw new Error('Episode details unavailable in test');
      }
    },
    movieRepository: {
      getMovieDetails: async ({ movieId }) => new Movie({ id: movieId, title: 'Resolved movie' })
    }
  });
  const partiallyResolved = await partialResolutionRepo.resolveUserMediaList([
    { mediaType: 'movie', mediaId: 299534 },
    episodeReference
  ], 'it-IT');
  assert.equal(partiallyResolved.length, 2, 'A failed media lookup must not remove the saved preference');
  assert.ok(partiallyResolved[0] instanceof Movie, 'Successful media lookups must remain resolved');
  assert.equal(partiallyResolved[1].targetKey, 'episode:1418:3:16');
  assert.equal(partiallyResolved[1].seriesId, 1418);
  assert.match(partiallyResolved[1].resolutionError, /Episode details unavailable in test/);

  // Graceful fallback when parent series lookup fails while episode succeeds
  const episodeFallbackRepo = new UserRepository(customUserBackend, storage, {
    seriesRepository: {
      getEpisodeDetails: async ({ seriesId, seasonNumber, episodeNumber }) => new Episode({
        id: 777,
        seriesId,
        seasonNumber,
        episodeNumber,
        name: 'Fallback Episode'
      }),
      getSeriesDetails: async () => {
        throw new Error('Parent series unavailable offline');
      }
    },
    movieRepository: {
      getMovieDetails: async ({ movieId }) => new Movie({ id: movieId, title: 'Resolved movie' })
    }
  });
  const episodeWithoutSeries = await episodeFallbackRepo.resolveMediaReference(episodeReference, 'it-IT');
  assert.ok(episodeWithoutSeries instanceof Episode, 'Episode must still resolve even when parent series lookup fails');
  assert.equal(episodeWithoutSeries.name, 'Fallback Episode');
  console.log('Riferimenti leggeri salvati e risolti on-demand in oggetti Movie, Series, Season ed Episode.');

  // Social Network: Friend Requests (Pending collection, duplicate check, accept, reject)
  const sentReq = await userRepo.sendFriendRequest('uid_test_1', 'uid_friend_2');
  assert.ok(sentReq instanceof FriendRequest, 'sendFriendRequest must return FriendRequest instance');
  assert.equal(sentReq.id, 'uid_test_1_uid_friend_2');

  // Duplicate request prevention
  await assert.rejects(
    () => userRepo.sendFriendRequest('uid_test_1', 'uid_friend_2'),
    /already pending/,
    'Duplicate friend request must be rejected'
  );

  const incomingForMarco = await userRepo.getIncomingFriendRequests('uid_friend_2');
  assert.equal(incomingForMarco.length, 1, 'Recipient must see 1 incoming request');

  // Accept friend request -> adds UIDs to both users' friends list and deletes pending document
  const acceptedRecipient = await userRepo.acceptFriendRequest(sentReq.id, 'uid_friend_2');
  const updatedSenderAfterAccept = await userRepo.getUser('uid_test_1');
  assert.ok(acceptedRecipient.friends.includes('uid_test_1'), 'Recipient friends list must include sender UID');
  assert.ok(updatedSenderAfterAccept.friends.includes('uid_friend_2'), 'Sender friends list must include recipient UID');
  assert.equal(
    mockFirestoreDocs.get('friend_requests:uid_test_1_uid_friend_2'),
    undefined,
    'Accepted request must be deleted from friend_requests collection'
  );

  // Reject friend request flow with third user
  const reqToGiulia = await userRepo.sendFriendRequest('uid_test_1', 'uid_friend_3');
  await userRepo.rejectFriendRequest(reqToGiulia.id, 'uid_friend_3');
  assert.equal(
    mockFirestoreDocs.get('friend_requests:uid_test_1_uid_friend_3'),
    undefined,
    'Rejected request must be deleted from friend_requests collection'
  );

  // Sending a request back accepts the pending incoming request
  await userRepo.sendFriendRequest('uid_friend_3', 'uid_test_1');
  const legacyOutgoing = await userRepo.getOutgoingFriendRequests('uid_friend_3');
  assert.equal(legacyOutgoing.length, 1, 'Sender must see 1 outgoing request');
  assert.equal(legacyOutgoing[0].toPhotoURL, 'https://example.com/avatar.png', 'Outgoing request must persist recipient photoURL');
  const acceptedBySending = await userRepo.sendFriendRequest('uid_test_1', 'uid_friend_3');
  assert.equal(acceptedBySending.accepted, true);
  assert.equal(
    mockFirestoreDocs.get('friend_requests:uid_friend_3_uid_test_1'),
    undefined,
    'Automatically accepted request must be deleted from friend_requests collection'
  );
  assert.equal(
    (await userRepo.getIncomingFriendRequests('uid_test_1')).length,
    0,
    'Automatically accepted request must disappear from incoming requests'
  );

  // Resolve friends UIDs to User domain profiles
  const friendsProfiles = await userRepo.getFriendsProfiles('uid_test_1');
  assert.equal(friendsProfiles.length, 2);
  assert.ok(friendsProfiles[0] instanceof User);
  assert.equal(friendsProfiles[0].uid, 'uid_friend_2');

  // Online-only search must query Firestore directly without caching searched users in STORES.USERS
  mockFirestoreDocs.set(docKey('users', 'uid_remote_search'), {
    id: 'uid_remote_search',
    uid: 'uid_remote_search',
    username: 'StanLeeFan',
    friends: []
  });
  const searchedByPrefix = await userRepo.searchUsersByUsername('stan', { excludeUid: 'uid_test_1' });
  assert.equal(searchedByPrefix.length, 1);
  assert.equal(searchedByPrefix[0].uid, 'uid_remote_search');
  assert.equal(await storage.get(STORES.USERS, 'user:uid_remote_search'), null, 'Searched users must not pollute STORES.USERS');
  const searchedByUid = await userRepo.searchUsersByUsername('uid_remote_search', { excludeUid: 'uid_test_1' });
  assert.equal(searchedByUid.length, 1);
  assert.equal(searchedByUid[0].username, 'StanLeeFan');
  console.log('Flusso richieste amicizia (invio, blocco duplicati, accettazione, rifiuto, eliminazione pending) e ricerca online-only verificati.');

  // Ratings and optional reviews are supported for movies, TV series, seasons and episodes.
  const { review: movieReview } = await userRepo.saveReview('uid_test_1', {
    mediaType: 'movie',
    mediaId: 299534,
    rating: 4.5,
    text: 'Finale epico!',
    liked: true
  });
  assert.ok(movieReview instanceof Review, 'saveReview must return Review domain model');
  assert.equal(movieReview.targetKey, 'movie:299534');

  const { review: seriesReview } = await userRepo.saveReview('uid_test_1', {
    mediaType: 'tv',
    mediaId: 1418,
    rating: 5,
    liked: true
  });
  assert.equal(seriesReview.targetKey, 'tv:1418');
  assert.equal(seriesReview.text, '', 'A rating must be saved without requiring a comment');

  const { review: seasonReview } = await userRepo.saveReview('uid_test_1', {
    mediaType: 'season',
    mediaId: 1418,
    seasonNumber: 3,
    rating: 4
  });
  assert.equal(seasonReview.targetKey, 'season:1418:3');

  const { review: episodeReview } = await userRepo.saveReview('uid_test_1', {
    mediaType: 'episode',
    mediaId: 1418,
    seasonNumber: 3,
    episodeNumber: 16,
    rating: 5
  });
  assert.equal(episodeReview.targetKey, 'episode:1418:3:16');

  // Friend likes user's review -> triggers notification to author
  const likedReview = await userRepo.toggleReviewLike(seriesReview.id, 'uid_friend_2');
  assert.equal(likedReview.likesCount, 1);
  assert.ok(likedReview.likes.includes('uid_friend_2'));

  const mediaStats = await userRepo.getMediaStats({ mediaType: 'tv', mediaId: 1418 });
  assert.ok(mediaStats instanceof MediaStats, 'getMediaStats must return MediaStats domain model');
  assert.equal(mediaStats.averageRating, 5);
  assert.equal(mediaStats.likesCount, 1);
  console.log(`Recensioni e MediaStats verificate (TV stats: avg=${mediaStats.averageRating}, likes=${mediaStats.likesCount}).`);

  // Notifications verification (friend request accepted + review liked)
  const lorenzoNotifications = await userRepo.getUserNotifications('uid_test_1');
  assert.ok(lorenzoNotifications.length >= 2, 'User must have received notifications for friend accept and review like');
  assert.ok(lorenzoNotifications[0] instanceof Notification, 'Notifications must be Notification instances');
  await userRepo.markAllNotificationsAsRead('uid_test_1');
  const readNotifications = await userRepo.getUserNotifications('uid_test_1', { unreadOnly: true });
  assert.equal(readNotifications.length, 0, 'All notifications must be marked as read');
  console.log(`Sistema notifiche verificato (${lorenzoNotifications.length} notifiche ricevute e segnate come lette).`);

  // Offline Mode: Autologin Session + Offline Profile Updates (pendingSync = true)
  BaseRepository.setGlobalOnlineOverride(false);
  const autologinOfflineUser = await userRepo.getSessionUser('uid_test_1');
  assert.ok(autologinOfflineUser instanceof User, 'Offline getSessionUser must return User instance');
  assert.equal(autologinOfflineUser.username, 'lorenzo_cameos');

  const offlineModifiedUser = await userRepo.addToWatchlist('uid_test_1', {
    id: 550,
    mediaType: 'movie'
  });
  assert.equal(offlineModifiedUser.watchlist.length, 4, 'Offline watchlist update must persist in IndexedDB');

  const localUserRecord = await storage.get(STORES.USERS, 'user:uid_test_1');
  assert.equal(localUserRecord.pendingSync, true, 'Offline update must flag pendingSync: true in IndexedDB');
  assert.equal(mockFirestoreDocs.get('users:uid_test_1').watchlist.length, 3, 'Firestore not yet updated while offline');

  // Back Online -> Auto-sync pending changes to Firestore
  BaseRepository.setGlobalOnlineOverride(true);
  const syncedUser = await userRepo.getUser('uid_test_1');
  assert.equal(syncedUser.watchlist.length, 4, 'Synced user must retain 4 watchlist items');
  assert.equal(mockFirestoreDocs.get('users:uid_test_1').watchlist.length, 4, 'Firestore must receive synced offline changes');
  const postSyncRecord = await storage.get(STORES.USERS, 'user:uid_test_1');
  assert.equal(postSyncRecord.pendingSync, false, 'pendingSync must be reset to false after sync');
  console.log('Riconnessione rilevata: modifiche offline sincronizzate automaticamente su Firestore (pendingSync=false).');

  BaseRepository.setGlobalOnlineOverride(null);
  storage.close();

  divider('TUTTI I TEST DEL PACKAGE REPOSITORY COMPLETATI CON SUCCESSO!');
}

main().catch((err) => {
  console.error('Errore durante i test repository:', err);
  process.exit(1);
});
