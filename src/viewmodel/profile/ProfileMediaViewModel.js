import { MediaCatalogViewModel } from '../base/MediaCatalogViewModel.js';
import { movieRepository as defaultMovieRepository } from '../../repository/movies/MovieRepository.js';
import { seriesRepository as defaultSeriesRepository } from '../../repository/series/SeriesRepository.js';
import { normalizeLanguage } from '../../utils/language/languages.js';
import { isNetworkOnline } from '../../utils/network/networkStatus.js';

const MEDIA_REFS_PAGE_SIZE = 20;

/**
 * @typedef {import('../../utils/media/mediaReference.js').MediaReference} MediaReferenceTarget
 * @typedef {import('../base/BaseViewModel.js').BaseViewModelState & {
 *   categoryMedia: Record<string, Array<Object>>,
 *   categoryPagination: Record<string, import('../base/pagination.js').CategoryPaginationState>
 * }} ProfileMediaViewModelState
 */

/**
 * ProfileMediaViewModel
 * Gestisce il caricamento paginato delle card miste del profilo (`Profile` e `ProfileMediaCategory`)
 * usando le sole chiamate leggere di `MovieRepository` e `SeriesRepository` (zero crediti/community).
 */
export class ProfileMediaViewModel extends MediaCatalogViewModel {
  /**
   * @param {{ movies?: import('../../repository/movies/MovieRepository.js').MovieRepository, series?: import('../../repository/series/SeriesRepository.js').SeriesRepository }} [repositories={}]
   * @param {Object} [options={}]
   * @param {string} [options.language='it-IT']
   */
  constructor({ movies = defaultMovieRepository, series = defaultSeriesRepository } = {}, options = {}) {
    super({ categoryMedia: {}, categoryPagination: {} }, options);
    this.movieRepository = movies;
    this.seriesRepository = series;
    /** @type {Map<string, string>} */
    this._loadedRefKeys = new Map();
  }

  /** @override @returns {ProfileMediaViewModelState} */
  get state() {
    return /** @type {ProfileMediaViewModelState} */ (super.state);
  }

  /** @param {MediaReferenceTarget} target @param {string} language @param {boolean} force */
  async _loadMediaSummary(target, language, force) {
    const { mediaType, mediaId, seasonNumber, episodeNumber } = target;
    const base = { language, ...(force ? { force: true } : {}) };
    if (mediaType === 'movie') {
      return this.movieRepository.getMovieDetails({ movieId: mediaId, appendCredits: false, ...base });
    }
    const seriesParams = { seriesId: mediaId, appendAggregateCredits: false, ...base };
    if (mediaType === 'tv') {
      return this.seriesRepository.getSeriesDetails(seriesParams);
    }
    const itemRequest = mediaType === 'episode'
      ? this.seriesRepository.getEpisodeDetails({
        seriesId: mediaId,
        seasonNumber: seasonNumber ?? undefined,
        episodeNumber: episodeNumber ?? undefined,
        appendCredits: false,
        ...base
      })
      : this.seriesRepository.getSeasonDetails({ ...seriesParams, seasonNumber: seasonNumber ?? undefined });
    const [item, series] = await Promise.all([
      itemRequest,
      this.seriesRepository.getSeriesDetails(seriesParams).catch(() => null)
    ]);
    if (!item || !series) return item;
    const artwork = 'stillUrl' in item ? item.stillUrl : item.posterUrl;
    const patch = {
      ...(!item.seriesName && series.name ? { seriesName: series.name } : {}),
      ...(!artwork && series.posterUrl ? { posterUrl: series.posterUrl } : {})
    };
    return Object.keys(patch).length ? { ...item, ...patch } : item;
  }

  /** @param {MediaReferenceTarget} target @param {string} language @param {boolean} force */
  async _resolveMediaRef(target, language, force) {
    let message;
    try {
      const media = await this._loadMediaSummary(target, language, force);
      if (media) return media;
      message = `Dati multimediali non validi per ${target.targetKey}`;
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }
    console.warn(`[${this.constructor.name}] Risoluzione media fallita per ${target.targetKey}:`, message);
    return { ...target, ...(target.mediaType !== 'movie' ? { seriesId: target.mediaId } : {}), resolutionError: message };
  }

  /**
   * Carica una pagina di 20 card miste per `categoryKey` dai riferimenti media standard salvati su Firestore.
   * @param {string} categoryKey
   * @param {Array<MediaReferenceTarget>} [targets=[]]
   * @param {import('../base/pagination.js').PaginationParams} [params={}]
   * @returns {Promise<Array<any>>}
   */
  loadMediaFromRefs = (categoryKey, targets = [], params = {}) => {
    const language = normalizeLanguage(params.language || this.language);
    const forceRemote = Boolean(params.force);
    let shouldRefresh = false;

    if (!params.append) {
      const keysSignature = targets.map((target) => target.targetKey).join('|');
      const current = this.state.categoryPagination[categoryKey];
      const sameSignature = this._loadedRefKeys.get(categoryKey) === keysSignature;

      // Mantiene attiva l'aggiunta in corso al rientro su stesso filtro, lista e lingua.
      if (!forceRemote && sameSignature && current?.loadingMore && current.language === language) {
        return Promise.resolve(this.state.categoryMedia[categoryKey] || []);
      }

      const hasFailedItems = sameSignature && isNetworkOnline()
        && Boolean(this.state.categoryMedia[categoryKey]?.some((item) => item?.resolutionError));
      shouldRefresh = !sameSignature || hasFailedItems;
      this._loadedRefKeys.set(categoryKey, keysSignature);
    }

    return this.loadPagination({
      categoryKey,
      listMapProp: 'categoryMedia',
      fetchPage: async (page) => {
        const start = (page - 1) * MEDIA_REFS_PAGE_SIZE;
        const slice = targets.slice(start, start + MEDIA_REFS_PAGE_SIZE);
        return {
          results: await Promise.all(slice.map((target) => this._resolveMediaRef(target, language, forceRemote))),
          total_pages: Math.max(1, Math.ceil(targets.length / MEDIA_REFS_PAGE_SIZE))
        };
      },
      params: { ...params, language, force: forceRemote || shouldRefresh }
    });
  };
}
