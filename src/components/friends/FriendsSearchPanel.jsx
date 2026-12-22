import PropTypes from 'prop-types';
import { useState } from 'react';
import { useNetwork } from '../../contexts/NetworkContext.jsx';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { useSocialViewModel } from '../../viewmodel/useViewModel.js';
import SearchUsers from './SearchUsers.jsx';

/**
 * FriendsSearchPanel
 * Pannello laterale fisso dedicato alla ricerca degli utenti nella pagina Amici.
 * @param {Object} [props={}]
 * @param {(targetUid: string, targetUser?: import('../../models/User.js').User) => Promise<any>} [props.onAddFriend]
 * @param {(requestId: string) => (void|Promise<any>)} [props.onCancelOutgoing]
 * @param {(targetUid: string) => (void|Promise<any>)} [props.onRemoveFriend]
 * @returns {import('react').ReactElement}
 */
export default function FriendsSearchPanel({
  onAddFriend = undefined,
  onCancelOutgoing = undefined,
  onRemoveFriend = undefined
} = {}) {
  const { isOffline } = useNetwork();
  const { t, normalizedLang } = useTranslation();
  const {
    searchUsers,
    clearSearch,
    searchResults,
    isSearching,
    searchError,
    searchQuery: lastSearchQuery,
    outgoingRequests,
    friendsProfiles
  } = useSocialViewModel({ language: normalizedLang });
  const [searchQuery, setSearchQuery] = useState('');

  return (
    <aside className="friends-search-panel d-flex flex-column w-100 h-100">
      <div className="friends-search-header d-flex align-items-center gap-2 flex-shrink-0 pb-2 mb-2">
        <i className="bi bi-search text-success" aria-hidden="true" />
        <h2 className="friends-search-title mb-0">{t('social.searchUsersHeading')}</h2>
      </div>

      <div className="friends-search-scroll-list d-flex flex-column">
        <SearchUsers
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          searchResults={searchResults}
          isSearching={isSearching}
          searchError={isOffline ? t('social.offlineNotice') : searchError}
          lastSearchQuery={lastSearchQuery}
          onSearchUsers={searchUsers}
          onClearSearch={clearSearch}
          outgoingRequests={outgoingRequests}
          onAddFriend={onAddFriend}
          onCancelOutgoing={onCancelOutgoing}
          onRemoveFriend={onRemoveFriend}
          friendsList={friendsProfiles}
        />
      </div>
    </aside>
  );
}

FriendsSearchPanel.propTypes = {
  onAddFriend: PropTypes.func,
  onCancelOutgoing: PropTypes.func,
  onRemoveFriend: PropTypes.func
};
