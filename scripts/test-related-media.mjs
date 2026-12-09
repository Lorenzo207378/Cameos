import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiService } from '../src/service/ApiService.js';
import { MovieBackend } from '../src/backend/movies/MovieBackend.js';
import { SeriesBackend } from '../src/backend/series/SeriesBackend.js';
import { MovieRepository } from '../src/repository/movies/MovieRepository.js';
import { SeriesRepository } from '../src/repository/series/SeriesRepository.js';
import { IndexedDBService } from '../src/storage/IndexedDBService.js';
import { Movie } from '../src/models/Movie.js';
import { Series } from '../src/models/Series.js';
import { extractRelatedMedia } from '../src/models/utils/relatedMedia.js';

function makeRawMovie(id, genreIds = [28], extra = {}) {
  return {
    id,
    title: `Movie ${id}`,
    release_date: '2023-05-01',
    vote_average: 7.5,
    genre_ids: genreIds,
    posterUrl: `https://image.tmdb.org/t/p/w500/p${id}.jpg`,
    ...extra
  };
}

function makeRawSeries(id, genreIds = [18], extra = {}) {
  return {
    id,
    name: `Series ${id}`,
    first_air_date: '2023-05-01',
    vote_average: 8.1,
    genre_ids: genreIds,
    posterUrl: `https://image.tmdb.org/t/p/w500/s${id}.jpg`,
    ...extra
  };
}

test('extractRelatedMedia prioritizes shared genres and recommendations over similar, deduplicates and excludes self/video', () => {
  const merged = extractRelatedMedia(
    {
      recommendations: {
        results: [
          makeRawMovie(100, [28, 878]), // current media -> excluded
          makeRawMovie(101, [18]), // recommendation without genre overlap -> after genre matches
          makeRawMovie(102, [28]), // recommendation with 1 shared genre
          makeRawMovie(103, [28, 878]), // recommendation with 2 shared genres -> first
          makeRawMovie(104, [28, 878], { video: true }) // excluded video
        ]
      },
      similar: {
        results: [
          makeRawMovie(102, [28, 878]), // duplicate -> ignored
          makeRawMovie(201, [35]), // similar with 0 shared genres -> dropped when matches exist
          makeRawMovie(202, [28]), // similar with 1 shared genre
          makeRawMovie(203, [28, 878]) // similar with 2 shared genres -> ahead of 202
        ]
      }
    },
    { currentId: 100, genreIds: [28, 878], createModel: (item) => new Movie(item) }
  );

  assert.deepEqual(merged.map((item) => item.id), [103, 102, 203, 202, 101]);
});

test('extractRelatedMedia falls back to similar items when recommendations and genre-matched similar are empty', () => {
  const merged = extractRelatedMedia(
    {
      recommendations: { results: [] },
      similar: { results: [makeRawMovie(21, [35]), makeRawMovie(22, [18])] }
    },
    { currentId: 10, genreIds: [999], createModel: (item) => new Movie(item) }
  );

  assert.deepEqual(merged.map((item) => item.id), [21, 22]);
});

test('Movie and Series models extract single-page relatedMedia without recursion and rehydrate from IndexedDB offline', async () => {
  const api = new ApiService({ apiKey: '0'.repeat(32) });
  /** @type {Array<URL>} */
  const urls = [];
  api._performFetch = async (url) => {
    const parsed = new URL(url);
    urls.push(parsed);
    if (parsed.pathname.endsWith('/movie/500')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 500,
          title: 'Hero Movie',
          status: 'Released',
          runtime: 140,
          genres: [{ id: 28, name: 'Action' }, { id: 878, name: 'Sci-Fi' }],
          recommendations: { results: [makeRawMovie(501, [28, 878]), makeRawMovie(500, [28])] },
          similar: { results: [makeRawMovie(502, [878]), makeRawMovie(503, [35])] }
        })
      };
    }
    if (parsed.pathname.endsWith('/tv/600')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: 600,
          name: 'Hero Series',
          status: 'Ended',
          number_of_seasons: 3,
          genres: [{ id: 18, name: 'Drama' }, { id: 10765, name: 'Sci-Fi & Fantasy' }],
          recommendations: { results: [makeRawSeries(601, [18, 10765])] },
          similar: { results: [makeRawSeries(602, [18]), makeRawSeries(603, [35])] }
        })
      };
    }
    throw new Error(`Unexpected URL: ${parsed.pathname}`);
  };

  const storage = new IndexedDBService();
  const movieRepo = new MovieRepository(new MovieBackend(api), storage);
  const seriesRepo = new SeriesRepository(new SeriesBackend(api), storage);

  const movie = await movieRepo.getMovieDetails({ movieId: 500, language: 'it-IT' });
  assert.equal(urls.length, 1);
  assert.ok(urls[0].searchParams.get('append_to_response')?.includes('recommendations,similar'));
  assert.deepEqual(movie.relatedMedia.map((m) => m.id), [501, 502]);
  assert.ok(movie.relatedMedia[0] instanceof Movie);
  assert.deepEqual(movie.relatedMedia[0].relatedMedia, []);

  // Offline detail cache preserves relatedMedia with 0 extra network calls
  movieRepo.setOnlineOverride(false);
  const offlineMovie = await movieRepo.getMovieDetails({ movieId: 500, language: 'it-IT' });
  assert.deepEqual(offlineMovie.relatedMedia.map((m) => m.id), [501, 502]);
  assert.ok(offlineMovie.relatedMedia[0] instanceof Movie);

  urls.length = 0;
  const series = await seriesRepo.getSeriesDetails({ seriesId: 600, language: 'it-IT' });
  assert.equal(urls.length, 1);
  assert.ok(urls[0].searchParams.get('append_to_response')?.includes('recommendations,similar'));
  assert.deepEqual(series.relatedMedia.map((s) => s.id), [601, 602]);
  assert.ok(series.relatedMedia[0] instanceof Series);
  assert.deepEqual(series.relatedMedia[0].relatedMedia, []);

  seriesRepo.setOnlineOverride(false);
  const offlineSeries = await seriesRepo.getSeriesDetails({ seriesId: 600, language: 'it-IT' });
  assert.deepEqual(offlineSeries.relatedMedia.map((s) => s.id), [601, 602]);
  assert.ok(offlineSeries.relatedMedia[0] instanceof Series);
});
