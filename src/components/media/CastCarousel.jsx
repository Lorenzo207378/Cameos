import { useState } from 'react';
import PropTypes from 'prop-types';
import CarouselHeading from '../CarouselHeading.jsx';
import Carousel from '../Carousel.jsx';
import PersonCard from '../person/PersonCard.jsx';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import '../../css/common/carouselControls.css';
import '../../css/common/text.css';
import '../../css/media/castCarousel.css';

const SKELETON_INDICES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
/** @type {Array<any>} */
const EMPTY_CAST = [];

/**
 * CastCarousel
 * Carosello orizzontale scrollabile di persone/attori del cast (avatar circolare, nome e ruolo).
 * Speculare a MediaCarousel: supporta stati loading/error/onRetry, paginazione remota (`onLoadMore`)
 * e paginazione incrementale locale quando l'intero array cast è già in memoria.
 * @param {Object} props
 * @param {string} [props.title]
 * @param {string} [props.subtitle]
 * @param {string} [props.titleLink]
 * @param {Array<Object>} [props.cast=[]]
 * @param {number} [props.limit=20] Initial batch size for local pagination, or max visible count when `onLoadMore` is provided.
 * @param {boolean} [props.showRoles=true] Show character/role captions below the names.
 * @param {() => any} [props.onLoadMore]
 * @param {() => void} [props.onRetry]
 * @param {boolean} [props.hasMore=false]
 * @param {boolean} [props.isLoadingMore=false]
 * @param {boolean} [props.loading=false]
 * @param {Error|string|Object|null} [props.error=null]
 */
export default function CastCarousel({
  title = undefined,
  subtitle = undefined,
  titleLink = undefined,
  cast = EMPTY_CAST,
  limit = 20,
  showRoles = true,
  onLoadMore = undefined,
  onRetry = undefined,
  hasMore = false,
  isLoadingMore = false,
  loading = false,
  error = null
}) {
  const { t } = useTranslation();
  const safeCast = Array.isArray(cast) ? cast : EMPTY_CAST;
  const pageSize = limit ?? safeCast.length;
  const [localPagination, setLocalPagination] = useState({ cast: safeCast, count: pageSize });

  const resolvedTitle = title || t('cast.title');

  if (!safeCast.length) {
    if (!loading && !error) return null;
    return (
      <section className="cast-carousel" aria-busy={loading} data-catalog-loading={loading && !error}>
        <CarouselHeading title={resolvedTitle} subtitle={subtitle} titleLink={titleLink} />
        {error ? (
          <div className="d-flex flex-column align-items-start gap-2 py-2" role="alert">
            <p className="text-warning mb-0">{t('common.error')}</p>
            {onRetry && (
              <button type="button" className="btn btn-outline-success rounded-pill" onClick={onRetry}>
                {t('common.retry')}
              </button>
            )}
          </div>
        ) : (
          <>
            <span role="status" className="visually-hidden">{t('common.loading')}</span>
            <div className="catalog-placeholder-track d-flex overflow-hidden" aria-hidden="true">
              {SKELETON_INDICES.map((index) => (
                <div className="cast-card flex-shrink-0 d-flex flex-column align-items-center" key={index}>
                  <div className="cast-card-avatar rounded-circle catalog-placeholder mb-2" />
                  <div className="catalog-placeholder-title w-75" />
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    );
  }

  const isLocalPagination = !onLoadMore && pageSize > 0;
  const visibleCount = isLocalPagination
    ? (localPagination.cast === safeCast ? localPagination.count : pageSize)
    : pageSize;
  const visibleCast = safeCast.slice(0, visibleCount);
  const canLoadMoreLocally = isLocalPagination && visibleCount < safeCast.length;

  const handleLocalLoadMore = () => {
    setLocalPagination((prev) => ({
      cast: safeCast,
      count: Math.min(safeCast.length, (prev.cast === safeCast ? prev.count : pageSize) + pageSize)
    }));
  };

  return (
    <Carousel
      className="cast-carousel"
      headerClassName="align-items-center mb-0"
      trackClassName="cast-carousel-track carousel-edge-track"
      previousLabel={t('cast.scrollPrevious')}
      nextLabel={t('cast.scrollNext')}
      scrollDistance="page"
      itemCount={visibleCast.length}
      onLoadMore={canLoadMoreLocally ? handleLocalLoadMore : onLoadMore}
      hasMore={canLoadMoreLocally || hasMore}
      isLoadingMore={isLoadingMore}
      header={<CarouselHeading title={resolvedTitle} subtitle={subtitle} titleLink={titleLink} />}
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
  title: PropTypes.string,
  subtitle: PropTypes.string,
  titleLink: PropTypes.string,
  cast: PropTypes.array,
  limit: PropTypes.number,
  showRoles: PropTypes.bool,
  onLoadMore: PropTypes.func,
  onRetry: PropTypes.func,
  hasMore: PropTypes.bool,
  isLoadingMore: PropTypes.bool,
  loading: PropTypes.bool,
  error: PropTypes.oneOfType([
    PropTypes.instanceOf(Error),
    PropTypes.string,
    PropTypes.object
  ])
};
