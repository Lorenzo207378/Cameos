import assert from 'node:assert/strict';
import test from 'node:test';
import { MovieViewModel } from '../src/viewmodel/movies/MovieViewModel.js';
import { SeriesViewModel } from '../src/viewmodel/series/SeriesViewModel.js';
import { CameoViewModel } from '../src/viewmodel/cameos/CameoViewModel.js';
import { PersonViewModel } from '../src/viewmodel/person/PersonViewModel.js';
import { CameoRepository } from '../src/repository/cameos/CameoRepository.js';
import { CameoBackend } from '../src/backend/cameos/CameoBackend.js';
import { Person } from '../src/models/Person.js';

function deferred() {
  let resolve;
  const promise = new Promise((yes) => { resolve = yes; });
  return { promise, resolve };
}

for (const [kind, ViewModel, load, trending, upcoming] of [
  ['movie', MovieViewModel, 'loadFilmsFeed', 'getTrendingMovies', 'getUpcomingMovies'],
  ['series', SeriesViewModel, 'loadSeriesFeed', 'getTrendingSeries', 'getUpcomingSeries']
]) {
  test(`${kind}: an obsolete feed cannot mark the newer feed ready`, async () => {
    const old = deferred(), latest = deferred();
    let requests = 0;
    const vm = new ViewModel({
      [trending]: () => (++requests === 1 ? old.promise : latest.promise),
      [upcoming]: async () => ({ results: [], total_pages: 1 })
    });
    const a = vm[load]({ categories: [] });
    const b = vm[load]({ categories: [], force: true });
    old.resolve({ results: [] });
    await a;
    assert.equal(vm.state.feedLoaded, false);
    assert.equal(vm.state.loading, true);
    latest.resolve({ results: [] });
    await b;
    assert.equal(vm.state.feedLoaded, true);
    assert.equal(vm.state.loading, false);
  });
}

test('combined actor cameos retain movie and TV cameos with the same numeric media ID', () => {
  const vm = new CameoViewModel(new CameoRepository(new CameoBackend()));
  const person = new Person({
    id: 42,
    name: 'Same ID Actor',
    popularity: 8,
    movie_credits: { cast: [{ id: 7, title: 'Film 7', character: 'Self', popularity: 10 }] },
    tv_credits: { cast: [{ id: 7, name: 'Series 7', character: 'Self', episode_count: 1, popularity: 5 }] }
  });
  const cameos = vm.extractActorCameos(person);
  assert.deepEqual(cameos.map((item) => item.mediaType), ['movie', 'tv']);
});

test('loadPersonFilmography: changing person ignores obsolete results', async () => {
  const old = deferred(), latest = deferred();
  const vm = new PersonViewModel(/** @type {any} */ ({
    getPersonFilmography: ({ personId }) => (Number(personId) === 1 ? old.promise : latest.promise)
  }));
  const a = vm.loadPersonFilmography(1);
  const b = vm.loadPersonFilmography(2);
  const p2 = new Person({ id: 2, name: 'Latest Person' });
  latest.resolve({ profile: p2, cast: [], crew: [] });
  await b;
  const p1 = new Person({ id: 1, name: 'Stale Person' });
  old.resolve({ profile: p1, cast: [], crew: [] });
  await a;
  assert.equal(vm.state.personProfile?.id, 2);
  assert.equal(vm.state.requestedPersonId, 2);
});
