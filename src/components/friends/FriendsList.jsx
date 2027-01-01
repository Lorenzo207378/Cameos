import PropTypes from 'prop-types';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { filterAndRankByQuery } from '../../utils/media/search.js';
import FriendCard from './FriendCard.jsx';

// Griglia degli amici con filtro locale e stato vuoto.
export default function FriendsList({
  friends,
  onRemoveFriend,
  searchRoute,
  disabled,
  className = ''
}) {
  const { t } = useTranslation();
  const [filterQuery, setFilterQuery] = useState('');
  const isFiltered = filterQuery.trim().length > 0;
  const filteredFriends = filterAndRankByQuery(
    friends,
    filterQuery,
    (friend) => [friend.username, friend.email]
  );

  return (
    <section className={className || undefined}>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div className="d-flex align-items-center gap-2">
          <h3 className="text-white fw-bold mb-0 friends-section-title">{t('social.friendsTab')}</h3>
          <span className="text-white-50 friends-section-count">({filteredFriends.length})</span>
        </div>

        <div className="friends-filter-box d-flex align-items-center">
          <i className="bi bi-funnel friends-filter-icon flex-shrink-0" aria-hidden="true" />
          <input
            type="search"
            value={filterQuery}
            onChange={(event) => setFilterQuery(event.target.value)}
            placeholder={t('social.filterFriendsPlaceholder')}
            aria-label={t('social.filterFriendsPlaceholder')}
            className="friends-filter-input"
            autoComplete="off"
          />
          {filterQuery && (
            <button
              type="button"
              onClick={() => setFilterQuery('')}
              className="friends-filter-clear"
              aria-label={t('common.close')}
              title={t('common.close')}
            >
              <i className="bi bi-x-lg" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {filteredFriends.length === 0 ? (
        <div className="friends-editorial-empty">
          <div className="friends-empty-emblem d-inline-flex align-items-center justify-content-center mb-3" aria-hidden="true">
            <i className={`bi ${isFiltered ? 'bi-search' : 'bi-camera-reels'}`} />
          </div>
          <h3 className="text-white fw-bold friends-empty-title mb-1">
            {isFiltered ? t('social.noFilteredFriends') : t('social.noFriends')}
          </h3>
          {!isFiltered && (
            <>
              <p className="friends-state-text friends-empty-subtitle mx-auto mb-3">{t('social.noFriendsSub')}</p>
              {searchRoute && (
                <Link
                  to={searchRoute}
                  className="btn btn-outline-success rounded-pill fw-semibold friends-empty-cta"
                >
                  <i className="bi bi-search me-2" aria-hidden="true" />
                  {t('social.focusSearchCta')}
                </Link>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="friends-grid">
          {filteredFriends.map((friend) => (
            <FriendCard
              key={friend.uid}
              uid={friend.uid}
              name={friend.username || friend.email || friend.uid || t('social.friendFallback')}
              photoURL={friend.photoURL}
              subtitle={friend.username ? friend.email : undefined}
              onDismiss={() => onRemoveFriend(friend.uid)}
              disabled={disabled}
              className="w-100"
            />
          ))}
        </div>
      )}
    </section>
  );
}

FriendsList.propTypes = {
  friends: PropTypes.array.isRequired,
  onRemoveFriend: PropTypes.func.isRequired,
  searchRoute: PropTypes.string,
  disabled: PropTypes.bool.isRequired,
  className: PropTypes.string
};
