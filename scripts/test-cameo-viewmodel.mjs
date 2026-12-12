import assert from 'node:assert/strict';
import test from 'node:test';
import { BaseViewModel } from '../src/viewmodel/base/BaseViewModel.js';
import { MediaCatalogViewModel } from '../src/viewmodel/base/MediaCatalogViewModel.js';
import { CameoViewModel } from '../src/viewmodel/cameos/CameoViewModel.js';
import { Episode } from '../src/models/Episode.js';
import { Person } from '../src/models/Person.js';
import { Cameo } from '../src/models/Cameo.js';

test('CameoViewModel extends BaseViewModel directly without repository, catalog pagination or legacy actorCameos state', () => {
  const vm = new CameoViewModel();
  assert.ok(vm instanceof BaseViewModel);
  assert.equal(vm instanceof MediaCatalogViewModel, false);
  assert.equal('repository' in vm, false);
  assert.equal('actorCameos' in vm.state, false);
  assert.equal('loadActorCameos' in vm, false);
});

test('extractActorCameos derives combined movie/TV career cameos synchronously from Person without network I/O', () => {
  const vm = new CameoViewModel();

  assert.deepEqual(vm.extractActorCameos(null), []);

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
  assert.deepEqual(cameos.map((c) => `${c.mediaType}:${c.mediaId}`), ['tv:30', 'movie:10']);
  assert.ok(cameos.every((c) => c instanceof Cameo));
});

test('extractEpisodeCameos and getEpisodeCastAndCameos derive disjoint guest star cameos synchronously', () => {
  const vm = new CameoViewModel();
  assert.deepEqual(vm.extractEpisodeCameos(null), []);
  assert.deepEqual(vm.getEpisodeCastAndCameos(null), { cast: [], cameos: [] });

  const episode = new Episode({
    id: 901,
    seriesId: 1418,
    seasonNumber: 3,
    episodeNumber: 16,
    cast: [{ id: 1, name: 'Regular Lead', character: 'Sheldon' }],
    guest_stars: [
      { id: 7624, name: 'Stan Lee', character: 'Himself', popularity: 12 },
      { id: 2, name: 'Minor Clerk', character: 'Clerk', popularity: 0.8 }
    ]
  });

  const { cast, cameos } = vm.getEpisodeCastAndCameos(episode);
  assert.deepEqual(cameos.map((c) => c.id), [7624]);
  assert.ok(cameos[0] instanceof Cameo);
  assert.deepEqual(cast.map((c) => c.id), [1, 2]);
});
