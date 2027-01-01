export const PREFERENCE_FIELDS = Object.freeze(['watchlist', 'favorites', 'watched']);

/**
 * User
 * Modello di dominio che rappresenta l'utente dell'applicazione.
 */
export class User {
  /**
   * @param {Object} [data={}]
   */
  constructor(data = {}) {
    this.uid = data.uid || null;
    this.email = data.email || null;
    this.username = typeof data.username === 'string' ? data.username.trim() || null : null;
    this.photoURL = data.photoURL || null;
    this.language = data.language || 'it-IT';
    this.friends = Array.isArray(data.friends) ? [...data.friends] : [];
    /** @type {Array<import('../utils/media/mediaReference.js').MediaReference>} */
    this.watchlist = Array.isArray(data.watchlist) ? [...data.watchlist] : [];
    /** @type {Array<import('../utils/media/mediaReference.js').MediaReference>} */
    this.favorites = Array.isArray(data.favorites) ? [...data.favorites] : [];
    /** @type {Array<import('../utils/media/mediaReference.js').MediaReference>} */
    this.watched = Array.isArray(data.watched) ? [...data.watched] : [];
    this.reviews = Array.isArray(data.reviews) ? [...data.reviews] : [];
    this.createdAt = data.createdAt || null;
    this.updatedAt = data.updatedAt || null;
  }
}
