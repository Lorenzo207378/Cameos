/// <reference types="vite/client" />
import { DEFAULT_LANGUAGE, resolveLangKey } from '../utils/language/languages.js';
import {
  cloneApiPayload,
  createApiRequest,
  enrichWithImageUrls,
  normalizeOrExtractApiKey,
  resolveApiToken,
  scheduleApiRequest
} from './ApiServiceHelpers.js';

/**
 * ApiService.js
 * Client HTTP centralizzato per le API TMDB v3.
 * Ogni richiesta viene inviata una sola volta nella lingua selezionata dall'utente,
 * con autenticazione CORS-simple/Bearer, deduplicazione in-flight e retry temporaneo.
 */

const DEFAULT_BASE_URL = 'https://api.themoviedb.org/3';
const DEFAULT_IMAGE_BASE_URL = 'https://image.tmdb.org/t/p';
const DAY_IN_MS = 24 * 60 * 60 * 1000;

/**
 * Attende un breve intervallo prima di un retry HTTP.
 * @param {number} ms
 * @returns {Promise<void>}
 */
function wait(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Restituisce una data in formato ISO `YYYY-MM-DD` (oggi o `daysAgo` giorni fa).
 * @param {number} [daysAgo=0]
 * @returns {string}
 */
function formatIsoDate(daysAgo = 0) {
  return new Date(Date.now() - daysAgo * DAY_IN_MS).toISOString().slice(0, 10);
}

/**
 * Costruisce il parametro `include_video_language` dando priorita' alla lingua richiesta
 * con fallback inglese/neutro nella stessa chiamata dettaglio.
 * @param {string} langKey
 * @returns {string}
 */
function buildVideoLanguages(langKey) {
  return langKey === 'en' ? 'en,null' : `${langKey},en,null`;
}

export class ApiService {
  /**
   * @param {Object} [options={}]
   * @param {string} [options.baseUrl]
   * @param {string} [options.imageBaseUrl]
   * @param {string|null} [options.token=null]
   * @param {string|null} [options.apiKey=null]
   * @param {string} [options.defaultLanguage='it-IT']
   */
  constructor({
    baseUrl = DEFAULT_BASE_URL,
    imageBaseUrl = DEFAULT_IMAGE_BASE_URL,
    token = null,
    apiKey = null,
    defaultLanguage = DEFAULT_LANGUAGE
  } = {}) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.imageBaseUrl = imageBaseUrl.replace(/\/+$/, '');
    this.defaultLanguage = defaultLanguage;
    this._token = token;
    this._apiKey = apiKey;
    this._inflightRequests = new Map();
    this._activeRequests = 0;
    this._requestQueue = [];
  }

  /**
   * Risolve il token Bearer TMDB dall'istanza o dalle variabili di ambiente.
   * @returns {string}
   */
  get token() {
    return resolveApiToken(this._token);
  }

  /**
   * Risolve la API key v3 (esplicita o estratta dal token JWT v4).
   * @returns {string}
   */
  get apiKey() {
    return normalizeOrExtractApiKey(this._apiKey) || normalizeOrExtractApiKey(this.token);
  }

  /**
   * Esegue una singola GET scegliendo tra query `api_key` (CORS semplice) o header `Bearer`.
   * @param {URL} url
   * @param {{ headers?: Record<string, string> }} options
   * @param {boolean} useSimpleCorsQuery
   * @param {boolean} [forceBearer=false]
   * @returns {Promise<Response>}
   */
  _performFetch(url, options, useSimpleCorsQuery, forceBearer = false) {
    if (useSimpleCorsQuery && !forceBearer) {
      return fetch(url.toString(), { method: 'GET' });
    }

    const requestUrl = new URL(url.toString());
    if (forceBearer) {
      requestUrl.searchParams.delete('api_key');
    }

    return fetch(requestUrl.toString(), {
      method: 'GET',
      headers: {
        accept: 'application/json',
        Authorization: `Bearer ${this.token}`,
        ...(options.headers || {})
      }
    });
  }

  /**
   * Invia la richiesta HTTP, gestisce un retry su errore di rete o 429/5xx,
   * verifica esplicitamente `response.ok` e legge il body JSON.
   * @param {URL} url
   * @param {string} formattedEndpoint
   * @param {{ headers?: Record<string, string> }} options
   * @param {boolean} useSimpleCorsQuery
   * @returns {Promise<any>}
   */
  async _fetchJson(url, formattedEndpoint, options, useSimpleCorsQuery) {
    let response;

    try {
      response = await this._performFetch(url, options, useSimpleCorsQuery, false);
    } catch (firstNetworkError) {
      await wait(200);
      const shouldFallbackToBearer = Boolean(useSimpleCorsQuery && this.token);
      try {
        response = await this._performFetch(url, options, useSimpleCorsQuery, shouldFallbackToBearer);
      } catch {
        throw firstNetworkError;
      }
    }

    if (response.status === 429 || response.status >= 500) {
      await wait(300);
      response = await this._performFetch(url, options, useSimpleCorsQuery, false);
    }

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(
        `TMDB API Error [${response.status} ${response.statusText}] at ${formattedEndpoint}: ${errorText}`
      );
    }

    return await response.json();
  }

  /**
   * Richiesta GET base nella lingua attiva, con deduplicazione in-flight,
   * limitazione concorrenza e arricchimento degli URL immagine.
   * @param {string} endpoint - Percorso API (es. '/discover/tv')
   * @param {Record<string, any>} [params={}] - Parametri query
   * @param {{ headers?: Record<string, string> }} [options={}] - Opzioni richiesta
   * @returns {Promise<any>}
   */
  async fetch(endpoint, params = {}, options = {}) {
    const { formattedEndpoint, url, useSimpleCorsQuery, requestKey, language } = createApiRequest(
      this,
      endpoint,
      params,
      options
    );

    let inflightPromise = this._inflightRequests.get(requestKey);
    if (!inflightPromise) {
      inflightPromise = scheduleApiRequest(this, () =>
        this._fetchJson(url, formattedEndpoint, options, useSimpleCorsQuery)
      );
      this._inflightRequests.set(requestKey, inflightPromise);

      // Rimuove sempre la richiesta dalla mappa al termine (successo o errore).
      inflightPromise.finally(() => {
        this._inflightRequests.delete(requestKey);
      }).catch(() => {});
    }

    const rawData = await inflightPromise;
    const data = cloneApiPayload(rawData);
    enrichWithImageUrls(this, data, language);
    return data;
  }

  /**
   * Helper condiviso per i dettagli (film, serie, stagione):
   * aggiunge `images` e i filtri lingua per immagini/video nella stessa unica chiamata GET.
   * @param {string} endpoint
   * @param {string} defaultAppend
   * @param {Record<string, any>} [params={}]
   * @returns {Promise<any>}
   */
  _fetchDetail(endpoint, defaultAppend, params = {}) {
    const langKey = resolveLangKey(params.language || this.defaultLanguage);
    const requestedAppend = params.append_to_response ?? defaultAppend ?? '';
    const appendParts = requestedAppend.split(',').filter(Boolean);

    if (!appendParts.includes('images')) {
      appendParts.push('images');
    }

    /** @type {Record<string, any>} */
    const query = {
      include_image_language: `${langKey},null`,
      ...params,
      append_to_response: appendParts.join(',')
    };

    if (appendParts.includes('videos') && !query.include_video_language) {
      query.include_video_language = buildVideoLanguages(langKey);
    }

    return this.fetch(endpoint, query);
  }

  /**
   * Helper condiviso per film o serie in uscita (`dateField >= oggi`).
   * @param {'/discover/movie'|'/discover/tv'} endpoint
   * @param {string} dateField
   * @param {Record<string, any>} [params={}]
   * @returns {Promise<import('./ApiServiceHelpers.js').ApiPage>}
   */
  _getUpcoming(endpoint, dateField, params = {}) {
    return this.fetch(endpoint, {
      sort_by: 'popularity.desc',
      [dateField]: formatIsoDate(0),
      ...params
    });
  }

  /**
   * Helper condiviso per trending giornaliero/settimanale o ultimi 30 giorni (`month`).
   * @param {'movie'|'tv'} mediaType
   * @param {string} dateField
   * @param {string} timeWindow
   * @param {Record<string, any>} [params={}]
   * @returns {Promise<import('./ApiServiceHelpers.js').ApiPage>}
   */
  _getTrending(mediaType, dateField, timeWindow, params = {}) {
    if (timeWindow === 'month') {
      return this.fetch(`/discover/${mediaType}`, {
        sort_by: 'popularity.desc',
        [`${dateField}.gte`]: formatIsoDate(30),
        [`${dateField}.lte`]: formatIsoDate(0),
        ...params
      });
    }
    return this.fetch(`/trending/${mediaType}/${timeWindow}`, params);
  }

  /** @returns {Promise<import('./ApiServiceHelpers.js').ApiPage>} */
  discoverTv(params = {}) {
    return this.fetch('/discover/tv', params);
  }

  /** @returns {Promise<import('./ApiServiceHelpers.js').ApiPage>} */
  discoverMovie(params = {}) {
    return this.fetch('/discover/movie', params);
  }

  /** @returns {Promise<import('./ApiServiceHelpers.js').ApiPage>} */
  getUpcomingSeries(params = {}) {
    return this._getUpcoming('/discover/tv', 'first_air_date.gte', params);
  }

  /** @returns {Promise<import('./ApiServiceHelpers.js').ApiPage>} */
  getUpcomingMovies(params = {}) {
    return this._getUpcoming('/discover/movie', 'primary_release_date.gte', params);
  }

  /** @returns {Promise<import('./ApiServiceHelpers.js').ApiPage>} */
  getTrendingTv(timeWindow = 'month', params = {}) {
    return this._getTrending('tv', 'first_air_date', timeWindow, params);
  }

  /** @returns {Promise<import('./ApiServiceHelpers.js').ApiPage>} */
  getTrendingMovies(timeWindow = 'month', params = {}) {
    return this._getTrending('movie', 'primary_release_date', timeWindow, params);
  }

  /** @returns {Promise<import('./ApiServiceHelpers.js').ApiPage>} */
  searchTv(params = {}) {
    return this.fetch('/search/tv', params);
  }

  /** @returns {Promise<import('./ApiServiceHelpers.js').ApiPage>} */
  searchMovie(params = {}) {
    return this.fetch('/search/movie', params);
  }

  /**
   * @param {Record<string, any>} [params={}]
   * @returns {Promise<import('./ApiServiceHelpers.js').ApiPage>}
   */
  searchSeriesByGenre(params = {}) {
    const { genreId = undefined, ...rest } = params;
    return this.discoverTv({ ...rest, with_genres: genreId });
  }

  /**
   * @param {Record<string, any>} [params={}]
   * @returns {Promise<import('./ApiServiceHelpers.js').ApiPage>}
   */
  searchMoviesByGenre(params = {}) {
    const { genreId = undefined, ...rest } = params;
    return this.discoverMovie({ ...rest, with_genres: genreId });
  }

  /** Cerca persone per nome mantenendo i nomi originali e l'ordine di rilevanza TMDB. */
  searchPeople(params = {}) {
    return this.fetch('/search/person', params);
  }

  /** Recupera l'elenco localizzato dei generi per film o serie TV. */
  getGenres(mediaType, params = {}) {
    return this.fetch(`/genre/${mediaType}/list`, params);
  }

  /**
   * GET /tv/{series_id} (lightweight summary without append_to_response)
   * @param {number|string} seriesId
   * @param {Record<string, any>} [params={}]
   * @returns {Promise<any>}
   */
  getTvSeriesSummary(seriesId, params = {}) {
    return this.fetch(`/tv/${seriesId}`, params);
  }

  /**
   * GET /tv/{series_id}
   * @param {number|string} seriesId
   * @param {Record<string, any>} [params={}]
   * @returns {Promise<any>}
   */
  getTvSeriesDetails(seriesId, params = {}) {
    return this._fetchDetail(`/tv/${seriesId}`, 'aggregate_credits,watch/providers,videos,recommendations,similar', params);
  }

  /**
   * GET /movie/{movie_id}
   * @param {number|string} movieId
   * @param {Record<string, any>} [params={}]
   * @returns {Promise<any>}
   */
  getMovieDetails(movieId, params = {}) {
    return this._fetchDetail(`/movie/${movieId}`, 'credits,watch/providers,videos,recommendations,similar', params);
  }

  /**
   * GET /tv/{series_id}/season/{season_number}
   * @param {number|string} seriesId
   * @param {number|string} seasonNumber
   * @param {Record<string, any>} [params={}]
   * @returns {Promise<any>}
   */
  getSeasonDetails(seriesId, seasonNumber, params = {}) {
    return this._fetchDetail(`/tv/${seriesId}/season/${seasonNumber}`, 'aggregate_credits,videos', params);
  }

  /**
   * GET /tv/{series_id}/season/{season_number}/episode/{episode_number}
   * @param {number|string} seriesId
   * @param {number|string} seasonNumber
   * @param {number|string} episodeNumber
   * @param {Record<string, any>} [params={}]
   * @returns {Promise<any>}
   */
  getEpisodeDetails(seriesId, seasonNumber, episodeNumber, params = {}) {
    const endpoint = `/tv/${seriesId}/season/${seasonNumber}/episode/${episodeNumber}`;
    const langKey = resolveLangKey(params.language || this.defaultLanguage);
    const appendValue = params.append_to_response === undefined ? 'videos' : params.append_to_response;
    /** @type {Record<string, any>} */
    const query = {
      ...params,
      append_to_response: appendValue
    };

    if (String(appendValue).split(',').includes('videos') && !query.include_video_language) {
      query.include_video_language = buildVideoLanguages(langKey);
    }

    return this.fetch(endpoint, query);
  }

  /**
   * GET /person/{person_id}
   * @param {number|string} personId
   * @param {Record<string, any>} [params={}]
   * @returns {Promise<any>}
   */
  getPersonDetails(personId, params = {}) {
    return this.fetch(`/person/${personId}`, params);
  }
}

export const apiService = new ApiService();
