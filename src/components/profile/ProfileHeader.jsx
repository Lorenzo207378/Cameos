import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import FriendAvatar from '../friends/FriendAvatar.jsx';
import { APP_ROUTES } from '../../utils/appRoutes.js';

// Banner profilo con avatar, contatore amici, selettore lingua e logout.
export default function ProfileHeader({
  avatarUrl,
  displayName,
  displayEmail = '',
  friendsCount = 0,
  isVisitor = false,
  onLanguageChange,
  onLogout,
  className = ''
}) {
  const { t, langKey } = useTranslation();

  const languageOptions = [
    { code: 'it', label: t('profile.italianLang') },
    { code: 'en', label: t('profile.englishLang') }
  ];

  const friendsContent = (
    <>
      <span className="profile-friends-stat-count">{friendsCount}</span>
      <span className="profile-friends-stat-label">{t('profile.friendsTab')}</span>
    </>
  );

  const friendsIndicator = isVisitor ? (
    <div className="profile-friends-stat d-inline-flex flex-column align-items-center flex-shrink-0">
      {friendsContent}
    </div>
  ) : (
    <Link
      to={APP_ROUTES.friends}
      className="profile-friends-stat profile-friends-stat--interactive d-inline-flex flex-column align-items-center flex-shrink-0 text-decoration-none"
    >
      {friendsContent}
    </Link>
  );

  return (
    <section className={`profile-identity-banner text-white${className ? ` ${className}` : ''}`}>
      <div className="profile-identity-main d-flex align-items-center min-w-0">
        <div className="profile-avatar-wrap">
          <FriendAvatar
            photoURL={avatarUrl}
            name={displayName}
            seed={displayEmail || displayName}
            size="lg"
            ringVariant="emerald"
          />
        </div>

        <div className="profile-identity-copy d-flex flex-column justify-content-center gap-1 min-w-0 pe-2 pe-sm-3">
          <h1 className="profile-username mb-0" title={displayName}>{displayName}</h1>

          {displayEmail && <p className="profile-email mb-0" title={displayEmail}>{displayEmail}</p>}
        </div>

        <div className="ms-auto flex-shrink-0">{friendsIndicator}</div>
      </div>

      {!isVisitor && (
        <div className="profile-controls-dock d-flex flex-wrap">
          <div className="profile-lang-pill-group d-inline-flex align-items-center flex-wrap gap-2">
            <span className="profile-lang-label">
              <i className="bi bi-translate me-1" aria-hidden="true" />
              {t('profile.languageSettings')}
            </span>
            <div className="profile-lang-segmented" role="group" aria-label={t('profile.languageSettings')}>
              {languageOptions.map((option) => (
                <button
                  key={option.code}
                  type="button"
                  aria-pressed={langKey === option.code}
                  className={`profile-lang-option ${langKey === option.code ? 'is-active' : ''}`.trim()}
                  onClick={() => onLanguageChange?.(option.code)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="btn btn-danger btn-sm rounded-pill fw-semibold profile-logout-btn"
            onClick={onLogout}
          >
            <i className="bi bi-box-arrow-right me-1" aria-hidden="true" />
            {t('nav.logout')}
          </button>
        </div>
      )}
    </section>
  );
}

ProfileHeader.propTypes = {
  avatarUrl: PropTypes.string,
  displayName: PropTypes.string.isRequired,
  displayEmail: PropTypes.string,
  friendsCount: PropTypes.number,
  isVisitor: PropTypes.bool,
  onLanguageChange: PropTypes.func,
  onLogout: PropTypes.func,
  className: PropTypes.string
};
