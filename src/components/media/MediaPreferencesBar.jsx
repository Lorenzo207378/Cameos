import PropTypes from 'prop-types';
import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useDevice } from '../../contexts/DeviceContext.jsx';
import { useNetwork } from '../../contexts/NetworkContext.jsx';
import { useUserViewModel } from '../../viewmodel/useViewModel.js';
import { normalizeMediaReference, isSameMediaTarget } from '../../models/utils/modelUtils.js';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { APP_ROUTES } from '../../utils/appRoutes.js';
import ClickSpark from '../reactbits/ClickSpark/ClickSpark.jsx';
import '../../css/common/text.css';
import '../../css/media/mediaPreferencesBar.css';

const PREFERENCE_ITEMS = Object.freeze([
  {
    field: /** @type {'watchlist'} */ ('watchlist'),
    tone: 'emerald',
    icons: ['bi-bookmark-plus', 'bi-bookmark-check-fill'],
    getLabel: (t, active) => t(active ? 'preferences.inWatchlist' : 'preferences.addWatchlist')
  },
  {
    field: /** @type {'favorites'} */ ('favorites'),
    tone: 'red',
    icons: ['bi-heart', 'bi-heart-fill'],
    getLabel: (t, active) => t(active ? 'preferences.inFavorites' : 'preferences.addFavorites')
  },
  {
    field: /** @type {'watched'} */ ('watched'),
    tone: 'emerald',
    icons: ['bi-check-circle', 'bi-check-circle-fill'],
    getLabel: (t, active) => t(active ? 'preferences.watched' : 'preferences.markWatched')
  }
]);

const TRIANGLE_ITEMS = Object.freeze([PREFERENCE_ITEMS[1], PREFERENCE_ITEMS[0], PREFERENCE_ITEMS[2]]);

const VARIANT_CLASSES = Object.freeze({
  default: {
    bar: 'd-flex flex-nowrap flex-md-wrap align-items-center',
    button: 'btn rounded-pill fw-semibold shadow-sm media-pref-pill-btn',
    icon: ''
  },
  'icons-plain': {
    bar: 'd-flex flex-nowrap flex-md-wrap align-items-center media-preferences-bar--plain-icons',
    button: 'media-pref-icon-btn--plain',
    icon: ''
  },
  stacked: {
    bar: 'd-flex media-preferences-bar--stacked flex-column align-items-stretch w-100',
    button: 'btn fw-semibold media-pref-glass-btn media-pref-stacked-btn rounded-pill w-100 text-nowrap',
    icon: 'media-pref-icon-badge'
  },
  triangle: {
    bar: 'media-preferences-bar--triangle',
    button: 'btn fw-semibold media-pref-glass-btn media-pref-square-btn',
    icon: 'media-pref-icon-badge'
  }
});

/**
 * MediaPreferencesBar
 * Barra pulsanti interattivi per le preferenze utente (watchlist, preferiti, visto).
 *
 * @param {Object} props
 * @param {Object|string|number} props.target - Media target (Movie, Series, Season, Episode o targetKey)
 * @param {'default'|'icons-plain'|'stacked'|'triangle'} [props.variant='default'] - Layout mode
 * @param {import('react').ReactNode} [props.children] - Optional trailing action aligned to the right
 */
