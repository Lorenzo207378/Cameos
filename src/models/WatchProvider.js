/**
 * WatchProvider
 * Domain model representing a streaming/watch provider (e.g. Netflix, Prime Video, Apple TV).
 * Encapsulates provider identification, name normalization, exclusion rules, and logo resolution.
 */
export class WatchProvider {
  /**
   * @param {Object} [data={}]
   * @param {number|string|null} [data.provider_id]
   * @param {number|string|null} [data.providerId]
   * @param {number|string|null} [data.id]
   * @param {string|null} [data.provider_name]
   * @param {string|null} [data.providerName]
   * @param {string|null} [data.name]
   * @param {string|null} [data.logo_path]
   * @param {string|null} [data.logoPath]
   * @param {string|null} [data.logoUrl]
   * @param {string|null} [data.category]
   */
  constructor(data = {}) {
    this.providerId = data.provider_id ?? data.providerId ?? data.id ?? null;
    this.providerName = data.provider_name ?? data.providerName ?? data.name ?? '';
    this.logoPath = data.logo_path ?? data.logoPath ?? null;
    this.logoUrl = typeof data.logoUrl === 'string' ? data.logoUrl : null;
    this.category = data.category ?? null;
  }

  /**
   * Resolves the visual display name for a provider (e.g. "Amazon Video" -> "Amazon Video Store").
   * @returns {string}
   */
  get displayName() {
    const name = this.providerName;
    if (!name) return '';
    if (/^amazon\s+video$/i.test(name.trim())) {
      return 'Amazon Video Store';
    }
    return name;
  }

  /**
   * Resolves the logo URL for a streaming provider item.
   * @returns {string|null}
   */
  getLogoUrl() {
    if (this.logoUrl) return this.logoUrl;
    if (this.logoPath) {
      return this.logoPath.startsWith('http')
        ? this.logoPath
        : `https://image.tmdb.org/t/p/w185${this.logoPath}`;
    }
    return null;
  }

  /**
   * Checks whether a provider entry should be excluded (e.g. Amazon "with Ads", HBO Max Amazon Channel).
   * @returns {boolean}
   */
  get isExcluded() {
    const name = this.providerName;
    if (!name) return false;
    const isAmazonWithAdsTier = /amazon|prime/i.test(name) && /with\s+ads|con\s+pubblicit/i.test(name);
    const isHboAmazonChannel = /hbo.*amazon\s+channel/i.test(name);
    return isAmazonWithAdsTier || isHboAmazonChannel;
  }

  /**
   * Normalize raw TMDB watch provider payloads (or rehydrate cached groups) into pure category groups.
   * @param {Array<{ key?: string, items?: Array<Object> }>|Record<string, any>|null|undefined} watchProviders
   * @returns {Array<{ key: string, items: Array<WatchProvider> }>}
   */
  static fromPayload(watchProviders) {
    if (!watchProviders) return [];
    if (Array.isArray(watchProviders)) {
      return watchProviders
        .filter((group) => group?.key && Array.isArray(group.items))
        .map((group) => ({
          key: String(group.key),
          items: group.items.map((item) => (item instanceof WatchProvider ? item : new WatchProvider(item)))
        }));
    }

    const raw = watchProviders.IT || watchProviders;
    const dedupe = (list) => [...new Map(list.map((item) => [item.providerId, item])).values()];
    const pick = (...categories) => dedupe(
      categories.flatMap((category) => (Array.isArray(raw[category]) ? raw[category] : [])
        .map((item) => (item instanceof WatchProvider ? item : new WatchProvider({ ...item, category: item?.category || category })))
        .filter((provider) => !provider.isExcluded))
    );

    return [
      { key: 'subscription', items: pick('flatrate') },
      { key: 'freeStream', items: pick('free', 'ads') },
      { key: 'rent', items: pick('rent') },
      { key: 'buy', items: pick('buy') }
    ].filter((group) => group.items.length > 0);
  }
}
