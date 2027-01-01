import process from 'node:process';
import assert from 'node:assert/strict';
try {
  process.loadEnvFile('.env');
} catch {
  // Ignora se .env non presente
}

import { IndexedDBService } from '../src/storage/IndexedDBService.js';
import { BaseRepository } from '../src/repository/base/BaseRepository.js';
import { SeriesRepository } from '../src/repository/series/SeriesRepository.js';
import { MovieRepository } from '../src/repository/movies/MovieRepository.js';
import { PersonRepository } from '../src/repository/person/PersonRepository.js';
import { UserRepository } from '../src/repository/user/UserRepository.js';
import { SocialRepository } from '../src/repository/social/SocialRepository.js';
import { ReviewRepository } from '../src/repository/reviews/ReviewRepository.js';
import { UserBackend } from '../src/backend/user/UserBackend.js';
import { SocialBackend } from '../src/backend/social/SocialBackend.js';
import { ReviewBackend } from '../src/backend/reviews/ReviewBackend.js';
import { SeriesViewModel } from '../src/viewmodel/series/SeriesViewModel.js';
import { MovieViewModel } from '../src/viewmodel/movies/MovieViewModel.js';
import { SearchViewModel } from '../src/viewmodel/search/SearchViewModel.js';
import { extractAllActorCareerCameos } from '../src/utils/media/cameoClassification.js';
import { PersonViewModel } from '../src/viewmodel/person/PersonViewModel.js';
import { UserViewModel } from '../src/viewmodel/user/UserViewModel.js';
import { ProfileMediaViewModel } from '../src/viewmodel/profile/ProfileMediaViewModel.js';
import { SocialViewModel } from '../src/viewmodel/social/SocialViewModel.js';
import { ReviewViewModel } from '../src/viewmodel/reviews/ReviewViewModel.js';
import { User } from '../src/models/User.js';
import { Series } from '../src/models/Series.js';
import { Season } from '../src/models/Season.js';
import { Episode } from '../src/models/Episode.js';
import { Movie } from '../src/models/Movie.js';
import { Person } from '../src/models/Person.js';
import { Cameo } from '../src/models/Cameo.js';
import { buildMediaReference, createMediaReference } from '../src/utils/media/mediaReference.js';

function divider(title) {
  console.log('\n' + '='.repeat(70));
  console.log(`[VM TEST] ${title}`);
  console.log('='.repeat(70));
}

