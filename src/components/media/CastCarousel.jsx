import CarouselHeading from '../CarouselHeading.jsx';
import PropTypes from 'prop-types';
import Carousel from '../Carousel.jsx';
import PersonCard from '../person/PersonCard.jsx';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import '../../css/common/text.css';
import '../../css/common/carouselControls.css';
import '../../css/media/castCarousel.css';

/**
 * CastCarousel
 * Carosello orizzontale degli attori del cast con foto, nome e personaggio.
 * @param {Object} props
 * @param {Array<Object>} props.cast
 * @param {string} [props.title]
 * @param {number} [props.limit=20] Maximum number of loaded people to display.
 * @param {() => any} [props.onLoadMore]
 * @param {boolean} [props.hasMore=false]
 * @param {boolean} [props.isLoadingMore=false]
 * @param {boolean} [props.showRoles=true] Show character/role captions below the names.
 */
export default function CastCarousel({ cast = [], title = undefined, limit = 20, onLoadMore, hasMore = false, isLoadingMore = false, showRoles = true }) {
  const { t } = useTranslation();
  if (!cast || cast.length === 0) return null;

  const visibleCast = cast.slice(0, limit ?? cast.length);

  return (
    <Carousel
      header={<CarouselHeading title={title || t('cast.title')} />}
      headerClassName="align-items-center mb-0"
      trackClassName="cast-carousel-track carousel-edge-track"
      previousLabel={t('cast.scrollPrevious')}
      nextLabel={t('cast.scrollNext')}
      scrollDistance="page"
      itemCount={visibleCast.length}
      onLoadMore={onLoadMore}
      hasMore={hasMore}
      isLoadingMore={isLoadingMore}
    >
      {visibleCast.map((member, idx) => (
        <PersonCard
          key={member.id ? `${member.id}-${idx}` : idx}
          member={member}
          variant="cast"
          showRole={showRoles}
        />
      ))}
    </Carousel>
  );
}

CastCarousel.propTypes = {
  cast: PropTypes.array,
  title: PropTypes.string,
  limit: PropTypes.number,
  onLoadMore: PropTypes.func,
  hasMore: PropTypes.bool,
  isLoadingMore: PropTypes.bool,
  showRoles: PropTypes.bool
};
