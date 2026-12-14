import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiService } from '../src/service/ApiService.js';
import { MovieBackend } from '../src/backend/movies/MovieBackend.js';
import { SeriesBackend } from '../src/backend/series/SeriesBackend.js';
import { MovieRepository } from '../src/repository/movies/MovieRepository.js';
import { SeriesRepository } from '../src/repository/series/SeriesRepository.js';
import { MovieViewModel } from '../src/viewmodel/movies/MovieViewModel.js';
import { SeriesViewModel } from '../src/viewmodel/series/SeriesViewModel.js';
import { IndexedDBService } from '../src/storage/IndexedDBService.js';
import { Movie } from '../src/models/Movie.js';
import { Series } from '../src/models/Series.js';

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

test('MovieViewModel.getRelatedMovies preserves TMDB order (recommendations then similar), deduplicates and excludes self/excluded media', () => {
  const vm = new MovieViewModel(/** @type {any} */ ({}));
  assert.deepEqual(vm.getRelatedMovies(null), []);

  const movie = new Movie({
    id: 100,
    title: 'Current Movie',
    genres: [{ id: 28, name: 'Action' }, { id: 878, name: 'Sci-Fi' }],
    recommendations: {
      results: [
        makeRawMovie(100, [28, 878]), // current media -> excluded
        makeRawMovie(101, [18]), // kept in original TMDB order
        makeRawMovie(102, [28]),
        makeRawMovie(104, [28, 878], { video: true }), // excluded video
        makeRawMovie(105, [99]) // excluded documentary
      ]
    },
    similar: {
      results: [
        makeRawMovie(102, [28, 878]), // duplicate -> ignored
        makeRawMovie(201, [35]), // kept in original TMDB order after recommendations
        makeRawMovie(202, [28])
      ]
    }
  });

  const related = vm.getRelatedMovies(movie);
  assert.deepEqual(related.map((item) => item.id), [101, 102, 201, 202]);
  assert.ok(related.every((item) => item instanceof Movie));
  assert.deepEqual(related[0].recommendations, []);
  assert.deepEqual(related[0].similar, []);
});

test('Movie and Series ViewModels derive related media from single-page detail payload and offline IndexedDB cache', async () => {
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
          similar: { results: [makeRawMovie(501, [28]), makeRawMovie(502, [878]), makeRawMovie(503, [35])] }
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
          similar: { results: [makeRawSeries(601, [18]), makeRawSeries(602, [18]), makeRawSeries(603, [10767])] }
        })
      };
    }
    throw new Error(`Unexpected URL: ${parsed.pathname}`);
  };

  const storage = new IndexedDBService();
  const movieRepo = new MovieRepository(new MovieBackend(api), storage);
  const seriesRepo = new SeriesRepository(new SeriesBackend(api), storage);
  const movieVm = new MovieViewModel(movieRepo);
  const seriesVm = new SeriesViewModel(seriesRepo);

  const movie = await movieRepo.getMovieDetails({ movieId: 500, language: 'it-IT' });
  assert.equal(urls.length, 1);
  assert.ok(urls[0].searchParams.get('append_to_response')?.includes('recommendations,similar'));
  const relatedMovies = movieVm.getRelatedMovies(movie);
  assert.deepEqual(relatedMovies.map((m) => m.id), [501, 502, 503]);
  assert.ok(relatedMovies[0] instanceof Movie);

  // Offline detail cache preserves recommendations/similar with 0 extra network calls
  movieRepo.setOnlineOverride(false);
  const offlineMovie = await movieRepo.getMovieDetails({ movieId: 500, language: 'it-IT' });
  assert.deepEqual(movieVm.getRelatedMovies(offlineMovie).map((m) => m.id), [501, 502, 503]);

  urls.length = 0;
  const series = await seriesRepo.getSeriesDetails({ seriesId: 600, language: 'it-IT' });
  assert.equal(urls.length, 1);
  assert.ok(urls[0].searchParams.get('append_to_response')?.includes('recommendations,similar'));
  const relatedSeries = seriesVm.getRelatedSeries(series);
  assert.deepEqual(relatedSeries.map((s) => s.id), [601, 602]);
  assert.ok(relatedSeries[0] instanceof Series);

  seriesRepo.setOnlineOverride(false);
  const offlineSeries = await seriesRepo.getSeriesDetails({ seriesId: 600, language: 'it-IT' });
  assert.deepEqual(seriesVm.getRelatedSeries(offlineSeries).map((s) => s.id), [601, 602]);
});
