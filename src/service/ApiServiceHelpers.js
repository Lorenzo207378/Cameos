/// <reference types="vite/client" />
import { IMAGE_PLACEHOLDERS } from '../models/utils/modelUtils.js';
import { DEFAULT_LANGUAGE, normalizeLanguage, resolveLangKey } from '../utils/language/languages.js';

/**
 * @typedef {Object} ApiPage
 * @property {number} page
 * @property {number} total_pages
 * @property {number} total_results
 * @property {Object[]} results
 */

/**
 * ApiServiceHelpers.js
 * Utility di trasporto HTTP e arricchimento immagini per ApiService:
 * - risoluzione token / chiave API v3 TMDB (per evitare preflight CORS OPTIONS);
 * - costruzione URL, lingua normalizzata e chiave di deduplicazione;
 * - limitatore di concorrenza (max 10 richieste simultanee) e clonazione payload;
 * - conversione dei campi `*_path` / `images` di TMDB in URL immagine completi.
 */

const MAX_CONCURRENT_REQUESTS = 10;
const HEX_API_KEY_REGEX = /^[0-9a-f]{32}$/i;

const IMAGE_FIELDS = Object.freeze([
  { pathKey: 'poster_path', targetKey: 'posterUrl', size: 'w500', placeholder: IMAGE_PLACEHOLDERS.POSTER },
  { pathKey: 'backdrop_path', targetKey: 'backdropUrl', size: 'w780', placeholder: IMAGE_PLACEHOLDERS.BACKDROP },
  { pathKey: 'profile_path', targetKey: 'profileUrl', size: 'w185', placeholder: IMAGE_PLACEHOLDERS.PROFILE },
  { pathKey: 'still_path', targetKey: 'stillUrl', size: 'w300', placeholder: IMAGE_PLACEHOLDERS.STILL },
  { pathKey: 'logo_path', targetKey: 'logoUrl', size: 'w185', placeholder: IMAGE_PLACEHOLDERS.POSTER }
]);

/**
 * Estrae la API key v3 (32 caratteri hex) dal claim `aud` di un token JWT TMDB v4.
 * Inviare `?api_key=...` senza header custom rende la GET una "CORS Simple Request",
 * evitando richieste preflight OPTIONS del browser.
 * @param {string} token
 * @returns {string}
 */
function extractApiKeyFromJwt(token) {
  const parts = token.split('.');
  if (parts.length !== 3) return '';

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded));
    if (typeof payload?.aud === 'string' && HEX_API_KEY_REGEX.test(payload.aud)) {
      return payload.aud;
    }
  } catch {
    // Token non JWT o malformato: ricade su autenticazione Bearer standard.
  }

  return '';
}

/**
 * Restituisce una API key v3 valida (direttamente o estratta dal JWT TMDB v4).
 * @param {string|null|undefined} value
 * @returns {string}
 */
export function normalizeOrExtractApiKey(value) {
  if (!value || typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (HEX_API_KEY_REGEX.test(trimmed)) {
    return trimmed;
  }
  return extractApiKeyFromJwt(trimmed);
}

/**
 * Risolve il token TMDB dal valore passato al costruttore, da Vite (`import.meta.env`)
 * oppure dall'ambiente Node (`process.env`) durante i test.
 * @param {string|null} explicitToken
 * @returns {string}
 */
export function resolveApiToken(explicitToken) {
  if (explicitToken) return explicitToken;
  if (import.meta.env?.VITE_TMDB_API_TOKEN) return import.meta.env.VITE_TMDB_API_TOKEN;
  // ** PARAMETRI DI TEST **
  const nodeEnv = /** @type {{ process?: { env?: Record<string, string|undefined> } }} */ (globalThis).process?.env;
  if (nodeEnv?.VITE_TMDB_API_TOKEN) return nodeEnv.VITE_TMDB_API_TOKEN;
  // ** FINE PARAMETRI DI TEST **
  return '';
}

/**
 * Esegue un'operazione asincrona rispettando il tetto di `MAX_CONCURRENT_REQUESTS`.
 * Le richieste eccedenti attendono in coda FIFO e partono appena si libera uno slot.
 * @template T
 * @param {import('./ApiService.js').ApiService} apiService
 * @param {() => Promise<T>} task
 * @returns {Promise<T>}
 */
export function scheduleApiRequest(apiService, task) {
  return new Promise((resolve, reject) => {
    const runTask = async () => {
      apiService._activeRequests += 1;
      try {
        const result = await task();
        resolve(result);
      } catch (error) {
        reject(error);
      } finally {
        apiService._activeRequests -= 1;
        const nextTask = apiService._requestQueue.shift();
        if (nextTask) {
          void nextTask();
        }
      }
    };

    if (apiService._activeRequests < MAX_CONCURRENT_REQUESTS) {
      void runTask();
    } else {
      apiService._requestQueue.push(runTask);
    }
  });
}

/**
 * Costruisce l'URL completo nella lingua richiesta, sceglie l'autenticazione (query key vs Bearer)
 * e genera la chiave univoca per la deduplicazione delle richieste in volo.
 * @param {import('./ApiService.js').ApiService} apiService
 * @param {string} endpoint
 * @param {Record<string, any>} params
 * @param {{ headers?: Record<string, string> }} options
 * @returns {{ formattedEndpoint: string, url: URL, useSimpleCorsQuery: boolean, requestKey: string, language: string }}
 */
export function createApiRequest(apiService, endpoint, params, options) {
  const formattedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = new URL(`${apiService.baseUrl}${formattedEndpoint}`);
  const language = normalizeLanguage(params.language || apiService.defaultLanguage || DEFAULT_LANGUAGE);

  if (language) {
    url.searchParams.append('language', language);
  }

  for (const [key, value] of Object.entries(params)) {
    if (key === 'language') continue;
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.append(key, String(value));
    }
  }

  // ** PARAMETRI DI TEST ** (`options.headers` usato solo nei test; in src/ e' sempre vuoto)
  const hasCustomHeaders = Boolean(options.headers && Object.keys(options.headers).length > 0);
  // ** FINE PARAMETRI DI TEST **
  const resolvedApiKey = apiService.apiKey;
  const useSimpleCorsQuery = Boolean(resolvedApiKey && !hasCustomHeaders);

  if (useSimpleCorsQuery && !url.searchParams.has('api_key')) {
    url.searchParams.append('api_key', resolvedApiKey);
  }

  url.searchParams.sort();
  // ** PARAMETRI DI TEST **
  const headersKey = hasCustomHeaders ? JSON.stringify(options.headers) : '';
  // ** FINE PARAMETRI DI TEST **
  const requestKey = `${url.toString()}|${headersKey}`;

  return { formattedEndpoint, url, useSimpleCorsQuery, requestKey, language };
}

