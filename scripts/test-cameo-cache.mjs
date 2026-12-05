import assert from 'node:assert/strict';
import test from 'node:test';
import { CameoRepository } from '../src/repository/cameos/CameoRepository.js';
import { IndexedDBService } from '../src/storage/IndexedDBService.js';
import { Cameo } from '../src/models/Cameo.js';
import { Movie } from '../src/models/Movie.js';
import { Series } from '../src/models/Series.js';

const params = { personId: 42, language: 'en-US' };
const cameo = new Cameo({ id: 42, name: 'Guest', character: 'Self (uncredited)', mediaId: 7, mediaType: 'movie', mediaTitle: 'Localized film' });

for (const method of ['getActorMovieCameos', 'getActorCareerCameos']) {
  test(`${method}: cached data retains the online models offline`, async () => {
    const storage = new IndexedDBService();
    let requests = 0;
    const repo = new CameoRepository({ [method]: async () => { requests++; return [cameo]; } }, storage);
    const fresh = await repo[method](params);
    repo.setOnlineOverride(false);
    const offline = await repo[method](params);
    assert.deepEqual(offline, fresh);
    assert.equal(requests, 1);
  });
}

test('actor career cameo cache retains excluded media filters online and offline', async () => {
  const excluded = new Cameo({ ...cameo, mediaId: 8, genreIds: [99] });
  const repo = new CameoRepository({ getActorCareerCameos: async () => [cameo, excluded] }, new IndexedDBService());
  assert.deepEqual(await repo.getActorCareerCameos(params), [cameo]);
  repo.setOnlineOverride(false);
  assert.deepEqual(await repo.getActorCareerCameos(params), [cameo]);
});

test('synchronous movie and series cameo extraction delegates without accessing storage', () => {
  const movie = new Movie({ id: 7, title: 'Localized film' });
  const series = new Series({ id: 8, name: 'Localized series' });
  const repo = new CameoRepository({
    extractCameosFromMovie: (target, options) => ({ target, options }),
    extractCameosFromSeries: (target, options) => ({ target, options })
  }, new IndexedDBService());
  assert.deepEqual(repo.extractCameosFromMovie(movie, { language: 'en-US' }), { target: movie, options: { language: 'en-US' } });
  assert.deepEqual(repo.extractCameosFromSeries(series, { language: 'en-US' }), { target: series, options: { language: 'en-US' } });
});
