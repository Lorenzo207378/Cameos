import PropTypes from 'prop-types';
import { useState } from 'react';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import ClickSpark from '../reactbits/ClickSpark/ClickSpark.jsx';
import SearchBar from '../navbar/SearchBar.jsx';
import FriendAvatar from './FriendAvatar.jsx';
import '../../css/components/navbar.css';

/**
 * SearchUsers
 * Pannello di ricerca utenti e relative azioni social.
 * Condiviso tra colonna destra desktop/tablet di `Friends.jsx` e pagina dedicata `SearchFriends.jsx`.
 * @param {Object} props
 * @param {import('../../viewmodel/social/SocialViewModel.js').SocialViewModelState} props.social
 * @param {(query: string) => void} props.onSearch
 * @param {(uid: string) => void} props.onSend
 * @param {(requestId: string) => void} props.onCancel
 * @param {(uid: string) => void} props.onRemoveFriend
 * @returns {import('react').JSX.Element}
 */
export default function SearchUsers({ social, onSearch, onSend, onCancel, onRemoveFriend }) {
  const { t } = useTranslation();
  const {
    searchResults, isSearching, searchError, searchQuery,
    incomingRequests, outgoingRequests, friendsProfiles, loading
  } = social;
  const [input, setInput] = useState(searchQuery);
  const trimmedQuery = input.trim();
  const showResults = trimmedQuery !== '' && searchQuery === trimmedQuery;

  const handleQueryChange = (value) => {
    setInput(value);
    if (!value.trim()) onSearch('');
  };

  return (
    <aside className="friends-search-panel d-flex flex-column w-100 h-100">
      <div className="friends-search-header d-flex align-items-center gap-2 flex-shrink-0 pb-2 mb-2">
        <i className="bi bi-search text-success" aria-hidden="true" />
        <h2 className="friends-search-title mb-0">{t('social.searchUsersHeading')}</h2>
      </div>

      <div className="friends-search-scroll-list d-flex flex-column">
        <div className="friends-unified-search d-flex flex-column text-white">
          <div className="flex-shrink-0">
            <SearchBar
              value={input}
              onChange={handleQueryChange}
              onSearch={onSearch}
              onClear={() => handleQueryChange('')}
              showFilter={false}
              placeholder={t('social.unifiedSearchPlaceholder')}
              ariaLabel={t('social.unifiedSearchPlaceholder')}
              className="friends-searchbar"
              submitDisabled={!trimmedQuery || (isSearching && showResults)}
            />
          </div>

          {showResults && (
            <div
              className="friends-search-results scrollbar-none"
              role="region"
              aria-label={t('search.title')}
            >
              <span className="friends-discovery-title mb-2">{t('search.title')}</span>

              {isSearching ? (
                <div className="text-white-50 friends-state-text py-1" role="status">
                  <span className="spinner-border spinner-border-sm text-success me-2" aria-hidden="true" />
                  {t('common.loading')}
                </div>
              ) : searchError ? (
                <div className="text-danger friends-state-text py-1" role="alert">
                  <i className="bi bi-exclamation-triangle me-2" aria-hidden="true" />
                  {searchError}
                </div>
              ) : searchResults.length > 0 ? (
                <div className="d-flex flex-column gap-2">
                  {searchResults.map(/** @returns {import('react').JSX.Element} */ (u) => {
                    const isFriend = friendsProfiles.some((f) => f.uid === u.uid);
                    const hasIncoming = !isFriend && incomingRequests.some((req) => req?.fromUid === u.uid);
                    const pendingOutgoing = !isFriend && !hasIncoming
                      ? outgoingRequests.find((req) => req?.toUid === u.uid) || null
                      : null;

                    return (
                      <div
                        key={u.uid}
                        className="friends-search-result-row d-flex align-items-center justify-content-between gap-2 gap-sm-3"
                      >
                        <div className="d-flex align-items-center gap-2 gap-sm-3 text-start text-white flex-grow-1 min-w-0">
                          <FriendAvatar
                            photoURL={u.photoURL}
                            name={u.username || u.email || u.uid}
                            seed={u.uid}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="fw-semibold text-single-line friend-card-name">{u.username || u.uid}</div>
                          </div>
                        </div>

                        {isFriend ? (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => onRemoveFriend(u.uid)}
                            className="btn btn-sm btn-outline-success rounded-pill friend-action-btn text-nowrap"
                          >
                            {t('profile.friendsTab')}
                          </button>
                        ) : hasIncoming ? (
                          <span className="badge rounded-pill friends-incoming-status-badge friend-status-badge text-nowrap">
                            {t('social.incomingRequestBadge')}
                          </span>
                        ) : pendingOutgoing ? (
                          <button
                            type="button"
                            onClick={() => onCancel(pendingOutgoing.id)}
                            disabled={loading}
                            className="btn btn-sm btn-outline-secondary rounded-pill friend-action-btn text-nowrap"
                          >
                            {t('social.cancelRequestBtn')}
                          </button>
                        ) : (
                          <ClickSpark
                            sparkColor="#10b981"
                            sparkSize={10}
                            sparkRadius={20}
                            sparkCount={8}
                            duration={400}
                            className="d-inline-flex w-auto h-auto flex-shrink-0"
                          >
                            <button
                              type="button"
                              disabled={loading}
                              onClick={() => onSend(u.uid)}
                              className="btn btn-sm btn-success rounded-pill fw-semibold text-nowrap friend-action-btn"
                            >
                              <i className="bi bi-person-plus-fill me-1" aria-hidden="true" />
                              {t('social.sendRequestBtn')}
                            </button>
                          </ClickSpark>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-white-50 friends-state-text py-1">{t('common.noResults')}</div>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

SearchUsers.propTypes = {
  social: PropTypes.object.isRequired,
  onSearch: PropTypes.func.isRequired,
  onSend: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  onRemoveFriend: PropTypes.func.isRequired
};
