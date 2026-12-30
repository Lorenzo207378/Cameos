import { normalizeTimestamp } from '../utils/formatters/itemFormatters.js';

/**
 * FriendRequest
 * Domain model representing a pending friend request stored in the `friend_requests` Firestore collection.
 * Once accepted or rejected by the recipient, the request document is deleted from `friend_requests`.
 */
export class FriendRequest {
  /**
   * @param {Object} [data={}]
   */
  constructor(data = {}) {
    this.id = data.id || null;
    this.fromUid = data.fromUid || null;
    this.toUid = data.toUid || null;
    this.fromUsername = data.fromUsername || null;
    this.fromPhotoURL = data.fromPhotoURL || null;
    this.toUsername = data.toUsername || null;
    this.toPhotoURL = data.toPhotoURL || null;
    this.status = data.status || 'pending';
    this.createdAt = normalizeTimestamp(data.createdAt) || new Date().toISOString();
  }
}
