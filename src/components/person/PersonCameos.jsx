import PropTypes from 'prop-types';
import CarouselHeading from '../CarouselHeading.jsx';
import Carousel from '../Carousel.jsx';
import MediaCard from '../media/MediaCard.jsx';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { getMediaTargetKey } from '../../utils/media/mediaReference.js';
import '../../css/actor/actorCarousels.css';

// Carosello dei camei di carriera associati a una persona.
export default function PersonCameos({ cameos = [], className = '' }) {
  const { t } = useTranslation();

  if (!cameos.length) return null;

  return (
    <Carousel
      className={`actor-cameos${className ? ` ${className}` : ''}`}
      trackClassName="actor-cameos-track carousel-edge-track pb-1"
      itemCount={cameos.length}
      header={<CarouselHeading title={t('detail.memorableCameos')} />}
    >
      {cameos.map((cameo) => {
        const isMovie = cameo.mediaType === 'movie';
        const media = {
          id: cameo.mediaId,
          mediaType: cameo.mediaType,
          ...(isMovie
            ? { title: cameo.mediaTitle || '', releaseDate: cameo.releaseDate }
            : { name: cameo.mediaTitle || '', firstAirDate: cameo.firstAirDate }),
          posterUrl: cameo.posterUrl,
          voteAverage: cameo.voteAverage
        };
        const role = cameo.character || t('cards.cameoBadge');

        return (
          <div className="actor-cameo-item" key={getMediaTargetKey(cameo)}>
            <MediaCard item={media} showType />
            <small className="actor-cameo-character d-block mt-1" title={role}>
              {role}
            </small>
            {cameo.isUncredited && (
              <div className="d-flex justify-content-center mt-1">
                <span className="actor-cameo-uncredited-box text-truncate" title={t('cards.uncredited')}>
                  {t('cards.uncredited')}
                </span>
              </div>
            )}
          </div>
        );
      })}
    </Carousel>
  );
}

PersonCameos.propTypes = {
  cameos: PropTypes.array,
  className: PropTypes.string
};
