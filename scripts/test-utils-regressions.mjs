import assert from 'node:assert/strict';
import test from 'node:test';
import { APP_ROUTES } from '../src/utils/appRoutes.js';
import { formatDate, formatMillions, uniqueStrings } from '../src/utils/formatters/itemFormatters.js';
import { dedupeCast } from '../src/utils/formatters/personFormatters.js';
import { buildTmdbImageUrl, buildTmdbSrcSet, resolveImageUrl } from '../src/utils/dom/imageUtils.js';
import { getSavedLanguage, saveLanguage } from '../src/utils/language/languages.js';
import { translate } from '../src/utils/language/translations.js';
import {
  extractAllActorCareerCameos,
  extractCameosFromGuestStars,
  extractCameosFromMovieCast,
  extractCameosFromSeriesCast
} from '../src/utils/media/cameoClassification.js';
import { MOVIE_CATEGORY_CONFIG, SERIES_CATEGORY_CONFIG } from '../src/utils/media/mediaCategoryConfig.js';
import * as mediaLabels from '../src/utils/media/mediaLabels.js';
import { createMediaReference, isMediaUpcoming, mediaKey, normalizeMediaMetrics } from '../src/utils/media/mediaReference.js';
import { Movie } from '../src/models/Movie.js';
import { Series } from '../src/models/Series.js';
import { Season } from '../src/models/Season.js';
import { Episode } from '../src/models/Episode.js';
import { isValidNumericParam } from '../src/viewmodel/base/BaseViewModel.js';

test('mediaLabels excludes award ceremonies without false positives on narrative titles', () => {
  assert.equal(mediaLabels.isExcludedMedia({ title: 'Oscar' }), false);
  assert.equal(mediaLabels.isExcludedMedia({ title: 'Lady Oscar' }), false);
  assert.equal(mediaLabels.isExcludedMedia({ title: 'Ceremony' }), false);
  assert.equal(mediaLabels.isExcludedMedia({ title: 'Cerimonia segreta' }), false);

  assert.equal(mediaLabels.isExcludedMedia({ title: 'Academy Awards' }), true);
  assert.equal(mediaLabels.isExcludedMedia({ name: 'Oscars Special' }), true);
  assert.equal(mediaLabels.isExcludedMedia({ title: '96th Oscars' }), true);
  assert.equal(mediaLabels.isExcludedMedia({ title: 'Emmy Awards' }), true);
  assert.equal(mediaLabels.isExcludedMedia({ title: 'Emmys' }), true);
  assert.equal(mediaLabels.isExcludedMedia({ title: 'Grammy Awards' }), true);
  assert.equal(mediaLabels.isExcludedMedia({ title: 'Opening Ceremony' }), true);
  assert.equal(mediaLabels.isExcludedMedia({ title: 'Awards Ceremony' }), true);

  assert.equal('EXCLUDED_MOVIE_GENRE_IDS' in mediaLabels, false);
  assert.equal('EXCLUDED_TV_GENRE_IDS' in mediaLabels, false);
});

test('cameoClassification rejects substring name matches, handles parentheticals/slashes, deduplicates roles and filters before constructing Cameo', () => {
  const guestCameos = extractCameosFromGuestStars([
    { id: 1, name: 'Cher', character: 'Teacher', popularity: 0.5 },
    { id: 2, name: 'Sting', character: 'Hastings', popularity: 0.5 },
    { id: 3, name: 'Cher', character: 'Cher (voice)', popularity: 0.5 },
    { id: 4, name: 'Stan Lee', character: 'Stan Lee / Host', popularity: 0.5 },
    { id: 5, name: 'Stan Lee', character: 'Person / Stan Lee (voice)', popularity: 0.5 },
    { id: 6, name: 'Cher', character: 'Self / Self', popularity: 0.5 }
  ]);

  assert.deepEqual(guestCameos.map((c) => [c.id, c.character]), [
    [3, 'Cher (voice)'],
    [4, 'Stan Lee / Host'],
    [5, 'Person / Stan Lee (voice)'],
    [6, 'Self']
  ]);
  for (const cameo of guestCameos) {
    assert.equal('cameoBadge' in cameo, false);
    assert.equal('isVoiceActor' in cameo, false);
    assert.equal('isCameoHighlight' in cameo, false);
  }

  const movieCameos = extractCameosFromMovieCast({
    id: 99,
    title: 'Test Movie',
    cast: [
      { id: 1, name: 'Cher', character: 'Teacher', order: 2, popularity: 0.5 },
      { id: 2, name: 'Cher', character: 'Cher (voice)', order: 2, popularity: 0.5 }
    ]
  });
  assert.equal(movieCameos.length, 1);
  assert.equal(movieCameos[0].character, 'Cher (voice)');

  const seriesCameos = extractCameosFromSeriesCast({
    id: 50,
    name: 'Test Series',
    numberOfEpisodes: 10,
    cast: [
      { id: 7, name: 'Stan Lee', roles: [{ character: 'Stan Lee (voice)' }], total_episode_count: 1, popularity: 0.5 },
      { id: 8, name: 'Sting', roles: [{ character: 'Hastings' }], total_episode_count: 1, popularity: 0.5 }
    ]
  });
  assert.equal(seriesCameos.length, 1);
  assert.equal(seriesCameos[0].id, 7);
  assert.equal('totalEpisodeCount' in seriesCameos[0], false);

  const careerCameos = extractAllActorCareerCameos({
    id: 38225,
    name: 'Cher',
    popularity: 0.5,
    tvCredits: {
      cast: [
        { id: 1, name: 'Laugh-In', character: 'Self (uncredited)', episode_count: 1, popularity: 10 },
        { id: 1, name: 'Laugh-In', character: 'Self', episode_count: 1, popularity: 10 },
        { id: 2, name: 'Scooby', character: 'Cher (voice)', episode_count: 1, popularity: 9 },
        { id: 3, name: 'School', character: 'Teacher', episode_count: 1, popularity: 8 }
      ]
    }
  });
  assert.deepEqual(careerCameos.map((c) => [c.mediaId, c.character, c.isUncredited]), [
    [1, 'Self', true],
    [2, 'Cher (voice)', false]
  ]);
  assert.equal('backdropUrl' in careerCameos[0], false);
});

