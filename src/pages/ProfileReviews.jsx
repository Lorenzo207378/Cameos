import { useCallback, useEffect } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useTranslation } from '../contexts/LanguageContext.jsx';
import { useUserViewModel } from '../viewmodel/useViewModel.js';
import { useGoBack } from '../utils/dom/domUtils.js';
import { APP_ROUTES } from '../utils/appRoutes.js';
import LoadingScreen from '../components/LoadingScreen.jsx';
import ProfileGuestCard from '../components/profile/ProfileGuestCard.jsx';
import ProfileReviewsList from '../components/profile/ProfileReviewsList.jsx';
import '../css/common/text.css';
import '../css/common/elements.css';
import '../css/pages/profile.css';

/** @type {Array<any>} */
const EMPTY_LIST = [];

export default function ProfileReviews() {
  const { user, userProfile, loading: authLoading } = useAuth();
  const { t } = useTranslation();
  const { uid: routeUid } = useParams();
  const isVisitor = Boolean(routeUid && (!user?.uid || routeUid !== user.uid));
  const ownUid = !isVisitor ? (user?.uid || null) : null;

  const {
    currentUser,
    loadedUid,
    loading: vmLoading,
    error: vmError,
    loadUser
  } = useUserViewModel({
    initialUser: isVisitor ? undefined : (userProfile || user),
    shared: true
  });
  const goBack = useGoBack(APP_ROUTES.profileOf());

  useEffect(() => {
    if (!ownUid || loadedUid === ownUid) return;
    void loadUser(ownUid);
  }, [ownUid, loadedUid, loadUser]);

  const handleRetry = useCallback(() => {
    if (!ownUid) return;
    void loadUser(ownUid, { force: true });
  }, [ownUid, loadUser]);

  if (authLoading) {
    return <LoadingScreen />;
  }

  if (!user) {
    return <ProfileGuestCard onBack={goBack} className="flex-grow-1" />;
  }

  if (isVisitor) {
    return <Navigate to={APP_ROUTES.profileOf(routeUid)} replace />;
  }

  const reviews = (currentUser || userProfile)?.reviews || EMPTY_LIST;

  return (
    <div className="profile-page w-100">
      <div className="profile-container w-100 mx-auto">
        <div className="profile-top-bar d-flex align-items-center justify-content-between gap-3 mb-3">
          <button
            type="button"
            onClick={goBack}
            className="btn btn-dark rounded-circle shadow-lg d-flex align-items-center justify-content-center border border-secondary border-opacity-50 back-btn flex-shrink-0"
            aria-label={t('detail.goBack')}
            title={t('detail.goBack')}
          >
            <i className="bi bi-arrow-left text-white" aria-hidden="true" />
          </button>
        </div>

        <ProfileReviewsList
          reviews={reviews}
          loading={vmLoading && loadedUid !== ownUid}
          error={vmError}
          onRetry={handleRetry}
          className="w-100"
        />
      </div>
    </div>
  );
}