async function main() {
  console.log('--- AVVIO TEST PACKAGE VIEWMODEL (MVVM + STATE SUBSCRIPTION + REPOSITORIES) ---');

  const storage = new IndexedDBService({ dbName: 'cameos_vm_test_db' });
  const seriesRepo = new SeriesRepository(undefined, storage);
  const movieRepo = new MovieRepository(undefined, storage);
  const personRepo = new PersonRepository(undefined, storage);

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
    async runTransaction(db, updateFunction) {
      const tx = {
        getDocument: (col, docId) => mockFirestoreAdapter.getDocument(db, col, docId),
        setDocument: (col, docId, data, options = {}) => mockFirestoreAdapter.setDocument(db, col, docId, data, options),
        deleteDocument: (col, docId) => mockFirestoreAdapter.deleteDocument(db, col, docId)
      };
      return updateFunction(tx);
    },
    timestamp: () => new Date().toISOString()
  };
  const userBackend = new UserBackend(/** @type {any} */ ({}), mockFirestoreAdapter);
  const socialBackend = new SocialBackend(/** @type {any} */ ({}), mockFirestoreAdapter);
  const reviewBackend = new ReviewBackend(/** @type {any} */ ({}), mockFirestoreAdapter);

  const socialRepo = new SocialRepository(socialBackend, userBackend, storage);
  const reviewRepo = new ReviewRepository(reviewBackend, storage);

  const userRepo = new UserRepository(userBackend, storage, {
    reviewRepository: reviewRepo
  });

  // 1. SeriesViewModel + useSyncExternalStore Subscription
  divider('1. SERIES VIEWMODEL: Subscription, Loading State e Caricamento Gerarchico');
  BaseRepository.setGlobalOnlineOverride(true);

  const seriesVm = new SeriesViewModel(seriesRepo, { language: 'it-IT' });
  const snapshots = [];
  const unsubscribeSeries = seriesVm.subscribe(() => {
    snapshots.push(seriesVm.getSnapshot());
  });

  await seriesVm.loadSeriesDetails(1418);
  assert.ok(snapshots.length >= 2, 'ViewModel must notify listeners on loading start and completion');
  assert.equal(snapshots[0].loading, true, 'First snapshot must have loading: true');
  assert.equal(seriesVm.state.loading, false, 'Final snapshot must have loading: false');
  assert.ok(seriesVm.state.selectedSeries instanceof Series, 'selectedSeries must be Series instance');
  console.log(`SeriesViewModel.selectedSeries: "${seriesVm.state.selectedSeries.name}" (${snapshots.length} notifiche stato)`);

  await seriesVm.loadSeasonDetails(1418, 3);
  assert.ok(seriesVm.state.selectedSeason instanceof Season, 'selectedSeason must be Season instance');
  console.log(`SeriesViewModel.selectedSeason: "${seriesVm.state.selectedSeason.name}" (${seriesVm.state.selectedSeason.episodes.length} ep)`);

  await seriesVm.loadEpisodeDetails(1418, 3, 16);
  assert.ok(seriesVm.state.selectedEpisode instanceof Episode, 'selectedEpisode must be Episode instance');
  console.log(`SeriesViewModel.selectedEpisode: "${seriesVm.state.selectedEpisode.name}"`);
  const upcomingSeriesList = await seriesVm.loadUpcomingSeries();
  assert.ok(Array.isArray(upcomingSeriesList), 'loadUpcomingSeries must return an array of series');
  assert.equal(upcomingSeriesList, seriesVm.state.categorySeries.upcoming, 'Returned array must match vm.state.categorySeries.upcoming');
  console.log(`SeriesViewModel.loadUpcomingSeries: ${upcomingSeriesList.length} serie caricate.`);

  unsubscribeSeries();

  // 2. MovieViewModel
  divider('2. MOVIE VIEWMODEL: Dettagli, Upcoming e Switch Lingua');
  const movieVm = new MovieViewModel(movieRepo, { language: 'it-IT' });

  await movieVm.loadMovieDetails(299534);
  assert.ok(movieVm.state.selectedMovie instanceof Movie, 'selectedMovie must be Movie instance');
  console.log(`MovieViewModel.selectedMovie: "${movieVm.state.selectedMovie.title}" (${movieVm.state.selectedMovie.runtime} min)`);
  movieVm.setLanguage('en-US');
  assert.equal(movieVm.language, 'en-US', 'movieVm language must update to en-US');

  // Test loadUpcomingMovies restituisce la lista dei film e aggiorna lo stato
  const upcomingList = await movieVm.loadUpcomingMovies();
  assert.ok(Array.isArray(upcomingList), 'loadUpcomingMovies must return an array of movies');
  assert.equal(upcomingList, movieVm.state.categoryMovies.upcoming, 'Returned array must match vm.state.categoryMovies.upcoming');
  console.log(`MovieViewModel.loadUpcomingMovies: ${upcomingList.length} film caricati nell'ordine recuperato.`);

  // 3. MovieViewModel cameos & PersonViewModel
  divider('3. CAMEOS & PERSON VIEWMODEL: Camei Film (1A) e Profilo Attore');
  const { cameos: endgameCameos } = movieVm.getMovieCastAndCameos(movieVm.state.selectedMovie, { excludeMainCast: false });
  assert.ok(endgameCameos.length > 0 && endgameCameos[0] instanceof Cameo, 'getMovieCastAndCameos must return Cameo instances');
  console.log(`MovieViewModel.getMovieCastAndCameos: ${endgameCameos.length} camei derivati per Avengers: Endgame`);

  const personVm = new PersonViewModel(personRepo, { language: 'it-IT' });
  await personVm.loadPersonFilmography(7624);
  assert.ok(personVm.state.personProfile instanceof Person, 'personProfile must be Person instance');
  console.log(`PersonViewModel.personProfile: "${personVm.state.personProfile.name}" (${personVm.state.credits.length} crediti)`);
  const actorAllCameos = extractAllActorCareerCameos(personVm.state.personProfile);
  assert.ok(Array.isArray(actorAllCameos) && actorAllCameos.length > 0, 'extractAllActorCareerCameos must derive a non-empty array from loaded Person');
  console.log(`extractAllActorCareerCameos: ${actorAllCameos.length} camei derivati in memoria`);

  // 4. UserViewModel gestisce le preferenze, ProfileMediaViewModel risolve i riferimenti.
  divider('4. USER VIEWMODEL: Gestione Profilo, Rete Sociale e Recensioni');
  const userVm = new UserViewModel(userRepo, { language: 'it-IT' });
  const profileVm = new ProfileMediaViewModel({ movies: movieRepo, series: seriesRepo });
  await userRepo.saveUser({ uid: 'uid_vm_2', email: 'friend@cameos.app' }, 'friend_user');
  await userRepo.saveUser({ uid: 'uid_vm_1', email: 'test@cameos.app' }, 'cameo_fan');
  await userVm.loadUser('uid_vm_1');
  assert.ok(userVm.state.currentUser instanceof User, 'currentUser must be User instance');

  userVm.setLanguage('en');
  assert.equal(userVm.state.language, 'en-US', 'Language must normalize and update to en-US');

  await userVm.togglePreference('watchlist', createMediaReference({ id: 299534, mediaType: 'movie' }));
  assert.equal(userVm.state.currentUser?.watchlist.length, 1, 'togglePreference watchlist (add) must add item');

  await userVm.togglePreference('favorites', createMediaReference({ id: 1418, mediaType: 'tv' }));
  assert.equal(userVm.state.currentUser?.favorites.length, 1, 'togglePreference favorites (add) must add item');

  const { watchlist, favorites } = userVm.state.currentUser;
  const [resolvedMovie] = await profileVm.loadMediaFromRefs('profile:uid_vm_1:watchlist:all', watchlist);
  const [resolvedSeries] = await profileVm.loadMediaFromRefs('profile:uid_vm_1:favorites:all', favorites);
  assert.ok(resolvedMovie instanceof Movie, 'Profile watchlist must resolve a movie ID to a Movie');
  assert.ok(resolvedSeries instanceof Series, 'Profile favorites must resolve a series ID to a Series');

  // Verify catalog and search ViewModels no longer carry profile ref tracking state
  const searchVm = new SearchViewModel({ movies: movieRepo, series: seriesRepo, people: personRepo });
  assert.equal('_loadedRefKeys' in movieVm, false, 'MovieViewModel must not instantiate _loadedRefKeys');
  assert.equal('_loadedRefKeys' in seriesVm, false, 'SeriesViewModel must not instantiate _loadedRefKeys');
  assert.equal('_loadedRefKeys' in searchVm, false, 'SearchViewModel must not instantiate _loadedRefKeys');

  // Verify ProfileMediaViewModel routes all 4 types and preserves original order despite out-of-order responses
  const delayed = (ms, value) => new Promise((resolve) => setTimeout(() => resolve(value), ms));
  const orderedProfileVm = new ProfileMediaViewModel({
    movies: {
      getMovieDetails: ({ movieId }) => delayed(35, new Movie({ id: movieId, title: 'Delayed Movie' }))
    },
    series: {
      getSeriesDetails: ({ seriesId }) => delayed(10, new Series({ id: seriesId, name: 'Fast Series' })),
      getSeasonDetails: ({ seriesId, seasonNumber }) => delayed(25, new Season({ id: 301, seriesId, seasonNumber, name: 'Season 1' })),
      getEpisodeDetails: ({ seriesId, seasonNumber, episodeNumber }) => delayed(5, new Episode({ id: 401, seriesId, seasonNumber, episodeNumber, name: 'Fast Ep' }))
    }
  });
  const orderedItems = await orderedProfileVm.loadMediaFromRefs(
    'profile:uid_vm_1:mixed:all',
    [
      buildMediaReference('movie', 10),
      buildMediaReference('season', 20, 1),
      buildMediaReference('tv', 20),
      buildMediaReference('episode', 20, 1, 2)
    ]
  );
  assert.deepEqual(
    orderedItems.map((item) => item.mediaType),
    ['movie', 'season', 'tv', 'episode'],
    'ProfileMediaViewModel must route all 4 media types and preserve original order under out-of-order responses'
  );

  console.log(`UserViewModel: utente "${userVm.state.currentUser.username}" | watchlist: ${userVm.state.currentUser.watchlist.length}`);

  // 5. HomeViewModel (Parallel Aggregation + Offline Fallback)
  // HomeViewModel was removed: the current pages load their feeds through MovieViewModel and SeriesViewModel.
  divider('5. FEED VIEWMODELS: Caricamento Online e Verifica Offline');
  const homeMovieVm = new MovieViewModel(movieRepo, { language: 'it-IT' });
  const homeSeriesVm = new SeriesViewModel(seriesRepo, { language: 'it-IT' });
  await Promise.all([homeMovieVm.loadFilmsFeed(), homeSeriesVm.loadSeriesFeed()]);
  assert.equal(homeMovieVm.state.feedLoaded, true);
  assert.equal(homeSeriesVm.state.feedLoaded, true);
  assert.ok(homeMovieVm.state.trendingMovies[0] instanceof Movie, 'Movie feed must contain Movie models');
  assert.ok(homeSeriesVm.state.trendingSeries[0] instanceof Series, 'Series feed must contain Series models');
  assert.ok(Object.values(homeMovieVm.state.categoryPagination).every(page => !page.loading && !page.error));
  assert.ok(Object.values(homeSeriesVm.state.categoryPagination).every(page => !page.loading && !page.error));
  console.log(`Feed online: ${homeMovieVm.state.trendingMovies.length} film trend, ${homeSeriesVm.state.trendingSeries.length} serie trend`);

  // Switch to Offline and reload HomeViewModel from IndexedDB
  // The same cached feeds are restored through fresh instances of the current ViewModels.
  BaseRepository.setGlobalOnlineOverride(false);
  const offlineMovieVm = new MovieViewModel(movieRepo, { language: 'it-IT' });
  const offlineSeriesVm = new SeriesViewModel(seriesRepo, { language: 'it-IT' });
  await Promise.all([offlineMovieVm.loadFilmsFeed(), offlineSeriesVm.loadSeriesFeed()]);
  for (const vm of [offlineMovieVm, offlineSeriesVm]) {
    assert.equal(vm.state.feedLoaded, true);
    assert.ok(Object.values(vm.state.categoryPagination).every(page => !page.loading && !page.error));
  }
  assert.deepEqual(offlineMovieVm.state.trendingMovies, homeMovieVm.state.trendingMovies);
  assert.deepEqual(offlineSeriesVm.state.trendingSeries, homeSeriesVm.state.trendingSeries);
  console.log('Feed film e serie ripristinati da IndexedDB con gli stessi modelli e risultati.');

  // 6. Dedicated ViewModels (SocialViewModel, ReviewViewModel)
  divider('6. VIEWMODELS MODULARI: SocialViewModel, ReviewViewModel');
  BaseRepository.setGlobalOnlineOverride(true);

  // SocialViewModel
  const socialVm = new SocialViewModel(socialRepo);
  await userRepo.saveUser({ uid: 'uid_vm_3', email: 'third@cameos.app', photoURL: 'https://example.com/third.png' }, 'third_user');
  const foundUsers = await socialVm.searchUsers('third', 'uid_vm_1');
  assert.equal(foundUsers.length, 1);
  assert.equal(socialVm.state.searchResults.length, 1);
  assert.equal(socialVm.state.searchError, null);
  assert.equal(socialVm.state.searchQuery, 'third');
  const sentReqVm = await socialVm.sendFriendRequest('uid_vm_1', 'uid_vm_3');
  assert.equal(socialVm.state.outgoingRequests.length, 1);
  await socialVm.loadSocialData('uid_vm_3');
  assert.equal(socialVm.state.incomingRequests.length, 1);
  await socialVm.acceptFriendRequest(sentReqVm.id, 'uid_vm_3');
  assert.equal(socialVm.state.friendsProfiles.some((f) => f.uid === 'uid_vm_1'), true);
  assert.equal(socialVm.state.incomingRequests.length, 0);

  await userRepo.saveUser({ uid: 'uid_vm_4', email: 'fourth@cameos.app' }, 'fourth_user');
  await userRepo.saveUser({ uid: 'uid_vm_5', email: 'fifth@cameos.app' }, 'fifth_user');
  const reversePending = await socialVm.sendFriendRequest('uid_vm_4', 'uid_vm_5');
  await socialVm.loadSocialData('uid_vm_5');
  assert.equal(socialVm.state.incomingRequests.length, 1);
  const reverseResult = await socialVm.sendFriendRequest('uid_vm_5', 'uid_vm_4');
  assert.equal(reverseResult, null, 'Reverse friend request must be rejected while incoming request is pending');
  assert.match(String(socialVm.state.error), /Incoming friend request already pending/);
  assert.equal(socialVm.state.incomingRequests.some((request) => request.id === reversePending.id), true);
  assert.equal(socialVm.state.friendsProfiles.some((friend) => friend.uid === 'uid_vm_4'), false);

  // UserViewModel visitor mode keeps active UI language untouched
  const visitorVm = new UserViewModel(userRepo, { language: 'it-IT' });
  mockFirestoreDocs.set(docKey('users', 'uid_foreign_visitor'), {
    id: 'uid_foreign_visitor',
    uid: 'uid_foreign_visitor',
    username: 'en_visitor',
    language: 'en-US',
    friends: ['uid_vm_1'],
    watchlist: [{ targetKey: 'movie:299534', mediaType: 'movie', mediaId: 299534 }],
    favorites: [],
    watched: [],
    reviews: []
  });
  await visitorVm.loadUser('uid_foreign_visitor', { isVisitor: true });
  assert.equal(visitorVm.state.currentUser?.uid, 'uid_foreign_visitor');
  assert.equal(visitorVm.state.language, 'it-IT');
  assert.equal(visitorVm.state.currentUser?.watchlist.length, 1);
  const failingSocialVm = new SocialViewModel(/** @type {any} */ ({
    searchUsersByUsername: async () => {
      throw new Error('Missing or insufficient permissions.');
    }
  }));
  await failingSocialVm.searchUsers('third', 'uid_vm_1');
  assert.equal(failingSocialVm.state.searchResults.length, 0);
  assert.match(String(failingSocialVm.state.searchError), /Missing or insufficient permissions/);
  assert.equal(failingSocialVm.state.error, null, 'Search failures must stay isolated in searchError without polluting global error');
  failingSocialVm.clearError();
  assert.equal(failingSocialVm.state.error, null);
  assert.equal(failingSocialVm.state.searchError, null);

  let attempts = 0;
  const retryVm = new SocialViewModel(/** @type {any} */ ({
    getIncomingFriendRequests: async () => {
      if (++attempts === 1) throw new Error('Load failed');
      return [{ id: 'alice_bob', fromUid: 'alice', toUid: 'bob' }];
    },
    getOutgoingFriendRequests: async () => [],
    getFriendsProfiles: async () => []
  }));
  await retryVm.loadSocialData('bob');
  assert.equal(retryVm.state.activeUid, null);
  assert.equal(retryVm.state.error, 'Load failed');
  await retryVm.loadSocialData('bob');
  assert.equal(retryVm.state.activeUid, 'bob');
  assert.equal(retryVm.state.error, null);
  assert.equal(retryVm.state.incomingRequests[0].fromUid, 'alice');

  // Concurrent sendFriendRequest on distinct targets preserves both outgoing requests;
  // loadSocialData('') invalidates in-flight loads; account switch discards stale mutations;
  // mutations are blocked while initial loadSocialData is pending.
  let resolveSlowLoad;
  const slowLoad = new Promise((resolve) => { resolveSlowLoad = resolve; });
  let resolveSlowSend;
  const slowSend = new Promise((resolve) => { resolveSlowSend = resolve; });
  const raceSocialVm = new SocialViewModel(/** @type {any} */ ({
    getIncomingFriendRequests: async () => slowLoad,
    getOutgoingFriendRequests: async () => [],
    getFriendsProfiles: async () => [],
    sendFriendRequest: async (from, to) => (to === 'bob_slow'
      ? slowSend
      : { id: `${from}_${to}`, fromUid: from, toUid: to })
  }));
  const [reqA, reqB] = await Promise.all([
    raceSocialVm.sendFriendRequest('alice', 'target_a'),
    raceSocialVm.sendFriendRequest('alice', 'target_b')
  ]);
  assert.ok(reqA && reqB);
  assert.equal(raceSocialVm.state.outgoingRequests.length, 2, 'Per-entity operationKey must preserve concurrent friend requests');

  const pendingSendBeforeSwitch = raceSocialVm.sendFriendRequest('alice', 'bob_slow');
  const pendingLoad = raceSocialVm.loadSocialData('carol');
  assert.equal(await raceSocialVm.sendFriendRequest('carol', 'target_c'), null, 'Mutations must be blocked while loadSocialData is pending');
  await raceSocialVm.loadSocialData('');
  resolveSlowLoad([{ id: 'stale_inc', fromUid: 'x', toUid: 'carol' }]);
  resolveSlowSend({ id: 'alice_bob_slow', fromUid: 'alice', toUid: 'bob_slow' });
  await Promise.all([pendingLoad, pendingSendBeforeSwitch]);
  assert.equal(raceSocialVm.state.activeUid, null);
  assert.equal(raceSocialVm.state.incomingRequests.length, 0, 'Reset via loadSocialData("") must cancel in-flight load');
  assert.equal(raceSocialVm.state.outgoingRequests.length, 0, 'Account change/reset must discard stale in-flight mutations');
  console.log('SocialViewModel verificato (richieste in entrata e uscita, ricerca online, chiavi per entità e isolamento errori/account).');

  // ReviewViewModel
  const reviewVm = new ReviewViewModel(reviewRepo);
  const invalidSave = await reviewVm.saveReview('uid_vm_1', {
    ...buildMediaReference('movie', 299535)
  });
  assert.equal(invalidSave, null, 'Invalid review must return null through runAsync instead of throwing synchronously');
  assert.match(String(reviewVm.state.error), /rating from 1 to 5/);
  const movieReviewSaved = await reviewVm.saveReview('uid_vm_1', {
    ...buildMediaReference('movie', 299535),
    rating: 4.5
  });
  assert.equal(movieReviewSaved?.review?.text, '');
  assert.equal(movieReviewSaved?.stats?.averageRating, 4.5);
  const seasonReview = await reviewVm.saveReview('uid_vm_1', {
    ...buildMediaReference('season', 1418, 3),
    rating: 4
  });
  const episodeReview = await reviewVm.saveReview('uid_vm_1', {
    ...buildMediaReference('episode', 1418, 3, 16),
    rating: 4.5
  });
  assert.equal(seasonReview?.review?.targetKey, 'season:1418:3');
  assert.equal(episodeReview?.review?.targetKey, 'episode:1418:3:16');

  const likedReview = await reviewVm.toggleReviewLike(movieReviewSaved.review.id, 'uid_vm_3');
  assert.equal(likedReview?.likes.length, 1);

  const alreadyDeleted = await reviewVm.removeReview('uid_vm_1', 'rev_missing_id');
  assert.ok(alreadyDeleted && alreadyDeleted.stats === null && Array.isArray(alreadyDeleted.userReviews), 'removeReview must return { stats, userReviews } even when remote doc is absent');
  console.log('ReviewViewModel verificato (salvataggio non-throwing, like recensioni e rimozione).');

  BaseRepository.setGlobalOnlineOverride(null);
  storage.close();

  divider('TUTTI I TEST DEL PACKAGE VIEWMODEL COMPLETATI CON SUCCESSO!');
}

main().catch((err) => {
  console.error('Errore durante i test viewmodel:', err);
  process.exit(1);
});