test('series cameos retain the uncredited badge when only one role is uncredited', () => {
  const roles = [{ character: 'Self (uncredited)' }, { character: 'Self' }];
  const [cameo] = extractCameosFromSeriesCast({
    id: 1, name: 'Laugh-In', cast: [{ id: 38225, name: 'Cher', roles, total_episode_count: 2 }]
  });
  assert.equal(cameo.character, 'Self');
  assert.equal(cameo.isUncredited, true);
});

test('formatMillions uses the saved language unless an explicit locale is supplied', (t) => {
  const localStorage = { getItem: () => 'en' };
  for (const [key, value] of Object.entries({ window: {}, localStorage })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  assert.equal(formatMillions(15_000), '$15,000');
  assert.equal(formatMillions(1_200_000), '$1.2 Million');
  assert.equal(formatMillions(1_200_000, 'it'), '$1,2 Milioni');
});

test('formatMillions localizes sub-million values, singular/plural millions and optional decimal', () => {
  assert.equal(formatMillions(0, 'en'), 'Not disclosed');
  assert.equal(formatMillions(0, 'it'), 'Non dichiarato');
  assert.equal(formatMillions(15_000, 'it'), '$15.000');
  assert.equal(formatMillions(15_000, 'en'), '$15,000');
  assert.equal(formatMillions(150_000, 'it'), '$150.000');
  assert.equal(formatMillions(150_000, 'en'), '$150,000');
  assert.equal(formatMillions(1_000_000, 'it'), '$1 Milione');
  assert.equal(formatMillions(1_000_000, 'en'), '$1 Million');
  assert.equal(formatMillions(1_200_000, 'it'), '$1,2 Milioni');
  assert.equal(formatMillions(1_200_000, 'en'), '$1.2 Million');
  assert.equal(formatMillions(150_000_000, 'it'), '$150 Milioni');
  assert.equal(formatMillions(25_000_000, 'en'), '$25 Million');
});

test('formatDate keeps YYYY-MM-DD in UTC while ISO timestamps match Date objects', () => {
  assert.equal(formatDate('2026-03-04', 'it-IT'), '4 marzo 2026');
  const iso = '2026-03-04T23:40:00Z';
  assert.equal(formatDate(iso, 'it-IT'), formatDate(new Date(iso), 'it-IT'));
  assert.equal(formatDate(iso, 'en-US'), formatDate(new Date(iso), 'en-US'));
});

test('dedupeCast removes null entries even for single-element arrays', () => {
  assert.deepEqual(dedupeCast([null]), []);
  assert.deepEqual(dedupeCast([undefined]), []);
  assert.deepEqual(dedupeCast([null, null]), []);
  assert.deepEqual(dedupeCast([{ id: 1, name: 'A' }]), [{ id: 1, name: 'A' }]);
});

test('mediaCategoryConfig removes redundant key properties and APP_ROUTES.person builds clean path', () => {
  for (const config of [...Object.values(MOVIE_CATEGORY_CONFIG), ...Object.values(SERIES_CATEGORY_CONFIG)]) {
    assert.equal('key' in config, false);
  }
  assert.equal(APP_ROUTES.person(42), '/Cameos/person/42');
  assert.equal(APP_ROUTES.person.length, 1);
});

test('languages.js owns persistence and translations.js fixes auth.loginTitle and detail.million', () => {
  assert.equal(typeof getSavedLanguage, 'function');
  assert.equal(typeof saveLanguage, 'function');
  assert.equal(translate('auth.loginTitle', 'it'), 'Accedi a');
  assert.equal(translate('auth.loginTitle', 'en'), 'Log In to');
  assert.equal(translate('detail.million', 'it'), 'Milione');
  assert.equal(translate('detail.million', 'en'), 'Million');
});

test('consolidated utils: mediaReference metrics/upcoming/key, uniqueStrings and imageUtils empty-path guard', () => {
  assert.equal(mediaKey('movie', '299534'), 'movie:299534');
  assert.equal(mediaKey('episode', 1418, 3, 16), 'episode:1418:3:16');
  assert.deepEqual(normalizeMediaMetrics({ vote_average: 8.5, vote_count: 120, popularity: 42 }), {
    voteAverage: 8.5,
    voteCount: 120,
    popularity: 42
  });
  assert.equal(isMediaUpcoming({ release_date: '2099-01-01', status: 'Planned' }, '2026-12-30'), true);
  assert.deepEqual(uniqueStrings(['u1', 'u2', 'u1']), ['u1', 'u2']);
  assert.deepEqual(uniqueStrings(/** @type {any} */ (null)), []);
  assert.equal(buildTmdbImageUrl('/abc.jpg', 'w500'), 'https://image.tmdb.org/t/p/w500/abc.jpg');
  assert.equal(resolveImageUrl('https://image.tmdb.org/t/p/w500/', 'fallback', 'w1280'), 'https://image.tmdb.org/t/p/w500/');
  assert.equal(buildTmdbSrcSet('https://image.tmdb.org/t/p/w500/'), undefined);
});

test('route IDs and media keys accept only safe decimal integers', () => {
  for (const id of ['1e2', '0x10', '1.0', '+5', '9007199254740993', Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(isValidNumericParam(id), false);
    assert.throws(() => mediaKey('movie', id));
    assert.throws(() => createMediaReference({ mediaType: 'tv', mediaId: id }));
    assert.throws(() => createMediaReference({ mediaType: 'episode', seriesId: 1418, seasonNumber: 0, episodeNumber: id }));
  }
  assert.equal(isValidNumericParam('00550'), true);
  assert.equal(mediaKey('episode', '01418', '0', '01'), 'episode:1418:0:1');
});

test('createMediaReference validates standard media types and numeric IDs strictly while preserving season/episode 0', () => {
  assert.deepEqual(createMediaReference({ mediaType: 'movie', mediaId: 299534 }), {
    targetKey: 'movie:299534',
    id: 'movie:299534',
    mediaType: 'movie',
    mediaId: 299534,
    seasonNumber: null,
    episodeNumber: null
  });
  assert.deepEqual(createMediaReference({ mediaType: 'tv', mediaId: 1418 }), {
    targetKey: 'tv:1418',
    id: 'tv:1418',
    mediaType: 'tv',
    mediaId: 1418,
    seasonNumber: null,
    episodeNumber: null
  });
  assert.deepEqual(createMediaReference({ mediaType: 'season', seriesId: 1418, seasonNumber: 0 }), {
    targetKey: 'season:1418:0',
    id: 'season:1418:0',
    mediaType: 'season',
    mediaId: 1418,
    seasonNumber: 0,
    episodeNumber: null
  });
  assert.deepEqual(createMediaReference({ mediaType: 'episode', seriesId: 1418, seasonNumber: 0, episodeNumber: 0 }), {
    targetKey: 'episode:1418:0:0',
    id: 'episode:1418:0:0',
    mediaType: 'episode',
    mediaId: 1418,
    seasonNumber: 0,
    episodeNumber: 0
  });
  assert.equal(createMediaReference({ mediaType: 'movie', mediaId: '550' }).targetKey, 'movie:550');
  assert.equal(createMediaReference({ mediaType: 'episode', seriesId: '1418', seasonNumber: '0', episodeNumber: '1' }).targetKey, 'episode:1418:0:1');
  assert.equal(createMediaReference(new Movie({ id: 10, title: 'M' })).targetKey, 'movie:10');
  assert.equal(createMediaReference(new Series({ id: 20, name: 'S' })).targetKey, 'tv:20');
  assert.equal(createMediaReference(new Season({ seriesId: 20, seasonNumber: 0 })).targetKey, 'season:20:0');
  assert.equal(createMediaReference(new Episode({ seriesId: 20, seasonNumber: 1, episodeNumber: 2 })).targetKey, 'episode:20:1:2');

  const invalidInputs = [
    null,
    undefined,
    true,
    false,
    550,
    'movie:550',
    { mediaType: 'series', mediaId: 1418 },
    { mediaType: 'unknown', mediaId: 1 },
    { mediaType: 'movie', mediaId: 0 },
    { mediaType: 'movie', mediaId: -5 },
    { mediaType: 'movie', mediaId: 1.5 },
    { mediaType: 'movie', mediaId: null },
    { mediaType: 'movie', mediaId: true },
    { mediaType: 'movie', mediaId: '' },
    { mediaType: 'season', mediaId: 10 },
    { mediaType: 'season', mediaId: 10, seasonNumber: -1 },
    { mediaType: 'episode', mediaId: 10, seasonNumber: 1 }
  ];
  for (const invalid of invalidInputs) {
    assert.throws(() => createMediaReference(/** @type {any} */ (invalid)), /Unsupported|requires|must be/);
  }
});
