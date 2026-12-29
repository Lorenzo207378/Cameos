import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import FriendCard from './FriendCard.jsx';

/**
 * FriendsList
 * Griglia responsiva degli amici dell'utente con filtro locale squadrato e stato vuoto dedicato.
 * @param {Object} props
 * @param {Array<import('../../models/User.js').User>} [props.friendsList=[]]
 * @param {string} [props.filterQuery='']
 * @param {(query: string) => void} [props.onFilterChange]
 * @param {(friendUid: string) => (void|Promise<any>)} [props.onRemoveFriend]
 * @param {string} [props.searchRoute]
 * @returns {import('react').JSX.Element}
 */
export default function FriendsList({
  friendsList = [],
  filterQuery = '',
  onFilterChange = undefined,
  onRemoveFriend = undefined,
  searchRoute = undefined
}) {
  const { t } = useTranslation();
  const isFiltered = filterQuery.trim().length > 0;

  return (
    <section>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div className="d-flex align-items-center gap-2">
          <h3 className="text-white fw-bold mb-0 friends-section-title">{t('social.friendsTab')}</h3>
          <span className="text-white-50 friends-section-count">({friendsList.length})</span>
        </div>

        {onFilterChange && (
          <div className="friends-filter-box d-flex align-items-center">
            <i className="bi bi-funnel friends-filter-icon flex-shrink-0" aria-hidden="true" />
            <input
              type="search"
              value={filterQuery}
              onChange={(event) => onFilterChange(event.target.value)}
              placeholder={t('social.filterFriendsPlaceholder')}
              aria-label={t('social.filterFriendsPlaceholder')}
              className="friends-filter-input"
              autoComplete="off"
            />
            {filterQuery && (
              <button
                type="button"
                onClick={() => onFilterChange('')}
                className="friends-filter-clear"
                aria-label={t('common.close')}
                title={t('common.close')}
              >
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {friendsList.length === 0 ? (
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
        <div className="row g-3">
          {friendsList.map(/** @returns {import('react').JSX.Element} */ (f) => {
            const label = f.username || f.email || f.uid || t('social.friendFallback');

            return (
              <div className="col-12 col-md-6 col-xl-4" key={f.uid}>
                <FriendCard
                  uid={f.uid}
                  name={label}
                  photoURL={f.photoURL}
                  subtitle={f.email}
                  onAction={() => onRemoveFriend?.(f.uid)}
                />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

FriendsList.propTypes = {
  friendsList: PropTypes.array,
  filterQuery: PropTypes.string,
  onFilterChange: PropTypes.func,
  onRemoveFriend: PropTypes.func,
  searchRoute: PropTypes.string
};
