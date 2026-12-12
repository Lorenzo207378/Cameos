import process from 'node:process';
try {
  process.loadEnvFile('.env');
} catch {
  // Ignora se .env non presente
}

import { seriesBackend } from '../src/backend/series/SeriesBackend.js';
import { movieBackend } from '../src/backend/movies/MovieBackend.js';
import { CameoViewModel } from '../src/viewmodel/cameos/CameoViewModel.js';
import { personBackend } from '../src/backend/person/PersonBackend.js';
import { buildPersonFilmography } from '../src/viewmodel/person/personFilmography.js';

function divider(title) {
  console.log('\n' + '='.repeat(70));
  console.log(`[TEST] ${title}`);
  console.log('='.repeat(70));
}

async function main() {
  console.log('--- AVVIO TEST CHIAMATE API TMDB & BACKEND SCOPES (TV + MOVIES) ---');

  // 1. Series Scope
  divider('1. SCOPE SERIES: Upcoming, Trending, Categorie, Search, Dettagli');
  const upcomingSeries = await seriesBackend.getUpcomingSeries({ page: 1 });
  console.log(`Upcoming TV: ${upcomingSeries.results.length} serie. Prima: "${upcomingSeries.results[0]?.name}"`);

  const trendingSeries = await seriesBackend.getTrendingSeries({ timeWindow: 'month', onlyReleased: true });
  console.log(`Trending TV (onlyReleased): ${trendingSeries.results.length} serie. Prima: "${trendingSeries.results[0]?.name}"`);

  const crimeSeries = await seriesBackend.getSeriesByCategory('crime', { page: 1 });
  console.log(`Category Crime TV: ${crimeSeries.results.length} serie. Prima: "${crimeSeries.results[0]?.name}"`);

  const comedyByGenre = await seriesBackend.searchSeries({ searchBy: 'genre', genreId: 35, page: 1 });
  console.log(`Genre Comedy TV: ${comedyByGenre.results.length} serie. Prima: "${comedyByGenre.results[0]?.name}"`);

  const search = await seriesBackend.searchSeries({ query: 'The Big Bang Theory' });
  const tbbt = search.results[0];
  console.log(`Search TV: Trovata "${tbbt?.name}" (ID: ${tbbt?.id})`);

  // 2. Movie Scope: Trending, Search, Details
  divider('2. SCOPE MOVIES: Trending, Search, Dettagli Film');
  const trendingMovies = await movieBackend.getTrendingMovies({ page: 1 });
  console.log(`Trending Film: ${trendingMovies.results.length} film. Primo: "${trendingMovies.results[0]?.title}"`);

  const searchMovie = await movieBackend.searchMovies({ query: 'Avengers: Endgame' });
  const endgame = searchMovie.results[0];
  console.log(`Search Film: Trovato "${endgame?.title}" (ID: ${endgame?.id})`);

  const movieDetails = await movieBackend.getMovieDetails({ movieId: endgame.id });
  console.log(`Dettagli Film "${movieDetails.title}": durata ${movieDetails.runtime} min, cast: ${movieDetails.credits?.cast?.length} attori.`);

  // 3. Cameo Scope in Movies (derivazione sincrona dal modello gia' caricato)
  divider('3. SCOPE CAMEOS IN FILM: Rilevamento Camei nei Film');
  const cameoVm = new CameoViewModel();
  const movieCameos = cameoVm.extractMovieCameos(movieDetails, { minPopularity: 4, excludeMainCast: false });
  console.log(`Camei rilevati in "${endgame.title}": ${movieCameos.length}. Esempi:`, movieCameos.slice(0, 4).map(c => ({
    nome: c.name,
    personaggio: c.character,
    badge: c.cameoBadge,
    order: c.order
  })));

  // 4. Cameo Scope in TV (derivazione guest stars in CameoViewModel.extractEpisodeCameos)
  divider('4. SCOPE CAMEOS IN TV: Stan Lee in The Big Bang Theory');
  const episodeDetails = await seriesBackend.getEpisodeDetails({ seriesId: tbbt.id, seasonNumber: 3, episodeNumber: 16 });
  const episodeCameos = cameoVm.extractEpisodeCameos(episodeDetails);
  console.log(`Camei rilevati in S03E16:`, episodeCameos.map((c) => ({
    nome: c.name,
    personaggio: c.character,
    badge: c.cameoBadge
  })));

  // 5. Person Scope: Stan Lee con TV e Film
  divider('5. SCOPE PERSON: Stan Lee (Filmografia Completa TV + Film)');
  const profile = await personBackend.getPersonProfile({ personId: 7624 });
  const filmography = buildPersonFilmography(profile);
  console.log(`Filmografia totale Stan Lee: ${filmography.cast.length} crediti recitativi.`);

  const careerCameosStan = cameoVm.extractActorCameos(profile);
  console.log(`Camei di carriera di Stan Lee (Opzione 1A): ${careerCameosStan.length} titoli. Primi 4:`, careerCameosStan.slice(0, 4).map(m => ({
    titolo: m.title,
    ruolo: m.character,
    badge: m.cameoBadge
  })));

  divider('TEST TV E FILM COMPLETATI CON SUCCESSO');
}

main().catch((err) => {
  console.error('Errore durante i test:', err);
  process.exit(1);
});
