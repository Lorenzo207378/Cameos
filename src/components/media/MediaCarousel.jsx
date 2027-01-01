import PropTypes from 'prop-types';
import CarouselHeading from '../CarouselHeading.jsx';
import Carousel from '../Carousel.jsx';
import MediaCard from './MediaCard.jsx';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { APP_ROUTES } from '../../utils/appRoutes.js';
import { getMediaTargetKey } from '../../utils/media/mediaReference.js';
import '../../css/media/mediaCarousel.css';

const SKELETON_INDICES = [0, 1, 2, 3, 4, 5, 6, 7];

/**
 * Carosello orizzontale di card multimediali con errori, retry e paginazione on-demand.
 * @param {Object} props
 * @param {string} props.title
 * @param {string} [props.subtitle]
 * @param {string} [props.categoryKey]
 * @param {string} [props.titleLink]
 * @param {Array<Object>} [props.items]
 * @param {'movie'|'tv'|'mixed'} [props.type='movie']
 * @param {1|2} [props.rows=1]
 * @param {boolean} [props.upcoming=false]
 * @param {boolean} [props.showRating=true]
 * @param {() => *} [props.onLoadMore]
 * @param {() => *} [props.onRetry]
 * @param {boolean} [props.hasMore=false]
 * @param {boolean} [props.isLoadingMore=false]
 * @param {boolean} [props.loading=false]
 * @param {string|Object|null} [props.error=null]
 * @param {string} [props.className='']
 */
export default function MediaCarousel({
  title,
  subtitle,
  categoryKey,
  titleLink,
  items = [],
  type = 'movie',
  rows = 1,
  upcoming = false,
  showRating = true,
  onLoadMore,
  onRetry,
  hasMore = false,
  isLoadingMore = false,
  loading = false,
  error = null,
  className = ''
}) {
  const { t } = useTranslation();

  const targetLink = categoryKey ? APP_ROUTES.category(type, categoryKey) : titleLink;
  const retry = hasMore && onLoadMore ? onLoadMore : onRetry;

  if (!items.length) {
    if (!loading && !error && !(hasMore && onLoadMore)) return null;
    return (
      <section className={`media-carousel${className ? ` ${className}` : ''}`} aria-busy={loading} data-catalog-loading={loading && !error}>
        <CarouselHeading title={title} subtitle={subtitle} titleLink={targetLink} />
        {error ? (
          <div className="d-flex flex-column align-items-start gap-2 py-2" role="alert">
            <p className="text-warning mb-0">{t('common.error')}</p>
            {retry && (
              <button type="button" className="btn btn-outline-success rounded-pill" onClick={retry}>
                {t('common.retry')}
              </button>
            )}
          </div>
        ) : loading ? (
          <>
            <span role="status" className="visually-hidden">{t('common.loading')}</span>
            <div className="catalog-placeholder-track d-flex overflow-hidden" aria-hidden="true">
              {SKELETON_INDICES.map((index) => (
                <div className="media-carousel-item" key={index}>
                  <div className="media-card-poster catalog-placeholder" />
                  <div className="catalog-placeholder-title" />
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="py-2">
            <button
              type="button"
              className="btn btn-outline-success rounded-pill d-inline-flex align-items-center gap-2"
              onClick={onLoadMore}
              disabled={isLoadingMore}
            >
              {isLoadingMore && <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />}
              {isLoadingMore ? t('common.loading') : t('search.more')}
            </button>
          </div>
        )}
      </section>
    );
  }

  return (
    <>
      <Carousel
        className={`media-carousel${className ? ` ${className}` : ''}`}
        headerClassName="align-items-end mb-1"
        trackClassName={`${rows === 2 ? 'media-carousel-track-two-rows' : 'media-carousel-track'} pt-1 pb-2`}
        itemCount={items.length}
        onLoadMore={onLoadMore}
        hasMore={hasMore}
        isLoadingMore={isLoadingMore}
        header={<CarouselHeading title={title} subtitle={subtitle} titleLink={targetLink} />}
      >
        {items.map((item) => (
          <div key={getMediaTargetKey(item)} className="media-carousel-item">
            <MediaCard
              item={item}
              showType={type === 'mixed'}
              showRating={showRating}
              upcoming={upcoming}
            />
          </div>
        ))}
      </Carousel>

      {error && (
        <div className="d-flex align-items-center gap-2 mt-1" role="alert">
          <span className="text-warning small">{t('common.error')}</span>
          {retry && (
            <button type="button" className="btn btn-sm btn-outline-success rounded-pill" onClick={retry}>
              {t('common.retry')}
            </button>
          )}
        </div>
      )}
    </>
  );
}

MediaCarousel.propTypes = {
  title: PropTypes.string.isRequired,
  subtitle: PropTypes.string,
  categoryKey: PropTypes.string,
  titleLink: PropTypes.string,
  items: PropTypes.array,
  type: PropTypes.oneOf(['movie', 'tv', 'mixed']),
  rows: PropTypes.oneOf([1, 2]),
  upcoming: PropTypes.bool,
  showRating: PropTypes.bool,
  onLoadMore: PropTypes.func,
  onRetry: PropTypes.func,
  hasMore: PropTypes.bool,
  isLoadingMore: PropTypes.bool,
  loading: PropTypes.bool,
  error: PropTypes.oneOfType([
    PropTypes.instanceOf(Error),
    PropTypes.string,
    PropTypes.object
  ]),
  className: PropTypes.string
};
