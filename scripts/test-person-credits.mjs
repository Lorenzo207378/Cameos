import assert from 'node:assert/strict';
import test from 'node:test';
import { getCrewRoleKeys, selectCrewByRole } from '../src/utils/formatters/personFormatters.js';
import { buildPersonFilmography } from '../src/utils/media/personFilmography.js';
import { Person } from '../src/models/Person.js';
import { Series } from '../src/models/Series.js';
import { PersonBackend } from '../src/backend/person/PersonBackend.js';
import { PersonRepository } from '../src/repository/person/PersonRepository.js';
import { PersonViewModel } from '../src/viewmodel/person/PersonViewModel.js';
import { IndexedDBService, STORES } from '../src/storage/IndexedDBService.js';
import { isExcludedMedia } from '../src/utils/media/mediaLabels.js';
import { translate } from '../src/utils/language/translations.js';

test('creative roles support regular and aggregated TV jobs without treating production as direction', () => {
  assert.deepEqual(getCrewRoleKeys({ job: 'Director' }), ['detail.directing']);
  assert.deepEqual(getCrewRoleKeys({ job: 'Screenplay' }), ['detail.writing']);
  assert.deepEqual(getCrewRoleKeys({ job: 'Writer' }), ['detail.writing']);
  assert.deepEqual(getCrewRoleKeys({ job: 'Story', department: 'Writing' }), ['detail.writing']);
  assert.deepEqual(getCrewRoleKeys({ job: 'Producer' }), []);
  assert.deepEqual(getCrewRoleKeys({ job: 'Assistant Director', department: 'Directing' }), []);
  assert.deepEqual(getCrewRoleKeys({ jobs: [{ job: 'Writer' }, { job: 'Director' }, { job: 'Creator' }] }),
    ['detail.directing', 'detail.writing', 'detail.creation']);
});

test('creative filmography merges multiple jobs per media while preserving type, order and cameo overlaps', () => {
  const movie = { id: 1, title: 'Movie', popularity: 20 };
  const tv = { id: 1, name: 'Series', popularity: 10 };
  const movieCrew = [
    { ...movie, job: 'Director' }, { ...movie, job: 'Screenplay' }, { ...movie, job: 'Writer' },
    { id: 2, job: 'Producer' }
  ];
  const person = new Person({
    id: 42,
    movie_credits: { cast: [{ id: 1, title: 'Movie', character: 'Himself', popularity: 20 }], crew: movieCrew },
    tv_credits: { cast: [], crew: [{ ...tv, job: 'Writer' }] }
  });
  const { creativeCredits } = buildPersonFilmography(person);
  assert.equal(creativeCredits.length, 2);
  assert.deepEqual(creativeCredits[0].creditRoleKeys, ['detail.directing', 'detail.writing']);
  assert.deepEqual(creativeCredits[1].creditRoleKeys, ['detail.writing']);
  assert.equal(creativeCredits[0].title, 'Movie');
  assert.equal(creativeCredits[1].name, 'Series');
  assert.equal('creditRoleKeys' in movieCrew[0], false);
  assert.equal(creativeCredits[0].creditRoleKeys.map((key) => translate(key, 'it')).join(' / '), 'Regia / Sceneggiatura');
  assert.equal(creativeCredits[0].creditRoleKeys.map((key) => translate(key, 'en')).join(' / '), 'Director / Screenplay');
});

test('acting filmography excludes only cameos with the same media type and retains character roles', () => {
  const person = new Person({
    id: 42,
    movie_credits: {
      cast: [
        { id: 1, title: 'Cameo movie', character: 'Cameo', popularity: 30 },
        { id: 2, title: 'Regular movie', character: 'A movie character', popularity: 10 }
      ]
    },
    tv_credits: {
      cast: [{ id: 1, name: 'Series same id', character: 'A series character', popularity: 20 }]
    }
  });
  const { cameos, credits } = buildPersonFilmography(person);
  assert.deepEqual(cameos.map((item) => [item.mediaType, item.mediaId]), [['movie', 1]]);
  assert.deepEqual(credits.map((item) => [item.mediaType, item.id, item.character]), [
    ['tv', 1, 'A series character'],
    ['movie', 2, 'A movie character']
  ]);
  assert.deepEqual(buildPersonFilmography(null), { cameos: [], credits: [], creativeCredits: [] });
});

