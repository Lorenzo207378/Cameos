import assert from 'node:assert/strict';
import test from 'node:test';
import { CameoViewModel } from '../src/viewmodel/cameos/CameoViewModel.js';
import { STORES } from '../src/storage/IndexedDBService.js';
import { Cameo } from '../src/models/Cameo.js';
import { Movie } from '../src/models/Movie.js';
import { Series } from '../src/models/Series.js';
import { Person } from '../src/models/Person.js';

test('CameoViewModel derives movie, series and actor cameos synchronously without storage or STORES.CAMEOS (Option 1A)', () => {
  assert.equal('CAMEOS' in STORES, false);

  const vm = new CameoViewModel({ language: 'en-US' });
  const movie = new Movie({
    id: 7,
    titles: { it: 'Film IT', en: 'Localized film' },
    cast: [{ id: 100, name: 'Star Guest', character: 'Himself', order: 10, popularity: 15 }]
  });
  const series = new Series({
    id: 8,
    names: { it: 'Serie IT', en: 'Localized series' },
    aggregate_credits: {
      cast: [{ id: 200, name: 'TV Guest', total_episode_count: 1, popularity: 10, roles: [{ character: 'Self' }] }]
    }
  });

  const movieCameos = vm.extractMovieCameos(movie, { language: 'en-US', excludeMainCast: false });
  const seriesCameos = vm.extractSeriesCameos(series, { language: 'en-US' });
  assert.equal(movieCameos.length, 1);
  assert.ok(movieCameos[0] instanceof Cameo);
  assert.equal(movieCameos[0].mediaTitle, 'Localized film');
  assert.equal(seriesCameos.length, 1);
  assert.ok(seriesCameos[0] instanceof Cameo);
  assert.equal(seriesCameos[0].mediaTitle, 'Localized series');
});

test('extractActorCameos filters excluded media and works identically on hydrated Person models offline', () => {
  const vm = new CameoViewModel({ language: 'it-IT' });

  const person = new Person({
    id: 42,
    name: 'Guest',
    popularity: 8,
    movie_credits: {
      cast: [
        { id: 7, title: 'Localized film', character: 'Self (uncredited)', popularity: 12, genre_ids: [18] },
        { id: 8, title: 'Excluded doc', character: 'Self', popularity: 30, genre_ids: [99] }
      ]
    },
    tv_credits: {
      cast: [
        { id: 9, name: 'Talk Show', character: 'Self', episode_count: 1, popularity: 40, genre_ids: [10767] }
      ]
    }
  });

  const cameos = vm.extractActorCameos(person);
  assert.equal(cameos.length, 1);
  assert.ok(cameos[0] instanceof Cameo);
  assert.equal(cameos[0].mediaId, 7);
  assert.equal(cameos[0].isUncredited, true);
});
