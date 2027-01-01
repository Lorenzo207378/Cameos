import PropTypes from 'prop-types';
import CarouselHeading from '../CarouselHeading.jsx';
import Carousel from '../Carousel.jsx';
import MediaCard from '../media/MediaCard.jsx';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { getMediaTargetKey } from '../../utils/media/mediaReference.js';
import '../../css/actor/actorFilmography.css';

// Prepara l'oggetto media e la didascalia localizzata del ruolo per MediaCard.
function buildFilmographyCard(item, roleLabels, t, formatTranslation) {
  const hasCreativeRoles = Boolean(item.creditRoleKeys?.length);
  const media = hasCreativeRoles ? item : { ...item, episodeCount: undefined };

  const role = hasCreativeRoles
    ? item.creditRoleKeys
        .map((key) => {
          const label = roleLabels[key];
          const count = !item.episodeCount && item.creditRoleCounts?.[key];
          return count > 0
            ? `${label} (${formatTranslation(t('slider.episodesShort'), { count })})`
            : label;
        })
        .join(' / ')
    : item.character || t(item.mediaType === 'movie' ? 'detail.moviesTab' : 'detail.tvSeriesTab');

  return { media, role };
}

export default function PersonFilmography({ credits = [], title, rows = 2, className = '' }) {
  const { t, formatTranslation } = useTranslation();

  if (!credits.length) return null;

  const roleLabels = {
    'detail.directing': t('detail.directing'),
    'detail.writing': t('detail.writing'),
    'detail.creation': t('detail.creation')
  };

  return (
    <Carousel
      className={`actor-filmography${className ? ` ${className}` : ''}`}
      trackClassName={`${rows === 1 ? 'actor-filmography-track-single-row' : 'actor-filmography-track'} carousel-edge-track pb-3`}
      itemCount={credits.length}
      header={<CarouselHeading title={title || t('detail.filmography')} />}
    >
      {credits.map((item) => {
        const { media, role } = buildFilmographyCard(item, roleLabels, t, formatTranslation);
        return (
          <div className="actor-filmography-item" key={getMediaTargetKey(item)}>
            <MediaCard item={media} role={role} showType />
          </div>
        );
      })}
    </Carousel>
  );
}

PersonFilmography.propTypes = {
  credits: PropTypes.array,
  title: PropTypes.string,
  rows: PropTypes.oneOf([1, 2]),
  className: PropTypes.string
};
