import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Link, useOutlet } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useDevice } from '../contexts/DeviceContext.jsx';
import { useNetwork } from '../contexts/NetworkContext.jsx';
import { useTranslation } from '../contexts/LanguageContext.jsx';
import { useSocialViewModel } from '../viewmodel/useViewModel.js';
import { useElementOuterHeight, useGoBack } from '../utils/dom/domUtils.js';
import { APP_ROUTES } from '../utils/appRoutes.js';
import SpotlightCard from '../components/reactbits/SpotlightCard.jsx';
import LoadingScreen from '../components/LoadingScreen.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import SearchUsers from '../components/friends/SearchUsers.jsx';
import FriendsList from '../components/friends/FriendsList.jsx';
import FriendRequestList from '../components/friends/FriendRequestList.jsx';
import '../css/common/text.css';
import '../css/common/elements.css';
import '../css/common/carouselControls.css';
import '../css/pages/friends.css';

export default function Friends() {
  const { user, loading: authLoading } = useAuth();
  const { t } = useTranslation();

  if (authLoading) {
    return <LoadingScreen />;
  }

  if (!user) {
    return (
      <div className="friends-page d-flex justify-content-center align-items-center flex-grow-1">
        <SpotlightCard
          spotlightColor="rgba(16, 185, 129, 0.22)"
          spotlightSize={260}
          intensity={0.2}
          borderGlow={0.65}
          className="friends-guest-card glass-card card-border-primary text-center"
        >
          <div className="card border-0 bg-transparent text-white">
            <div className="card-body p-0">
              <i className="bi bi-people-fill text-success d-block friends-guest-icon" aria-hidden="true" />
              <h1 className="card-title h5 fw-bold friends-guest-title mb-2">{t('nav.friends')}</h1>
              <p className="card-text text-white-50 friends-guest-text">{t('profile.notLoggedInText')}</p>
              <Link to={APP_ROUTES.login} className="btn btn-success rounded-pill fw-semibold friends-guest-btn">
                {t('nav.login')}
              </Link>
            </div>
          </div>
        </SpotlightCard>
      </div>
    );
  }

  return <FriendsContent key={user.uid} uid={user.uid} />;
}

