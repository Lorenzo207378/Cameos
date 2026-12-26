import assert from 'node:assert/strict';
import test from 'node:test';
import { SeriesViewModel } from '../src/viewmodel/series/SeriesViewModel.js';
import { extractAllActorCareerCameos } from '../src/utils/media/cameoClassification.js';
import { Episode } from '../src/models/Episode.js';
import { Person } from '../src/models/Person.js';
import { Cameo } from '../src/models/Cameo.js';

test('extractAllActorCareerCameos derives combined movie/TV career cameos synchronously from Person without network I/O', () => {
  assert.deepEqual(extractAllActorCareerCameos(null), []);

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

  const cameos = extractAllActorCareerCameos(person, { minPopularity: 2 });
  assert.deepEqual(cameos.map((c) => `${c.mediaType}:${c.mediaId}`), ['tv:30', 'movie:10']);
  assert.ok(cameos.every((c) => c instanceof Cameo));
});

test('SeriesViewModel.getEpisodeCastAndCameos derives disjoint guest star cameos synchronously', () => {
  const vm = new SeriesViewModel();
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