export default function MediaPreferencesBar({
  target,
  variant = 'default',
  children = undefined
}) {
  const { user, userProfile, refreshUserProfile } = useAuth();
  const { t } = useTranslation();
  const { isMobile } = useDevice();
  const { isOffline } = useNetwork();
  const navigate = useNavigate();
  const {
    currentUser,
    watchlist,
    favorites,
    watched,
    loadUser,
    togglePreference
  } = useUserViewModel({ initialUser: userProfile || user, shared: true });

  const targetInfo = useMemo(() => {
    try {
      return normalizeMediaReference(target);
    } catch {
      return null;
    }
  }, [target]);
  const targetKey = targetInfo?.targetKey || '';
  const [feedback, setFeedback] = useState({ targetKey: '', guest: false, error: '' });

  useEffect(() => {
    if (!user?.uid) return;
    if (currentUser?.uid === user.uid && Array.isArray(currentUser.watchlist)) return;
    void loadUser(user.uid);
  }, [user?.uid, currentUser, loadUser]);

  const activeFeedback = feedback.targetKey === targetKey ? feedback : null;
  const lists = { watchlist, favorites, watched };

  /** @param {'watchlist'|'favorites'|'watched'} field */
  const handleToggle = async (field) => {
    setFeedback({ targetKey, guest: false, error: '' });
    if (!user?.uid) {
      setFeedback({ targetKey, guest: true, error: '' });
      return;
    }
    if (!targetInfo) return;
    if (isOffline) {
      setFeedback({ targetKey, guest: false, error: t('preferences.offlineError') });
      return;
    }

    const { user: updated, error } = await togglePreference(field, targetInfo);
    if (updated) {
      refreshUserProfile?.(updated);
    } else if (error !== null) {
      setFeedback({ targetKey, guest: false, error: error || t('preferences.syncError') });
    }
  };

  /** @type {'default'|'icons-plain'|'stacked'|'triangle'} */
  const layoutMode = isMobile || variant === 'icons-plain' ? 'icons-plain' : variant;
  const variantStyle = VARIANT_CLASSES[layoutMode];
  const items = layoutMode === 'triangle' ? TRIANGLE_ITEMS : PREFERENCE_ITEMS;

  return (
    <div className={`media-preferences-wrapper${layoutMode === 'stacked' ? ' w-100' : ''}`}>
      <ClickSpark
        sparkColor="#10b981"
        sparkSize={10}
        sparkRadius={22}
        sparkCount={8}
        duration={420}
        className="media-preferences-spark"
      >
        <div className={`media-preferences-bar ${variantStyle.bar}`}>
          {items.map(
            /** @returns {import('react').JSX.Element} */
            (item) => {
              const active = Boolean(
                user?.uid && targetInfo && lists[item.field].some((entry) => isSameMediaTarget(entry, targetInfo))
              );
              const label = item.getLabel(t, active);
              const topClass = layoutMode === 'triangle' && item.field === 'favorites' ? ' media-pref-square-btn--top' : '';
              const buttonClassName = `${variantStyle.button} media-pref-tone--${item.tone}${active ? ' is-active' : ''}${topClass}`;
              const iconClassName = `bi ${item.icons[active ? 1 : 0]}${variantStyle.icon ? ` ${variantStyle.icon}` : ''}`;

              return (
                <button
                  key={item.field}
                  type="button"
                  onClick={() => { void handleToggle(item.field); }}
                  className={buttonClassName}
                  aria-label={label}
                  aria-pressed={active}
                  title={label}
                >
                  <i className={iconClassName} aria-hidden="true" />
                  {layoutMode !== 'icons-plain' && <span>{label}</span>}
                </button>
              );
            }
          )}

          {children && (
            <div className="d-inline-flex align-items-center ms-auto flex-shrink-0 media-pref-action-right">
              {children}
            </div>
          )}
        </div>
      </ClickSpark>

      {activeFeedback?.guest && !user && (
        <div className="media-pref-feedback glass-card rounded-3 px-3 py-2 mt-2 d-flex flex-wrap align-items-center justify-content-between gap-2 small" role="status">
          <span className="text-white-50">{t('preferences.loginNotice')}</span>
          <div className="d-flex align-items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => navigate(APP_ROUTES.login)}
              className="btn btn-sm btn-success rounded-pill px-3 py-1 fw-semibold"
            >
              {t('preferences.loginAction')}
            </button>
            <button
              type="button"
              onClick={() => setFeedback({ targetKey: '', guest: false, error: '' })}
              className="btn btn-sm btn-link text-white-50 p-0 text-decoration-none"
              aria-label={t('common.close')}
            >
              <i className="bi bi-x-lg" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {activeFeedback?.error && (
        <p className="text-danger small mt-2 mb-0" role="alert">
          {activeFeedback.error}
        </p>
      )}
    </div>
  );
}

MediaPreferencesBar.propTypes = {
  target: PropTypes.oneOfType([
    PropTypes.object,
    PropTypes.string,
    PropTypes.number
  ]).isRequired,
  variant: PropTypes.oneOf(['default', 'icons-plain', 'stacked', 'triangle']),
  children: PropTypes.node
};
