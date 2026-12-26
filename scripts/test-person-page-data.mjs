import test from 'node:test';
import assert from 'node:assert/strict';
import { PersonViewModel } from '../src/viewmodel/person/PersonViewModel.js';
import { Person } from '../src/models/Person.js';

test('person page data returns pre-derived acting credits, creative credits and cameos matching the route ID', async () => {
  const cameoMovie = { id: 1, title: 'Cameo Film', character: 'Himself', job: 'Director', popularity: 10 };
  const actingMovie = { id: 2, title: 'Acting Film', character: 'Lead', popularity: 5 };
  const writtenSeries = { id: 3, name: 'Written Series', job: 'Writer', popularity: 4 };
  const profile = new Person({
    id: 42,
    name: 'Actor-Director',
    known_for_department: 'Directing',
    popularity: 8,
    movie_credits: { cast: [cameoMovie, actingMovie], crew: [cameoMovie] },
    tv_credits: { cast: [], crew: [writtenSeries] }
  });
  const vm = new PersonViewModel(/** @type {any} */ ({
    getPersonProfile: async () => profile
  }));

  await vm.loadPersonFilmography({ personId: 42 });

  const data = vm.getPersonPageData(42);
  assert.equal(data.person, profile);
  // Acting filmography excludes cameos while keeping regular acting roles.
  assert.deepEqual(data.credits.map((item) => item.id), [2]);
  // Creative filmography keeps directing/writing credits even when overlapping with a cameo.
  assert.deepEqual(data.creativeCredits.map((item) => item.id), [1, 3]);
  assert.deepEqual(data.creativeCredits[0].creditRoleKeys, ['detail.directing']);
  assert.deepEqual(data.creativeCredits[1].creditRoleKeys, ['detail.writing']);
  assert.deepEqual(data.cameos.map((item) => item.mediaId), [1]);
  assert.equal('imageSources' in data, false);

  // Repeated reads for the same route return stable pre-derived array references.
  const repeat = vm.getPersonPageData(42);
  assert.equal(repeat.cameos, data.cameos);
  assert.equal(repeat.credits, data.credits);
  assert.equal(repeat.creativeCredits, data.creativeCredits);

  const mismatched = vm.getPersonPageData(99);
  assert.equal(mismatched.person, null);
  assert.equal(mismatched.cameos.length, 0);
  assert.equal(mismatched.credits.length, 0);
  assert.equal(mismatched.creativeCredits.length, 0);
});
