import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTmdbSrcSet, getDetailBackdropSize } from '../src/utils/dom/imageUtils.js';
import { getProfileSrc, IMAGE_PLACEHOLDERS } from '../src/models/utils/modelUtils.js';

test('profile images preserve raw path, string URL and model getter fallbacks', () => {
  assert.equal(getProfileSrc({ profileUrl: null, profile_path: '/raw.jpg' }), 'https://image.tmdb.org/t/p/w185/raw.jpg');
  assert.equal(getProfileSrc({ profileUrl: 'plain.jpg' }), 'plain.jpg');
  assert.equal(getProfileSrc({ getProfileUrl: () => 'model.jpg' }), 'model.jpg');
  assert.equal(getProfileSrc(null), IMAGE_PLACEHOLDERS.PROFILE);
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
