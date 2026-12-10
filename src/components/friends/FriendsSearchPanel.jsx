import { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useNetwork } from '../../contexts/NetworkContext.jsx';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { useSocialViewModel } from '../../viewmodel/index.js';
import SearchUsers from './SearchUsers.jsx';

/**
 * FriendsSearchPanel
 * Pannello laterale fisso dedicato alla ricerca degli utenti nella pagina Amici.
 * @param {Object} [props={}]
 * @param {() => void} [props.onFriendshipAccepted]
 * @returns {import('react').ReactElement}
 */
export default function FriendsSearchPanel({ onFriendshipAccepted = undefined } = {}) {
  const { user, userProfile } = useAuth();
  const { isOffline } = useNetwork();
  const { t, normalizedLang } = useTranslation();
  const socialVm = useSocialViewModel({ language: normalizedLang });
  const {
    loadSocialData,
    searchUsers,
    clearSearch,
    sendFriendRequest,
    rejectFriendRequest,
    removeFriend,
    searchResults,
    isSearching,
    searchError,
    searchQuery: lastSearchQuery,
    outgoingRequests,
    friendsProfiles
  } = socialVm;
  const [searchQuery, setSearchQuery] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  useEffect(() => {
    if (user?.uid && !isOffline) {
      void loadSocialData(user.uid);
    }
  }, [user?.uid, isOffline, loadSocialData]);

  const handleAddFriend = async (targetUid, targetUser) => {
    if (!user?.uid) {
      throw new Error(t('common.error'));
    }

    setActionError('');
    setActionSuccess('');
    try {
      const request = await sendFriendRequest(user.uid, targetUid, {
        fromUsername: userProfile?.username || user.displayName || t('nav.user'),
        fromPhotoURL: userProfile?.photoURL || user.photoURL || null,
        toUsername: targetUser?.username || null
      });
      if (!request) {
        throw new Error(socialVm.viewModel.state.error || t('common.error'));
      }
      if (request.accepted) {
        setActionSuccess(t('social.requestAcceptedAndFriendsMsg'));
        onFriendshipAccepted?.();
      }
    } catch (error) {
      setActionSuccess('');
      setActionError(error?.message || t('common.error'));
      throw error;
    }
  };

  const handleCancelOutgoing = async (requestId) => {
    if (!user?.uid) {
      return;
    }

    setActionError('');
    try {
      const cancelled = await rejectFriendRequest(requestId, user.uid);
      if (!cancelled) {
        throw new Error(socialVm.viewModel.state.error || t('common.error'));
      }
    } catch (error) {
      setActionError(error?.message || t('common.error'));
    }
  };

  const handleRemoveFriend = async (targetUid) => {
    if (!user?.uid) {
      throw new Error(t('common.error'));
    }

    setActionError('');
    try {
      const result = await removeFriend(user.uid, targetUid);
      if (!result) {
        throw new Error(socialVm.viewModel.state.error || t('common.error'));
      }
    } catch (error) {
      setActionError(error?.message || t('common.error'));
      throw error;
    }
  };

  return (
    <aside className="friends-search-panel d-flex flex-column w-100 h-100">
      <div className="friends-search-header d-flex align-items-center gap-2 flex-shrink-0 pb-2 mb-2">
        <i className="bi bi-search text-success" aria-hidden="true" />
        <h2 className="friends-search-title mb-0">{t('social.searchUsersHeading')}</h2>
      </div>

      <div className="friends-search-scroll-list scrollbar-none pe-1">
        {actionError && (
          <div className="alert alert-danger py-2" role="alert">
            {actionError}
          </div>
        )}
        {actionSuccess && (
          <div className="alert alert-success py-2" role="status">
            {actionSuccess}
          </div>
        )}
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
          onAddFriend={handleAddFriend}
          onCancelOutgoing={handleCancelOutgoing}
          onRemoveFriend={handleRemoveFriend}
          friendsList={friendsProfiles}
        />
      </div>
    </aside>
  );
}
