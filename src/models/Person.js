import { IMAGE_PLACEHOLDERS, normalizeImageUrl, resolveImageUrl } from '../utils/dom/imageUtils.js';

/**
 * Person
 * Domain model representing an actor, creator, or artist.
 */
export class Person {
  /**
   * @param {Object<string, *>} [data={}]
   */
  constructor(data = {}) {
    this.id = data.id ?? null;
    this.name = data.name || '';
    this.alsoKnownAs = data.alsoKnownAs || data.also_known_as || [];
    this.biography = data.biography || '';
    this.birthday = data.birthday || null;
    this.deathday = data.deathday || null;
    this.placeOfBirth = data.placeOfBirth || data.place_of_birth || null;
    this.knownForDepartment = data.knownForDepartment || data.known_for_department || '';
    this.popularity = Number(data.popularity) || 0;
    this.profileUrl = normalizeImageUrl(data.profileUrl, data.profile_path, 'w185');

    this.tvCredits = data.tvCredits || data.tv_credits || null;
    this.movieCredits = data.movieCredits || data.movie_credits || null;
  }

  /**
   * @param {string} [size]
   * @returns {string}
   */
  getProfileUrl(size = undefined) {
    return resolveImageUrl(this.profileUrl, IMAGE_PLACEHOLDERS.PROFILE, size);
  }

  /** @returns {boolean} */
  get isAlive() {
    return this.deathday === null;
  }
}
