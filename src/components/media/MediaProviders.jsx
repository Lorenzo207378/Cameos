import PropTypes from 'prop-types';
import '../../css/media/mediaProviders.css';

/**
 * Single watch provider option block (category label badge + provider pills).
 * @param {Object} props
 * @param {string} props.label - Option label (e.g. "In abbonamento", "Noleggio")
 * @param {string} props.badgeClass - Bootstrap badge class (e.g. "bg-primary")
 * @param {import('../../models/WatchProvider.js').WatchProvider[]} props.items - Provider instances already filtered by the media model.
 */
export default function MediaProviders({ label, badgeClass, items }) {
  if (!items.length) return null;

  return (
    <div className="provider-category-group d-flex w-100">
      <div className="d-flex align-items-center gap-1 flex-shrink-0 provider-category-header">
        <span className={`badge rounded-pill ${badgeClass} provider-category-badge align-content-center`}>
          {label}
        </span>
        <span className="provider-category-count">({items.length})</span>
      </div>

      <div className="provider-pills-list d-flex">
        {items.map(/** @returns {import('react').JSX.Element} */ (item) => {
          const logoUrl = item.getLogoUrl();
          return (
            <span
              key={item.providerId}
              className="provider-pill d-inline-flex align-items-center gap-1 p-0"
              title={item.displayName}
            >
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={item.displayName}
                  className="provider-logo"
                  loading="lazy"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                <i className="bi bi-play-circle provider-fallback-icon" aria-hidden="true" />
              )}
              <span className="provider-name">{item.displayName}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

MediaProviders.propTypes = {
  label: PropTypes.string.isRequired,
  badgeClass: PropTypes.string.isRequired,
  items: PropTypes.array.isRequired
};
