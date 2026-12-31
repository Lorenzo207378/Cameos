import PropTypes from 'prop-types';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { formatNumber } from '../../utils/formatters/itemFormatters.js';
import CountUp from '../reactbits/CountUp/CountUp.jsx';

const cameosIconUrl = new URL('../../assets/app-icon.svg', import.meta.url).href;
const tmdbIconUrl = new URL('../../assets/tmdb_icon.png', import.meta.url).href;

/**
 * MediaRatingPill
 * Badge pill riutilizzabile per valutazione media e numero di voti.
 * @param {Object} props
 * @param {'tmdb'|'cameos'} props.source
 * @param {number|string} [props.rating=0]
 * @param {number} [props.voteCount=0]
 * @returns {import('react').ReactElement}
 */
export default function MediaRatingPill({
  source,
  rating = 0,
  voteCount = 0
}) {
  const { t, langKey } = useTranslation();
  const isCameos = source === 'cameos';
  const iconSrc = isCameos ? cameosIconUrl : tmdbIconUrl;
  const label = t(isCameos ? 'detail.cameosRatingLabel' : 'detail.tmdbRatingLabel');
  const scaleMax = isCameos ? 5 : 10;
  const numericRating = Number(rating) || 0;
  const numericVotes = Number(voteCount) || 0;
  const hasRating = numericRating > 0 || numericVotes > 0;
  const formattedRating = hasRating ? numericRating.toFixed(1) : t('cards.ratingNotAvailable');
  const formattedVotes = formatNumber(numericVotes, langKey);
  const voteWord = numericVotes === 1 ? t('detail.voteSingle') : t('detail.votes');
  const accessibleText = hasRating
    ? `${label}: ${formattedRating}/${scaleMax} (${formattedVotes} ${voteWord})`
    : `${label}: ${formattedRating}`;

  return (
    <span
      className={`badge rounded-pill fw-bold d-inline-flex align-items-center gap-1 gap-sm-2 shadow-sm media-overview-rating-badge is-${source}`}
      aria-label={accessibleText}
      title={accessibleText}
    >
      <span className={`media-rating-source-chip is-${source}`} aria-hidden="true">
        <img src={iconSrc} alt="" className="media-rating-source-icon" decoding="async" />
      </span>
      <i className="bi bi-star-fill media-rating-star flex-shrink-0" aria-hidden="true" />
      <span className="media-rating-value">
        {numericRating > 0 ? (
          <CountUp
            to={numericRating}
            decimals={1}
            duration={2.1}
            delay={0.25}
            trigger="view"
            className="media-rating-countup"
          />
        ) : (
          formattedRating
        )}
        {hasRating && <span className="media-rating-scale">/{scaleMax}</span>}
      </span>
      {hasRating && (
        <span className="media-rating-votes">
          ({formattedVotes} {voteWord})
        </span>
      )}
    </span>
  );
}

MediaRatingPill.propTypes = {
  source: PropTypes.oneOf(['tmdb', 'cameos']).isRequired,
  rating: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  voteCount: PropTypes.number
};
