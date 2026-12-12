import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTmdbSrcSet, getDetailBackdropSize, preloadImages } from '../src/utils/dom/imageUtils.js';
import { getProfileSrc, IMAGE_PLACEHOLDERS } from '../src/models/utils/modelUtils.js';

function mockImages(t) {
  const original = globalThis.Image;
  const images = [];
  globalThis.Image = class {
    constructor() { images.push(this); }
    decode() { return this.decoded || Promise.resolve(); }
  };
  t.after(() => { globalThis.Image = original; });
  return images;
}

test('image preloading waits for every distinct poster and decoding to finish', async (t) => {
  const images = mockImages(t);
  let ready = 0;
  preloadImages(['profile.jpg', 'movie.jpg', 'movie.jpg', 'series.jpg'], () => ready++);
  assert.equal(images.length, 3);
  let decodeMovie;
  images[1].decoded = new Promise((resolve) => { decodeMovie = resolve; });
  images.forEach((image) => image.onload());
  await Promise.resolve();
  assert.equal(ready, 0);
  decodeMovie();
  await Promise.resolve();
  assert.equal(ready, 1);
});

test('failed posters and decode errors settle while cancellation prevents stale completion', async (t) => {
  const images = mockImages(t);
  let ready = 0;
  preloadImages(['broken.jpg', 'decode-error.jpg'], () => ready++);
  images[0].onerror();
  images[1].decoded = Promise.reject(new Error('Decode failed'));
  images[1].onload();
  await Promise.resolve();
  assert.equal(ready, 1);
  const cancel = preloadImages(['previous-person.jpg'], () => ready++);
  const previous = images[2].onload;
  cancel();
  previous();
  await Promise.resolve();
  assert.equal(ready, 1);
});

test('empty image sets complete asynchronously and support cancellation', async () => {
  let ready = 0;
  const cancel = preloadImages([], () => ready++);
  cancel();
  await Promise.resolve();
  assert.equal(ready, 0);
  preloadImages([], () => ready++);
  await Promise.resolve();
  assert.equal(ready, 1);
});

test('profile images share locale normalization and preserve raw path/model fallbacks', () => {
  assert.equal(getProfileSrc({profileUrl:{it:'it.jpg',en:'en.jpg'}},'en-US'),'en.jpg');
  assert.equal(getProfileSrc({profileUrl:{it:null,en:null},profile_path:'/raw.jpg'},'en'),'https://image.tmdb.org/t/p/w185/raw.jpg');
  assert.equal(getProfileSrc({profileUrl:'plain.jpg'}),'plain.jpg');
  assert.equal(getProfileSrc({getProfileUrl:language => language+'.jpg'},'en'),'en.jpg');
  assert.equal(getProfileSrc(null),IMAGE_PLACEHOLDERS.PROFILE);
});

test('optional image deadlines settle once and cancellation clears the timer', async (t) => {
  const images=mockImages(t);
  let calls=0;
  await new Promise(resolve => {
    preloadImages(['slow.jpg'],() => {calls++;resolve();},{timeoutMs:5});
  });
  images[0].onload();
  await Promise.resolve();
  assert.equal(calls,1);
  const cancel=preloadImages(['cancelled.jpg'],() => {calls++;},{timeoutMs:5});
  cancel();
  await new Promise(resolve => setTimeout(resolve,15));
  assert.equal(calls,1);
});

test('TMDB responsive image helpers generate poster/still srcSet, preserve non-TMDB URLs and align detail backdrop size', () => {
  assert.equal(getDetailBackdropSize(true), 'w780');
  assert.equal(getDetailBackdropSize(false), 'w1280');

  assert.equal(
    buildTmdbSrcSet('https://image.tmdb.org/t/p/w500/poster.jpg'),
    'https://image.tmdb.org/t/p/w185/poster.jpg 185w, https://image.tmdb.org/t/p/w342/poster.jpg 342w, https://image.tmdb.org/t/p/w500/poster.jpg 500w'
  );
  assert.equal(
    buildTmdbSrcSet('https://image.tmdb.org/t/p/w300/still.jpg', true),
    'https://image.tmdb.org/t/p/w185/still.jpg 185w, https://image.tmdb.org/t/p/w300/still.jpg 300w, https://image.tmdb.org/t/p/w780/still.jpg 780w'
  );
  assert.equal(buildTmdbSrcSet(IMAGE_PLACEHOLDERS.POSTER), undefined);
  assert.equal(buildTmdbSrcSet('https://example.com/poster.jpg'), undefined);
  assert.equal(buildTmdbSrcSet(null), undefined);
});

test('preloadImages supports responsive descriptors, sets sizes/srcset before src and deduplicates identical entries', async (t) => {
  const original = globalThis.Image;
  const events = [];
  const instances = [];
  globalThis.Image = class {
    constructor() { instances.push(this); }
    set sizes(value) { this._sizes = value; events.push(['sizes', value]); }
    set srcset(value) { this._srcset = value; events.push(['srcset', value]); }
    set src(value) { this._src = value; events.push(['src', value]); }
    decode() { return Promise.resolve(); }
  };
  t.after(() => { globalThis.Image = original; });

  const entry = {
    src: 'https://image.tmdb.org/t/p/w500/p.jpg',
    srcSet: 'https://image.tmdb.org/t/p/w185/p.jpg 185w, https://image.tmdb.org/t/p/w342/p.jpg 342w',
    sizes: '(max-width: 575.98px) 110px, 220px'
  };
  let ready = 0;
  preloadImages([entry, { ...entry }, null], () => { ready++; });
  assert.equal(instances.length, 1);
  assert.deepEqual(events.map(([prop]) => prop), ['sizes', 'srcset', 'src']);
  instances[0].onload();
  await Promise.resolve();
  assert.equal(ready, 1);
});
