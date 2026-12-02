import PropTypes from 'prop-types';

/**
 * Shared top backdrop shell for Movie, TVSeries, and Episode detail pages.
 * @param {Object} props
 * @param {string|null} [props.src]
 * @returns {import('react').ReactElement}
 */
export function DetailBackdrop({ src = null }) {
  return (
    <div className="film-detail-backdrop-wrapper">
      <div className="film-detail-backdrop-container">
        {src ? (
          <img src={src} alt="" className="film-detail-backdrop-image" />
        ) : (
          <div className="film-detail-backdrop-placeholder" />
        )}
        <div className="film-detail-backdrop-overlay" />
      </div>
    </div>
  );
}

DetailBackdrop.propTypes = {
  src: PropTypes.string
};
