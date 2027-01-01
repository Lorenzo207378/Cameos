import { useState } from 'react';
import PropTypes from 'prop-types';
import CarouselHeading from '../CarouselHeading.jsx';
import Carousel from '../Carousel.jsx';
import PersonCard from '../person/PersonCard.jsx';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import '../../css/media/castCarousel.css';

const LOCAL_PAGE_SIZE = 20;

/**
 * Carosello del cast: paginazione remota con onLoadMore, altrimenti locale a blocchi di 20.
 * @param {Object} props
 * @param {string} props.title
 * @param {Array<Object>} props.cast
 * @param {boolean} [props.showRoles=true]
 * @param {() => *} [props.onLoadMore]
 * @param {boolean} [props.hasMore=false]
 * @param {boolean} [props.isLoadingMore=false]
 * @param {string} [props.className='']
 */
export default function CastCarousel({
  title,
  cast,
  showRoles = true,
  onLoadMore,
  hasMore = false,
  isLoadingMore = false,
  className = ''
}) {
  const { t } = useTranslation();
  const [localPagination, setLocalPagination] = useState({ cast, count: LOCAL_PAGE_SIZE });

  if (!cast.length) return null;

  const visibleCount = localPagination.cast === cast ? localPagination.count : LOCAL_PAGE_SIZE;
  const visibleCast = onLoadMore ? cast : cast.slice(0, visibleCount);
  const canLoadMoreLocally = !onLoadMore && visibleCount < cast.length;

  const handleLocalLoadMore = () => {
    setLocalPagination((prev) => ({
      cast,
      count: Math.min(cast.length, (prev.cast === cast ? prev.count : LOCAL_PAGE_SIZE) + LOCAL_PAGE_SIZE)
    }));
  };

  return (
    <Carousel
      className={`cast-carousel${className ? ` ${className}` : ''}`}
      headerClassName="align-items-center mb-0"
      trackClassName="cast-carousel-track carousel-edge-track"
      previousLabel={t('cast.scrollPrevious')}
      nextLabel={t('cast.scrollNext')}
      itemCount={visibleCast.length}
      onLoadMore={canLoadMoreLocally ? handleLocalLoadMore : onLoadMore}
      hasMore={canLoadMoreLocally || hasMore}
      isLoadingMore={isLoadingMore}
      header={<CarouselHeading title={title} />}
    >
      {visibleCast.map((member, idx) => (
        <PersonCard
          key={member.id ?? `missing-${idx}`}
          member={member}
          showRole={showRoles}
          className="flex-shrink-0"
        />
      ))}
    </Carousel>
  );
}

CastCarousel.propTypes = {
  title: PropTypes.string.isRequired,
  cast: PropTypes.array.isRequired,
  showRoles: PropTypes.bool,
  onLoadMore: PropTypes.func,
  hasMore: PropTypes.bool,
  isLoadingMore: PropTypes.bool,
  className: PropTypes.string
};
