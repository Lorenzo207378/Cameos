import assert from 'node:assert/strict';
import test from 'node:test';
import { BaseViewModel } from '../src/viewmodel/base/BaseViewModel.js';
import { MediaCatalogViewModel } from '../src/viewmodel/base/MediaCatalogViewModel.js';
import { CameoViewModel } from '../src/viewmodel/cameos/CameoViewModel.js';
import { CameoRepository } from '../src/repository/cameos/CameoRepository.js';
import { CameoBackend } from '../src/backend/cameos/CameoBackend.js';
import { Person } from '../src/models/Person.js';
import { Cameo } from '../src/models/Cameo.js';

test('CameoViewModel extends BaseViewModel directly without catalog pagination or legacy actorCameos state', () => {
  const vm = new CameoViewModel(new CameoRepository(new CameoBackend()));
  assert.ok(vm instanceof BaseViewModel);
  assert.equal(vm instanceof MediaCatalogViewModel, false);
  assert.equal('actorCameos' in vm.state, false);
  assert.equal('loadActorCameos' in vm, false);
});

test('extractActorCameos derives combined movie/TV career cameos synchronously from Person without network I/O', () => {
  const calls = [];
  const repo = {
    extractActorCameos(person, options) {
      calls.push({ person, options });
      return new CameoBackend().extractActorCameos(person, options);
    }
  };
  const vm = new CameoViewModel(/** @type {any} */ (repo));

  assert.deepEqual(vm.extractActorCameos(null), []);
  assert.equal(calls.length, 0);

  const person = new Person({
    id: 42,
    name: 'Stan Star',
    popularity: 10,
    movie_credits: {
      cast: [
        { id: 10, title: 'Guest Movie', character: 'Himself', order: 12, popularity: 5 },
        { id: 11, title: 'Docu', character: 'Himself', genre_ids: [99], popularity: 50 }
      ]
    },
    tv_credits: {
      cast: [
        { id: 30, name: 'Guest Series', character: 'Cameo', episode_count: 1, popularity: 9 }
      ]
    }
  });

  const cameos = vm.extractActorCameos(person, { minPopularity: 2 });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].options, { minPopularity: 2 });
  assert.deepEqual(cameos.map((c) => `${c.mediaType}:${c.mediaId}`), ['tv:30', 'movie:10']);
  assert.ok(cameos.every((c) => c instanceof Cameo));
});
