import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import ClickSpark from '../reactbits/ClickSpark/ClickSpark.jsx';
import GlareHover from '../reactbits/GlareHover.jsx';
import FriendAvatar from './FriendAvatar.jsx';
import { APP_ROUTES } from '../../utils/appRoutes.js';

/** @type {Record<'friend'|'incoming'|'outgoing', { cardClass: string, ring: 'auto'|'amber'|'muted', glare: string, subtitleClass: string, dismissClass: string, dismissIcon: string }>} */
const VARIANT_CONFIG = {
  friend: {
    cardClass: '',
    ring: 'auto',
    glare: '#10b981',
    subtitleClass: 'text-white-50',
    dismissClass: 'btn-outline-danger',
    dismissIcon: 'bi-person-x-fill'
  },
  incoming: {
    cardClass: 'friend-ticket-incoming',
    ring: 'amber',
    glare: '#f59e0b',
    subtitleClass: 'text-white-50',
    dismissClass: 'btn-outline-danger',
    dismissIcon: 'bi-x-lg'
  },
  outgoing: {
    cardClass: 'friend-ticket-outgoing',
    ring: 'muted',
    glare: '#10b981',
    subtitleClass: 'text-warning',
    dismissClass: 'btn-outline-secondary',
    dismissIcon: 'bi-x-lg'
  }
};

/**
 * FriendCard
 * Scheda Crew Pass riutilizzabile per amici, richieste ricevute e richieste inviate.
 * @param {Object} props
 * @param {string|null} [props.uid]
 * @param {string} props.name
 * @param {string|null} [props.photoURL]
 * @param {string} [props.subtitle]
 * @param {'friend'|'incoming'|'outgoing'} [props.variant='friend']
 * @param {() => (void|Promise<any>)} props.onDismiss
 * @param {() => (void|Promise<any>)} [props.onAccept]
 * @param {boolean} props.disabled
 * @returns {import('react').JSX.Element}
 */
export default function FriendCard({
  uid,
  name,
  photoURL,
  subtitle,
  variant = 'friend',
  onDismiss,
  onAccept,
  disabled
}) {
  const { t, formatTranslation } = useTranslation();
  const config = VARIANT_CONFIG[variant];
  const profileTo = uid ? APP_ROUTES.profileOf(uid) : null;
  const dismissLabel = variant === 'incoming'
    ? t('social.declineBtn')
    : variant === 'outgoing'
      ? t('social.cancelRequestBtn')
      : t('social.removeFriend');

  return (
    <GlareHover
      width="100%"
      glareColor={config.glare}
      glareOpacity={0.22}
      glareSize={28}
      borderRadius="1rem"
      className="friend-ticket-glare w-100"
    >
      <div
        className={`friend-ticket-card ${config.cardClass} ${profileTo ? 'friends-card-clickable' : ''} position-relative text-white d-flex align-items-stretch w-100 h-100`.trim()}
      >
        <div className="friend-ticket-stub d-flex align-items-center justify-content-center flex-shrink-0">
          <FriendAvatar
            photoURL={photoURL}
            name={name}
            seed={uid}
            ringVariant={config.ring}
          />
        </div>

        <div className="friend-ticket-body d-flex gap-2 gap-sm-3 flex-grow-1">
          <div className="friend-ticket-text">
            <h4 className="fw-bold text-white mb-0 text-single-line friend-card-name">
              {profileTo ? (
                <Link
                  to={profileTo}
                  state={{ visitorUser: { uid, username: name, photoURL: photoURL || null } }}
                  aria-label={formatTranslation(t('social.viewFriendProfile'), { name })}
                  className="stretched-link text-decoration-none text-white"
                >
                  {name}
                </Link>
              ) : (
                name
              )}
            </h4>

            {subtitle && (
              <small className={`${config.subtitleClass} text-single-line d-block friend-card-meta`}>
                {subtitle}
              </small>
            )}
          </div>

          <div className="friend-ticket-actions position-relative z-1 flex-shrink-0 d-flex align-items-center gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={onDismiss}
              aria-label={dismissLabel}
              title={dismissLabel}
              className={`btn ${config.dismissClass} rounded-circle d-inline-flex align-items-center justify-content-center p-0 friend-remove-icon-btn`}
            >
              <i className={`bi ${config.dismissIcon}`} aria-hidden="true" />
            </button>

            {onAccept && (
              <ClickSpark
                sparkColor="#10b981"
                sparkSize={11}
                sparkRadius={22}
                sparkCount={10}
                duration={420}
                disabled={disabled}
                className="d-inline-flex w-auto h-auto flex-shrink-0"
              >
                <button
                  type="button"
                  disabled={disabled}
                  onClick={onAccept}
                  aria-label={t('social.acceptBtn')}
                  title={t('social.acceptBtn')}
                  className="btn btn-success rounded-circle d-inline-flex align-items-center justify-content-center p-0 friend-remove-icon-btn shadow-sm"
                >
                  <i className="bi bi-check-lg" aria-hidden="true" />
                </button>
              </ClickSpark>
            )}
          </div>
        </div>
      </div>
    </GlareHover>
  );
}

FriendCard.propTypes = {
  uid: PropTypes.string,
  name: PropTypes.string.isRequired,
  photoURL: PropTypes.string,
  subtitle: PropTypes.string,
  variant: PropTypes.oneOf(['friend', 'incoming', 'outgoing']),
  onDismiss: PropTypes.func.isRequired,
  onAccept: PropTypes.func,
  disabled: PropTypes.bool.isRequired
};
