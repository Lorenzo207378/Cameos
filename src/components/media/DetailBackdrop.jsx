import PropTypes from 'prop-types';

/**
 * Shared top backdrop shell for Movie, TVSeries, and Episode detail pages.
 * @param {Object} props
 * @param {string} props.src
 * @returns {import('react').ReactElement}
 */
export default function DetailBackdrop({ src }) {
  return (
    <div className="film-detail-backdrop-wrapper">
      <div className="film-detail-backdrop-container">
        <img src={src} alt="" className="film-detail-backdrop-image" />
      </div>
    </div>
  );
}

DetailBackdrop.propTypes = {
  src: PropTypes.string.isRequired
};