/**
 * Clona una risposta JSON condivisa prima dell'arricchimento immagini o di modifiche del chiamante.
 * @template T
 * @param {T} data
 * @returns {T}
 */
export function cloneApiPayload(data) {
  return structuredClone(data);
}

/**
 * Converte un path relativo TMDB (es. '/abc.jpg') in URL completo con fallback al placeholder.
 * @param {import('./ApiService.js').ApiService} apiService
 * @param {string|null|undefined} path
 * @param {string} [size='w500']
 * @param {string} [placeholder=IMAGE_PLACEHOLDERS.POSTER]
 * @returns {string}
 */
function buildImageUrl(apiService, path, size = 'w500', placeholder = IMAGE_PLACEHOLDERS.POSTER) {
  if (!path) return placeholder;
  if (typeof path === 'string' && path.startsWith('https://')) return path;
  return `${apiService.imageBaseUrl}/${size}${path}`;
}

/**
 * Sceglie il path immagine piu' adatto da una galleria TMDB (`posters`, `backdrops`, `logos`)
 * per la lingua attiva, con fallback al path principale o a una variante senza testo.
 * @param {import('./ApiService.js').ApiService} apiService
 * @param {Array<{ iso_639_1?: string|null, file_path?: string }>} items
 * @param {string|null|undefined} defaultPath
 * @param {string} langKey
 * @param {string} size
 * @param {boolean} preferTextlessFallback
 * @param {string} placeholder
 * @returns {string}
 */
function pickGalleryImageUrl(apiService, items, defaultPath, langKey, size, preferTextlessFallback, placeholder) {
  const list = Array.isArray(items) ? items : [];
  const localizedPath = list.find((img) => img.iso_639_1 === langKey)?.file_path;
  const textlessPath = preferTextlessFallback
    ? list.find((img) => img.iso_639_1 === null)?.file_path
    : null;
  const selectedPath = localizedPath || defaultPath || textlessPath || list[0]?.file_path;
  return buildImageUrl(apiService, selectedPath, size, placeholder);
}

/**
 * Arricchisce ricorsivamente una risposta JSON TMDB convertendo i campi `*_path`
 * e l'eventuale oggetto `images` in URL completi (`posterUrl`, `backdropUrl`, ...).
 * @param {import('./ApiService.js').ApiService} apiService
 * @param {any} data
 * @param {string} [language]
 * @returns {any}
 */
export function enrichWithImageUrls(apiService, data, language = apiService.defaultLanguage) {
  if (!data || typeof data !== 'object') return data;

  const langKey = resolveLangKey(language);

  if (Array.isArray(data)) {
    for (const item of data) {
      enrichWithImageUrls(apiService, item, langKey);
    }
    return data;
  }

  if (data.images && typeof data.images === 'object') {
    const { posters = [], backdrops = [], logos = [] } = data.images;
    data.posterUrl = pickGalleryImageUrl(
      apiService, posters, data.poster_path, langKey, 'w500', false, IMAGE_PLACEHOLDERS.POSTER
    );
    data.backdropUrl = pickGalleryImageUrl(
      apiService, backdrops, data.backdrop_path, langKey, 'w780', true, IMAGE_PLACEHOLDERS.BACKDROP
    );
    if (logos.length > 0 || data.logo_path) {
      data.logoUrl = pickGalleryImageUrl(
        apiService, logos, data.logo_path, langKey, 'w185', false, IMAGE_PLACEHOLDERS.POSTER
      );
    }
    delete data.images;
  }

  for (const field of IMAGE_FIELDS) {
    if (field.pathKey in data && !data[field.targetKey]) {
      data[field.targetKey] = buildImageUrl(apiService, data[field.pathKey], field.size, field.placeholder);
    }
    delete data[field.pathKey];
  }

  for (const value of Object.values(data)) {
    if (value && typeof value === 'object') {
      enrichWithImageUrls(apiService, value, langKey);
    }
  }

  return data;
}