test('series exposes unique directors and writers from TMDb aggregated crew and cached model payloads', () => {
  const director = { id: 1, name: 'Director', department: 'Directing', jobs: [{ job: 'Director' }] };
  const writer = { id: 2, name: 'Writer', department: 'Writing', jobs: [{ job: 'Writer' }] };
  const series = new Series({ id: 10, aggregate_credits: { crew: [director, director, writer, { id: 3, job: 'Producer' }] } });
  assert.deepEqual(series.getDirectors(), [director]);
  assert.deepEqual(series.getWriters(), [writer]);
  const cached = new Series(structuredClone(series));
  assert.deepEqual(cached.getDirectors(), [director]);
  assert.deepEqual(cached.getWriters(), [writer]);
  assert.deepEqual(new Series().getDirectors(), []);
  assert.deepEqual(selectCrewByRole([{ name: 'No ID', job: 'Director' }], 'detail.directing'), [{ name: 'No ID', job: 'Director' }]);
});

test('person backend, repository and ViewModel retain movie/TV creative jobs online and offline', async () => {
  const backend = new PersonBackend({
    getPersonDetails: async () => ({ id: 42, name: 'Creative person', known_for_department: 'Directing',
      movie_credits: { cast: [], crew: [{ id: 1, title: 'Movie', job: 'Director', popularity: 10 }, { id: 1, title: 'Movie', job: 'Screenplay', popularity: 10 }] },
      tv_credits: { cast: [], crew: [{ id: 1, name: 'Series', job: 'Writer', popularity: 5 }] } })
  });
  const repository = new PersonRepository(backend, new IndexedDBService());
  const vm = new PersonViewModel(repository);
  await vm.loadPersonFilmography(42);
  assert.equal(vm.state.personProfile.knownForDepartment, 'Directing');
  assert.equal(vm.state.creativeCredits.length, 2);
  repository.setOnlineOverride(false);
  await vm.loadPersonFilmography(42);
  assert.deepEqual(vm.state.creativeCredits[0].creditRoleKeys, ['detail.directing', 'detail.writing']);
  assert.equal(vm.state.error, null);
});

test('filmography normalizes TMDb ratings, votes and dates for cast and crew without marking released works as upcoming', async () => {
  const movie = { id: 1, title: 'Released movie', vote_average: 8.3, vote_count: 90, release_date: '2020-05-01' };
  const series = { id: 2, name: 'Released series', vote_average: 7.6, vote_count: 50, first_air_date: '2021-06-01' };
  const backend = new PersonBackend({ getPersonDetails: async () => ({ id: 42,
    movie_credits: { cast: [movie], crew: [{ ...movie, job: 'Director' }] },
    tv_credits: { cast: [series], crew: [{ ...series, job: 'Writer' }] }
  }) });
  const repository = new PersonRepository(backend, new IndexedDBService());
  const vm = new PersonViewModel(repository);
  const online = await vm.loadPersonFilmography({ personId: 42 });
  repository.setOnlineOverride(false);
  const offline = await vm.loadPersonFilmography({ personId: 42 });
  for (const result of [online, offline]) {
    for (const list of [result.credits, result.creativeCredits]) {
      const film = list.find((item) => item.mediaType === 'movie');
      const tv = list.find((item) => item.mediaType === 'tv');
      assert.equal(film.voteAverage, 8.3);
      assert.equal(film.voteCount, 90);
      assert.equal(film.releaseDate, '2020-05-01');
      assert.equal(film.upcoming, false);
      assert.equal(tv.voteAverage, 7.6);
      assert.equal(tv.firstAirDate, '2021-06-01');
      assert.equal(tv.upcoming, false);
    }
  }
});

test('raw TMDb genres exclude documentaries, talk shows, reality and news from acting and creative filmography, including cached profiles', async () => {
  const excluded = [99, 10767, 10764, 10763].map((genre, index) => ({
    id: index + 1, name: `Excluded ${index}`, genre_ids: [genre], mediaType: 'tv', job: 'Director'
  }));
  const fiction = { id: 5, name: 'Narrative series', genre_ids: [18], mediaType: 'tv', job: 'Writer' };
  const all = [...excluded, fiction];
  const backend = new PersonBackend({ getPersonDetails: async () => ({ id: 42, name: 'Person',
    tv_credits: { cast: all, crew: all }, movie_credits: { cast: [], crew: [] } }) });
  const storage = new IndexedDBService();
  const repository = new PersonRepository(backend, storage);
  const vm = new PersonViewModel(repository);
  const online = await vm.loadPersonFilmography({ personId: 42 });
  assert.deepEqual(online.credits.map((item) => item.id), [5]);
  assert.deepEqual(online.creativeCredits.map((item) => item.id), [5]);
  assert.equal((await storage.getAll(STORES.QUERIES)).length, 0);

  repository.setOnlineOverride(false);
  const cached = await vm.loadPersonFilmography({ personId: 42 });
  assert.deepEqual(cached.credits.map((item) => item.id), [5]);
  assert.deepEqual(cached.creativeCredits.map((item) => item.id), [5]);
  assert.equal(isExcludedMedia({ genreIds: [], genre_ids: ['99'] }), true);
  assert.equal(isExcludedMedia({ genres: [{ id: 10767 }] }), true);
  assert.equal(isExcludedMedia({ genre_ids: [35], character: 'Self' }), false);
});