/** @param {{uid: string}} props */
function FriendsContent({ uid }) {
  const { syncProfileFriends } = useAuth();
  const { isMobile } = useDevice();
  const { isOffline } = useNetwork();
  const { t, formatTranslation } = useTranslation();
  const goBack = useGoBack(APP_ROUTES.profile);
  const navbarOffset = useElementOuterHeight('.navbar-top-bar', !isMobile);
  const {
    state: social,
    loadSocialData,
    searchUsers,
    sendFriendRequest,
    acceptFriendRequest,
    rejectFriendRequest,
    removeFriend,
    clearError
  } = useSocialViewModel();
  const { activeUid, friendsProfiles, incomingRequests, outgoingRequests, loading, error } = social;
  const [activeTab, setActiveTab] = useState('friends');
  const [feedback, setFeedback] = useState(/** @type {{message: string, variant: string}|null} */ (null));
  const [pendingConfirm, setPendingConfirm] = useState(
    /** @type {{ type: 'removeFriend', uid: string, name: string } | { type: 'cancelRequest', id: string } | null} */ (null)
  );

  if (isOffline && pendingConfirm) {
    setPendingConfirm(null);
  }

  useEffect(() => {
    if (!isOffline) void loadSocialData(uid);
  }, [uid, isOffline, loadSocialData]);

  const handleSendRequest = async (targetUid) => {
    setFeedback(null);
    if (await sendFriendRequest(uid, targetUid)) {
      setFeedback({ message: t('social.requestSentSuccess'), variant: 'success' });
    }
  };

  const handleAcceptRequest = async (req) => {
    if (loading) return;
    setFeedback(null);
    const result = await acceptFriendRequest(req.id, uid);
    if (result) {
      syncProfileFriends(uid, result.recipientFriends);
      setFeedback({
        message: formatTranslation(t('social.acceptedRequestMsg'), {
          name: req.fromUsername || t('social.friendFallback')
        }),
        variant: 'success'
      });
    }
  };

  const handleDiscardRequest = async (requestId, message) => {
    if (loading) return;
    setFeedback(null);
    if (await rejectFriendRequest(requestId, uid)) {
      setFeedback({ message, variant: 'secondary' });
    }
  };

  const handleRejectRequest = (requestId) => handleDiscardRequest(requestId, t('social.rejectedRequestMsg'));

  const handleCancelOutgoing = (requestId) => {
    if (loading || isOffline) return;
    setPendingConfirm({ type: 'cancelRequest', id: requestId });
  };

  const handleRemoveFriend = (friendUid) => {
    if (loading || isOffline) return;
    const friend = friendsProfiles.find((f) => f.uid === friendUid);
    const name = friend?.username || friend?.email || friendUid;
    setPendingConfirm({ type: 'removeFriend', uid: friendUid, name });
  };

  const handleConfirmAction = async () => {
    if (!pendingConfirm || loading || isOffline) return;
    const action = pendingConfirm;
    setPendingConfirm(null);
    if (action.type === 'cancelRequest') {
      await handleDiscardRequest(action.id, t('social.cancelledRequestMsg'));
      return;
    }
    setFeedback(null);
    const updated = await removeFriend(uid, action.uid);
    if (updated) {
      syncProfileFriends(uid, updated);
      setFeedback({ message: t('social.friendRemovedMsg'), variant: 'secondary' });
    }
  };

  const ready = !isOffline && activeUid === uid;
  const message = isOffline ? t('social.offlineNotice') : error || (ready && feedback?.message);
  const variant = isOffline || error ? 'danger' : feedback?.variant;
  const status = message ? (
    <div className={`alert alert-${variant} ${ready ? 'alert-dismissible ' : ''}fade show rounded-4 friends-alert`} role="alert">
      <i className={`bi ${isOffline ? 'bi-wifi-off' : 'bi-info-circle'} me-2`} aria-hidden="true" />
      {message}
      {!isOffline && !ready && error && (
        <button type="button" className="btn btn-sm btn-outline-light ms-2" onClick={() => loadSocialData(uid)}>
          {t('common.retry')}
        </button>
      )}
      {ready && (
        <button
          type="button"
          className="btn-close"
          onClick={() => {
            setFeedback(null);
            clearError();
          }}
          aria-label={t('common.close')}
        />
      )}
    </div>
  ) : !ready && (
    <div className="glass-panel friends-empty-card" role="status">
      <span className="spinner-border spinner-border-sm text-success me-2" aria-hidden="true" />
      <span className="friends-state-text">{t('common.loading')}</span>
    </div>
  );

  const searchPanel = ready && (
    <SearchUsers
      social={social}
      onSearch={(query) => searchUsers(query, uid)}
      onSend={handleSendRequest}
      onCancel={handleCancelOutgoing}
      onRemoveFriend={handleRemoveFriend}
      className="w-100 h-100"
    />
  );
  const [beforeRemoveName, afterRemoveName = ''] = formatTranslation(
    t('social.removeFriendConfirm'),
    { name: '{name}' }
  ).split('{name}');
  const confirmMessage = pendingConfirm?.type === 'removeFriend'
    ? <>{beforeRemoveName}<em>{pendingConfirm.name}</em>{afterRemoveName}</>
    : `${t('social.cancelRequestBtn')}?`;
  const confirmDialog = (
    <ConfirmDialog
      isOpen={Boolean(pendingConfirm) && ready}
      message={confirmMessage}
      onConfirm={() => void handleConfirmAction()}
      onCancel={() => setPendingConfirm(null)}
    />
  );
  const searchPage = useOutlet(<>{status}{searchPanel}</>);
  if (searchPage) return <>{searchPage}{confirmDialog}</>;

  const tabs = [
    {
      id: 'friends',
      icon: 'bi-person-check-fill',
      label: t('social.friendsTab'),
      count: friendsProfiles.length,
      showBadge: true,
      isLive: false
    },
    {
      id: 'incoming',
      icon: 'bi-envelope-open-fill',
      label: t('social.receivedRequestsTab'),
      count: incomingRequests.length,
      showBadge: incomingRequests.length > 0,
      isLive: true
    },
    {
      id: 'outgoing',
      icon: 'bi-send-fill',
      label: t('social.sentRequestsTab'),
      count: outgoingRequests.length,
      showBadge: outgoingRequests.length > 0,
      isLive: false
    }
  ];

  const splitStyle = !isMobile
    ? /** @type {import('react').CSSProperties} */ ({ '--friends-navbar-offset': `${navbarOffset}px` })
    : undefined;

  return (
    <div
      className={`friends-page w-100${!isMobile ? ' friends-page--split' : ''}`}
      style={splitStyle}
    >
      <div className="friends-split-layout w-100">
        <div className="friends-main-column scrollbar-none">
          <div className="friends-top-bar d-flex align-items-center justify-content-between gap-3 mb-3">
            <button
              type="button"
              onClick={goBack}
              className="btn btn-dark rounded-circle shadow-lg d-flex align-items-center justify-content-center border border-secondary border-opacity-50 back-btn flex-shrink-0"
              aria-label={t('detail.goBack')}
              title={t('detail.goBack')}
            >
              <i className="bi bi-arrow-left text-white" aria-hidden="true" />
            </button>

            {isMobile && (
              <Link
                to={APP_ROUTES.friendsSearch}
                className="friends-mobile-search-btn text-decoration-none"
                aria-label={t('social.searchUsersHeading')}
                title={t('social.searchUsersHeading')}
              >
                <i className="bi bi-search text-success flex-shrink-0" aria-hidden="true" />
                <span className="fw-semibold text-truncate">{t('social.searchUsersHeading')}</span>
              </Link>
            )}
          </div>

          {status}
          {ready && (
            <>
              <div className="friends-tabs-bar overflow-x-auto scrollbar-none border-bottom border-secondary border-opacity-25">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`btn rounded-pill fw-semibold friends-tab-btn ${
                      activeTab === tab.id ? 'btn-success' : 'btn-dark text-white-50 border-secondary border-opacity-25'
                    }`}
                  >
                    <i className={`bi ${tab.icon} me-2`} aria-hidden="true" />
                    <span>{tab.label}</span>
                    {tab.showBadge && (
                      <span className={`friends-tab-badge ${tab.isLive ? 'friends-tab-badge-live' : ''}`.trim()}>
                        {tab.isLive && <span className="friends-tab-live-dot" aria-hidden="true" />}
                        {tab.count}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              {activeTab === 'friends' && (
                <FriendsList
                  friends={friendsProfiles}
                  onRemoveFriend={handleRemoveFriend}
                  searchRoute={isMobile ? APP_ROUTES.friendsSearch : undefined}
                  disabled={loading}
                />
              )}

              {activeTab === 'incoming' && (
                <FriendRequestList
                  requests={incomingRequests}
                  variant="incoming"
                  onAccept={handleAcceptRequest}
                  onDismiss={handleRejectRequest}
                  disabled={loading}
                />
              )}

              {activeTab === 'outgoing' && (
                <FriendRequestList
                  requests={outgoingRequests}
                  variant="outgoing"
                  onDismiss={handleCancelOutgoing}
                  disabled={loading}
                />
              )}
            </>
          )}
        </div>

        {!isMobile && ready && (
          <div className="friends-search-column d-flex">
            {searchPanel}
          </div>
        )}
      </div>
      {confirmDialog}
    </div>
  );
}

FriendsContent.propTypes = {
  uid: PropTypes.string.isRequired
};
