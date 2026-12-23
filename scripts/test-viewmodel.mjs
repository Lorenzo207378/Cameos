import process from 'node:process';
import assert from 'node:assert/strict';
try {
  process.loadEnvFile('.env');
} catch {
  // Ignora se .env non presente
}

import { IndexedDBService } from '../src/storage/IndexedDBService.js';
import { BaseRepository } from '../src/repository/BaseRepository.js';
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
import { CameoViewModel } from '../src/viewmodel/cameos/CameoViewModel.js';
import { PersonViewModel } from '../src/viewmodel/person/PersonViewModel.js';
import { UserViewModel } from '../src/viewmodel/user/UserViewModel.js';
import { SocialViewModel } from '../src/viewmodel/social/SocialViewModel.js';
import { ReviewViewModel } from '../src/viewmodel/reviews/ReviewViewModel.js';
import { User } from '../src/models/User.js';
import { Series } from '../src/models/Series.js';
import { Season } from '../src/models/Season.js';
import { Episode } from '../src/models/Episode.js';
import { Movie } from '../src/models/Movie.js';
import { Person } from '../src/models/Person.js';
import { Cameo } from '../src/models/Cameo.js';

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

  // 3. CameoViewModel & PersonViewModel
  divider('3. CAMEO & PERSON VIEWMODELS: Camei Film (1A) e Profilo Attore');
  const cameoVm = new CameoViewModel({ language: 'it-IT' });
  const { cameos: endgameCameos } = cameoVm.getMovieCastAndCameos(movieVm.state.selectedMovie, { language: 'it-IT', excludeMainCast: false });
  assert.ok(endgameCameos.length > 0 && endgameCameos[0] instanceof Cameo, 'getMovieCastAndCameos must return Cameo instances');
  console.log(`CameoViewModel.getMovieCastAndCameos: ${endgameCameos.length} camei derivati per Avengers: Endgame`);

  const personVm = new PersonViewModel(personRepo, { language: 'it-IT' });
  await personVm.loadPersonFilmography(7624);
  assert.ok(personVm.state.personProfile instanceof Person, 'personProfile must be Person instance');
  console.log(`PersonViewModel.personProfile: "${personVm.state.personProfile.name}" (${personVm.state.filmography.cast.length} crediti)`);
  const actorAllCameos = cameoVm.extractActorCameos(personVm.state.personProfile);
  assert.ok(Array.isArray(actorAllCameos) && actorAllCameos.length > 0, 'extractActorCameos must derive a non-empty array from loaded Person');
  console.log(`CameoViewModel.extractActorCameos: ${actorAllCameos.length} camei derivati in memoria`);

  // 4. UserViewModel (Profilo, Preferenze Leggere, Risoluzione Media, Amicizie, Recensioni)
  divider('4. USER VIEWMODEL: Gestione Profilo, Rete Sociale e Recensioni');
  const userVm = new UserViewModel(userRepo, {
    movieRepository: movieRepo,
    seriesRepository: seriesRepo,
    language: 'it-IT'
  });
  await userRepo.saveUser({ uid: 'uid_vm_2', email: 'friend@cameos.app' }, 'friend_user');
  await userVm.saveUser({ uid: 'uid_vm_1', email: 'test@cameos.app' }, 'cameo_fan');
  assert.ok(userVm.state.currentUser instanceof User, 'currentUser must be User instance');

  await userVm.switchLanguage('en');
  assert.equal(userVm.state.language, 'en-US', 'Language must normalize and update to en-US');

  await userVm.toggleWatchlist({ id: 299534, mediaType: 'movie' });
  assert.equal(userVm.state.watchlist.length, 1, 'toggleWatchlist (add) must add item');

  await userVm.toggleFavorite({ id: 1418, mediaType: 'tv' });
  assert.equal(userVm.state.favorites.length, 1, 'toggleFavorite (add) must add item');

  await userVm._hydrateUserMediaLists();
  assert.ok(userVm.state.resolvedWatchlist[0] instanceof Movie, 'hydrateUserMediaLists must resolve movie ID to Movie instance');
  assert.ok(userVm.state.resolvedFavorites[0] instanceof Series, 'hydrateUserMediaLists must resolve series ID to Series instance');

  const resolvedKeys = [];
  const hydrationMovie = new Movie({ id: 101, title: 'Hydrated movie' });
  const hydrationEpisode = new Episode({ seriesId: 1418, seasonNumber: 3, episodeNumber: 16, name: 'Hydrated episode' });
  const hydrationVm = new UserViewModel(userRepo, {
    movieRepository: /** @type {any} */ ({
      getMovieDetails: async ({ movieId }) => {
        resolvedKeys.push(`movie:${movieId}`);
        return hydrationMovie;
      }
    }),
    seriesRepository: /** @type {any} */ ({
      getEpisodeDetails: async ({ seriesId, seasonNumber, episodeNumber }) => {
        resolvedKeys.push(`episode:${seriesId}:${seasonNumber}:${episodeNumber}`);
        return hydrationEpisode;
      },
      getSeriesDetails: async () => null
    })
  });
  hydrationVm.syncFromUser(new User({
    uid: 'uid_hydration_test',
    watchlist: [{ mediaType: 'movie', mediaId: 101 }],
    favorites: [{ mediaType: 'movie', mediaId: 101 }],
    watched: [{ mediaType: 'episode', mediaId: 1418, seasonNumber: 3, episodeNumber: 16 }],
    reviews: [{ targetKey: 'movie:101', id: 'review-101' }]
  }));
  await hydrationVm._hydrateUserMediaLists();
  assert.equal(resolvedKeys.length, 2, 'The same target across profile lists must only be resolved once');
  assert.equal(hydrationVm.state.resolvedWatchlist.length, 1);
  assert.equal(hydrationVm.state.resolvedFavorites.length, 1);
  assert.equal(hydrationVm.state.resolvedWatched.length, 1);
  assert.equal(hydrationVm.state.resolvedReviews.length, 1);

  console.log(`UserViewModel: utente "${userVm.state.currentUser.username}" | watchlist: ${userVm.state.watchlist.length}`);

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
    assert.equal(vm.state.isOffline, true, 'isOffline flag must be true when offline');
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
  const acceptedBySending = await socialVm.sendFriendRequest('uid_vm_5', 'uid_vm_4');
  assert.equal(acceptedBySending.accepted, true);
  assert.equal(socialVm.state.incomingRequests.some((request) => request.id === reversePending.id), false);
  assert.equal(socialVm.state.friendsProfiles.some((friend) => friend.uid === 'uid_vm_4'), true);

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
  await visitorVm.loadVisitorProfile('uid_foreign_visitor');
  assert.equal(visitorVm.state.currentUser?.uid, 'uid_foreign_visitor');
  assert.equal(visitorVm.state.language, 'it-IT');
  assert.equal(visitorVm.state.watchlist.length, 1);
  const failingSocialVm = new SocialViewModel(/** @type {any} */ ({
    searchUsersByUsername: async () => {
      throw new Error('Missing or insufficient permissions.');
    }
  }));
  await failingSocialVm.searchUsers('third', 'uid_vm_1');
  assert.equal(failingSocialVm.state.searchResults.length, 0);
  assert.match(String(failingSocialVm.state.searchError), /Missing or insufficient permissions/);
  assert.equal(failingSocialVm.state.error, failingSocialVm.state.searchError);
  failingSocialVm.clearError();
  assert.equal(failingSocialVm.state.error, null);
  assert.equal(failingSocialVm.state.searchError, null);
  console.log('SocialViewModel verificato (richieste in entrata e uscita, ricerca online e propagazione errori).');

  // ReviewViewModel
  const reviewVm = new ReviewViewModel(reviewRepo);
  assert.throws(() => reviewVm.saveReview('uid_vm_1', {
    mediaType: 'movie',
    mediaId: 299535
  }), /rating from 1 to 5/);
  assert.throws(() => reviewVm.saveReview('uid_vm_1', { targetKey: 'person:42', rating: 4 }), /Ratings are supported/);
  await reviewVm.toggleMediaLike('uid_vm_1', 'movie:299535');
  await reviewVm.saveReview('uid_vm_1', {
    mediaType: 'movie',
    mediaId: 299535,
    rating: 4.5
  });
  const seasonReview = await reviewVm.saveReview('uid_vm_1', {
    mediaType: 'season',
    mediaId: 1418,
    seasonNumber: 3,
    rating: 4
  });
  const episodeReview = await reviewVm.saveReview('uid_vm_1', {
    mediaType: 'episode',
    mediaId: 1418,
    seasonNumber: 3,
    episodeNumber: 16,
    rating: 4.5
  });
  assert.equal(seasonReview?.review?.targetKey, 'season:1418:3');
  assert.equal(episodeReview?.review?.targetKey, 'episode:1418:3:16');
  await reviewVm.loadMediaReviews({ mediaType: 'movie', mediaId: 299535 });
  assert.equal(reviewVm.state.mediaReviews.length, 1);
  assert.equal(reviewVm.state.mediaReviews[0].text, '');
  const [loadedStats1, loadedStats2] = await Promise.all([
    reviewVm.loadMediaStats({ mediaType: 'movie', mediaId: 299535 }),
    reviewVm.loadMediaStats({ mediaType: 'movie', mediaId: 299535 })
  ]);
  assert.equal(loadedStats1?.averageRating, 4.5);
  assert.equal(loadedStats2?.likesCount, 1);
  assert.equal(reviewVm.state.currentMediaStats?.averageRating, 4.5);
  await reviewVm.toggleMediaLike('uid_vm_3', { mediaType: 'movie', mediaId: 299535 });
  assert.equal(reviewVm.state.currentMediaStats?.likesCount, 2);

  // Concurrent multi-target loading (e.g. TVSeriesDetail season + series ReviewSection + MediaOverview stats)
  await reviewVm.saveReview('uid_vm_1', {
    mediaType: 'tv',
    mediaId: 1418,
    rating: 5
  });
  await Promise.all([
    reviewVm.loadMediaReviews({ mediaType: 'season', mediaId: 1418, seasonNumber: 3 }),
    reviewVm.loadMediaReviews({ mediaType: 'tv', mediaId: 1418 }),
    reviewVm.loadMediaStats({ mediaType: 'tv', mediaId: 1418 })
  ]);
  assert.equal(reviewVm.state.mediaReviewsByTarget['season:1418:3']?.length, 1, 'Season reviews must stay isolated in mediaReviewsByTarget');
  assert.equal(reviewVm.state.mediaReviewsByTarget['tv:1418']?.length, 1, 'Series reviews must stay isolated in mediaReviewsByTarget');
  assert.equal(reviewVm.state.mediaStatsByTarget['tv:1418']?.averageRating, 5, 'Series MediaStats must not be wiped by concurrent season ReviewSection load');
  await reviewVm.loadUserReviews('uid_vm_2');
  assert.equal(reviewVm.state.userReviewsUid, 'uid_vm_2');
  await reviewVm.saveReview('uid_vm_1', { mediaType: 'movie', mediaId: 999001, rating: 4 });
  assert.equal(reviewVm.state.userReviews.some((r) => r.uid === 'uid_vm_1'), false, 'Saving for another user must not pollute loaded userReviews');
  const alreadyDeleted = await reviewVm.removeReview('uid_vm_1', 'rev_missing_id');
  assert.ok(alreadyDeleted && alreadyDeleted.stats === null && Array.isArray(alreadyDeleted.userReviews), 'removeReview must return { stats, userReviews } even when remote doc is absent');
  console.log('ReviewViewModel verificato (recensioni, like diretti, isolamento multi-target e statistiche MediaStats nello stato).');

  BaseRepository.setGlobalOnlineOverride(null);
  storage.close();

  divider('TUTTI I TEST DEL PACKAGE VIEWMODEL COMPLETATI CON SUCCESSO!');
}

main().catch((err) => {
  console.error('Errore durante i test viewmodel:', err);
  process.exit(1);
});
