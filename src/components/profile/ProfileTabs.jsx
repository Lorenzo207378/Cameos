import PropTypes from 'prop-types';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { PREFERENCE_FIELDS } from '../../models/User.js';

// Schede di navigazione per le collezioni personali del profilo.
export default function ProfileTabs({ activeSection, onSelectSection, counts, className = '' }) {
  const { t } = useTranslation();

  const tabMeta = {
    watchlist: { icon: 'bi-bookmark-fill', label: t('profile.watchlistTab') },
    favorites: { icon: 'bi-heart-fill', label: t('profile.favoritesTab') },
    watched: { icon: 'bi-check-circle-fill', label: t('profile.watchedTab') }
  };

  return (
    <div className={`profile-tabs d-flex flex-wrap${className ? ` ${className}` : ''}`} role="tablist" aria-label={t('profile.title')}>
      {PREFERENCE_FIELDS.map((key) => {
        const isActive = activeSection === key;
        const { icon, label } = tabMeta[key];
        return (
          <button
            key={key}
            id={`profile-tab-${key}`}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls="profile-collection-tabpanel"
            onClick={() => onSelectSection(key)}
            className={`btn rounded-pill fw-semibold profile-tab-btn ${
              isActive
                ? 'btn-success'
                : 'btn-dark text-white-50 border-secondary border-opacity-25'
            }`}
          >
            <i className={`bi ${icon} me-2`} aria-hidden="true" />
            {label} ({counts[key] ?? 0})
          </button>
        );
      })}
    </div>
  );
}

ProfileTabs.propTypes = {
  activeSection: PropTypes.oneOf(PREFERENCE_FIELDS).isRequired,
  onSelectSection: PropTypes.func.isRequired,
  counts: PropTypes.shape({
    watchlist: PropTypes.number,
    favorites: PropTypes.number,
    watched: PropTypes.number
  }).isRequired,
  className: PropTypes.string
};