test('TV crew credit merging preserves single or equal episode counts and splits distinct per-role counts', () => {
  const crew = [
    { id: 10, name: 'Smallville', job: 'Director', episode_count: 7 },
    { id: 20, name: 'Equal Show', job: 'Director', episode_count: 2 },
    { id: 20, name: 'Equal Show', job: 'Writer', episode_count: 2 },
    { id: 30, name: 'Multi Show', job: 'Director', episode_count: 5 },
    { id: 30, name: 'Multi Show', job: 'Writer', episode_count: 13 }
  ];
  const { creativeCredits: merged } = buildPersonFilmography(new Person({ tv_credits: { crew } }));
  assert.equal(merged.length, 3);
  assert.equal(merged[0].episodeCount, 7);
  assert.deepEqual(merged[0].creditRoleCounts, { 'detail.directing': 7 });
  assert.equal(merged[1].episodeCount, 2);
  assert.deepEqual(merged[1].creditRoleCounts, { 'detail.directing': 2, 'detail.writing': 2 });
  assert.equal(merged[2].episodeCount, undefined);
  assert.deepEqual(merged[2].creditRoleCounts, { 'detail.directing': 5, 'detail.writing': 13 });
});

test('acting filmography deduplicates multiple cast credits for the same media and merges character names', () => {
  const cast = [
    { id: 1300968, title: 'Hunger Games', character: 'Haymitch', order: 0, popularity: 373 },
    { id: 1300968, title: 'Hunger Games', character: 'Older Haymitch Abernathy', order: 42, popularity: 373 },
    { id: 200, title: 'Austin Powers', character: 'Austin Powers', order: 0, popularity: 50 },
    { id: 200, title: 'Austin Powers', character: 'Dr. Evil', order: 1, popularity: 50 }
  ];
  const { credits: acting } = buildPersonFilmography(new Person({ movie_credits: { cast } }));
  assert.equal(acting.length, 2);
  assert.equal(acting[0].character, 'Haymitch / Older Haymitch Abernathy');
  assert.equal(acting[0].order, 0);
  assert.equal(acting[1].character, 'Austin Powers / Dr. Evil');
});

test('PersonViewModel.loadPersonFilmography uses STORES.PERSONS strictly in the active language without duplicating STORES.QUERIES', async () => {
  let profileCalls = 0;
  const backend = new PersonBackend({
    getPersonDetails: async () => {
      profileCalls += 1;
      return {
        id: 77,
        name: 'Cached Producer',
        known_for_department: 'Production',
        profile_path: '/portrait77.jpg',
        movie_credits: {
          cast: [{ id: 10, title: 'Film IT', character: 'Lead', popularity: 20, release_date: '2022-01-01' }],
          crew: [{ id: 11, title: 'Directed IT', job: 'Director', popularity: 15 }]
        },
        tv_credits: { cast: [], crew: [] }
      };
    }
  });
  const storage = new IndexedDBService();
  const repo = new PersonRepository(backend, storage);
  const vm = new PersonViewModel(repo, { language: 'it-IT' });

  // Populate STORES.PERSONS via getPersonProfile (STORES.QUERIES remains empty)
  const profile = await repo.getPersonProfile({ personId: 77, language: 'it-IT' });
  assert.equal(profileCalls, 1);
  assert.equal(profile.getProfileUrl('h632'), 'https://image.tmdb.org/t/p/h632/portrait77.jpg');
  assert.equal(profile.getProfileUrl('w185'), 'https://image.tmdb.org/t/p/w185/portrait77.jpg');
  assert.equal('careerCameos' in profile, false);
  assert.equal((await storage.getAll(STORES.QUERIES)).length, 0);

  // Offline in it-IT must derive filmography from STORES.PERSONS without network
  repo.setOnlineOverride(false);
  const offlineIt = await vm.loadPersonFilmography({ personId: 77, language: 'it-IT' });
  assert.equal(offlineIt.profile.id, 77);
  assert.deepEqual(offlineIt.credits.map((c) => c.id), [10]);
  assert.deepEqual(offlineIt.creativeCredits.map((c) => c.id), [11]);
  assert.equal((await storage.getAll(STORES.QUERIES)).length, 0);

  // Offline in en-US must NOT fall back cross-language to it-IT
  await assert.rejects(() => repo.getPersonProfile({ personId: 77, language: 'en-US' }));
  assert.equal(await vm.loadPersonFilmography({ personId: 77, language: 'en-US' }), null);
  assert.ok(vm.state.personError);
});
