import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import '../css/common/text.css';

/**
 * Intestazione condivisa per i caroselli, con eventuale link alla categoria.
 * @param {Object} props
 * @param {string} props.title
 * @param {string} [props.subtitle]
 * @param {string} [props.titleLink]
 */
export default function CarouselHeading({ title, subtitle, titleLink }) {
  const heading = (
    <h2 className="text-single-line text-white fw-bold mb-0 media-carousel-title" title={title}>
      {title}
    </h2>
  );

  return (
    <div className="carousel-heading">
      {subtitle && (
        <p className="text-single-line text-success text-uppercase fw-bold mb-0" title={subtitle}>
          {subtitle}
        </p>
      )}
      {titleLink ? (
        <Link to={titleLink} className="text-decoration-none text-white media-carousel-title-link">
          {heading}
          <i className="bi bi-chevron-right media-carousel-title-arrow" aria-hidden="true" />
        </Link>
      ) : heading}
    </div>
  );
}

CarouselHeading.propTypes = {
  title: PropTypes.string.isRequired,
  subtitle: PropTypes.string,
  titleLink: PropTypes.string
};
