import assert from 'node:assert/strict';
import test from 'node:test';
import { CameoRepository } from '../src/repository/cameos/CameoRepository.js';
import { CameoBackend } from '../src/backend/cameos/CameoBackend.js';
import { IndexedDBService } from '../src/storage/IndexedDBService.js';
import { Cameo } from '../src/models/Cameo.js';
import { Movie } from '../src/models/Movie.js';
import { Series } from '../src/models/Series.js';
import { Person } from '../src/models/Person.js';

test('synchronous movie, series and actor cameo extraction delegates without accessing storage (Option 1A)', () => {
  const movie = new Movie({ id: 7, title: 'Localized film' });
  const series = new Series({ id: 8, name: 'Localized series' });
  const person = new Person({ id: 42, name: 'Guest' });
  const repo = new CameoRepository(/** @type {any} */ ({
    extractCameosFromMovie: (target, options) => ({ target, options }),
    extractCameosFromSeries: (target, options) => ({ target, options }),
    extractActorCameos: (target, options) => ({ target, options })
  }), new IndexedDBService());

  assert.deepEqual(repo.extractCameosFromMovie(movie, { language: 'en-US' }), { target: movie, options: { language: 'en-US' } });
  assert.deepEqual(repo.extractCameosFromSeries(series, { language: 'en-US' }), { target: series, options: { language: 'en-US' } });
  assert.deepEqual(repo.extractActorCameos(person, { minPopularity: 3 }), { target: person, options: { minPopularity: 3 } });
});

test('extractActorCameos filters excluded media and works identically on hydrated Person models offline', () => {
  const repo = new CameoRepository(new CameoBackend(), new IndexedDBService());
  repo.setOnlineOverride(false);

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

  const cameos = repo.extractActorCameos(person);
  assert.equal(cameos.length, 1);
  assert.ok(cameos[0] instanceof Cameo);
  assert.equal(cameos[0].mediaId, 7);
  assert.equal(cameos[0].isUncredited, true);
});
