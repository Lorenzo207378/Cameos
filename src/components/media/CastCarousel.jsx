import { useState } from 'react';
import PropTypes from 'prop-types';
import CarouselHeading from '../CarouselHeading.jsx';
import Carousel from '../Carousel.jsx';
import PersonCard from '../person/PersonCard.jsx';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import '../../css/media/castCarousel.css';

const LOCAL_PAGE_SIZE = 20;

/**
 * CastCarousel
 * Carosello orizzontale scrollabile di persone/attori del cast.
 * Usa paginazione remota quando `onLoadMore` è fornito, altrimenti paginazione locale a blocchi di 20.
 * @param {Object} props
 * @param {string} props.title
 * @param {Array<Object>} props.cast
 * @param {boolean} [props.showRoles=true] Show character/role captions below the names.
 * @param {() => any} [props.onLoadMore]
 * @param {boolean} [props.hasMore=false]
 * @param {boolean} [props.isLoadingMore=false]
 * @returns {import('react').ReactElement|null}
 */
export default function CastCarousel({
  title,
  cast,
  showRoles = true,
  onLoadMore,
  hasMore = false,
  isLoadingMore = false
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
      className="cast-carousel"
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
          variant="cast"
          showRole={showRoles}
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
  isLoadingMore: PropTypes.bool
};
