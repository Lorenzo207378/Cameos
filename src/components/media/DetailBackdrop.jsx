import PropTypes from 'prop-types';

// Sfondo backdrop condiviso dalle pagine di dettaglio film, serie ed episodio.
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
