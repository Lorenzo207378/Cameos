import PropTypes from 'prop-types';
import CarouselHeading from '../CarouselHeading.jsx';
import Carousel from '../Carousel.jsx';
import MediaCard from '../media/MediaCard.jsx';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import '../../css/actor/actorFilmography.css';

/**
 * Format a filmography credit entry into MediaCard props and localized role caption.
 * @param {Record<string, any>} item
 * @param {Record<string, string>} roleLabels
 * @param {(key: string) => string} t
 * @param {(text: string, params?: Object<string, *>) => string} formatTranslation
 */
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

/**
 * @param {Object} props
 * @param {Array<Record<string, any>>} [props.credits=[]]
 * @param {string} [props.title]
 * @param {1|2} [props.rows=2]
 * @returns {import('react').ReactElement|null}
 */
export default function PersonFilmography({ credits = [], title = undefined, rows = 2 }) {
  const { t, formatTranslation } = useTranslation();

  if (!credits.length) return null;

  const roleLabels = {
    'detail.directing': t('detail.directing'),
    'detail.writing': t('detail.writing'),
    'detail.creation': t('detail.creation')
  };

  const cards = credits.map((item) => ({
    item,
    ...buildFilmographyCard(item, roleLabels, t, formatTranslation)
  }));

  return (
    <Carousel
      className="actor-filmography"
      trackClassName={`${rows === 1 ? 'actor-filmography-track-single-row' : 'actor-filmography-track'} carousel-edge-track pb-3`}
      itemCount={cards.length}
      header={<CarouselHeading as="h2" title={title || t('detail.filmography')} />}
    >
      {cards.map(({ item, media, role }, index) => (
        <div className="actor-filmography-item" key={item.id ? `${item.mediaType}-${item.id}` : `${item.mediaType}-idx-${index}`}>
          <MediaCard
            item={media}
            role={role}
            showType
          />
        </div>
      ))}
    </Carousel>
  );
}

PersonFilmography.propTypes = {
  credits: PropTypes.array,
  title: PropTypes.string,
  rows: PropTypes.oneOf([1, 2])
};
