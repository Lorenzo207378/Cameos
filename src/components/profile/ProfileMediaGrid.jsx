import PropTypes from 'prop-types';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import MediaCarousel from '../media/MediaCarousel.jsx';

// Carosello misto dei contenuti profilo (film, serie, stagioni ed episodi) con stati vuoti ed errore.
export default function ProfileMediaGrid({
  title = '',
  titleLink,
  items = [],
  loading = false,
  error = null,
  isOffline = false,
  loadingLabel = '',
  errorLabel = '',
  emptyLabel = '',
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
  onRetry,
  className = ''
}) {
  const { t } = useTranslation();

  if (items.length === 0 && (loading || error || !hasMore)) {
    const isErrorState = !loading && Boolean(error);
    const stateClassName = `glass-panel profile-state-box${isErrorState ? ' is-error' : ''}${className ? ` ${className}` : ''}`;
    const role = loading ? 'status' : (isErrorState ? 'alert' : undefined);

    return (
      <div className={stateClassName} role={role}>
        {loading ? (
          <>
            <span className="spinner-border spinner-border-sm text-success me-2" aria-hidden="true" />
            <span className="profile-state-text">{loadingLabel}</span>
          </>
        ) : isErrorState ? (
          <>
            <i
              className={`bi ${isOffline ? 'bi-wifi-off' : 'bi-exclamation-triangle'} d-block profile-state-icon mb-2`}
              aria-hidden="true"
            />
            <p className="mb-0 profile-state-text">{errorLabel || t('common.error')}</p>
            {onRetry && (
              <button type="button" className="btn btn-outline-success btn-sm rounded-pill mt-3" onClick={onRetry}>
                {t('common.retry')}
              </button>
            )}
          </>
        ) : (
          <>
            <i className="bi bi-collection text-secondary d-block profile-state-icon mb-2" aria-hidden="true" />
            <p className="mb-0 profile-state-text">{emptyLabel}</p>
          </>
        )}
      </div>
    );
  }

  return (
    <MediaCarousel
      title={title}
      titleLink={titleLink}
      items={items}
      type="mixed"
      rows={2}
      showRating={false}
      hasMore={hasMore}
      isLoadingMore={isLoadingMore}
      error={error}
      onLoadMore={onLoadMore}
      onRetry={onRetry}
      className={className}
    />
  );
}

ProfileMediaGrid.propTypes = {
  title: PropTypes.string,
  titleLink: PropTypes.string,
  items: PropTypes.array,
  loading: PropTypes.bool,
  error: PropTypes.oneOfType([
    PropTypes.instanceOf(Error),
    PropTypes.string,
    PropTypes.object
  ]),
  isOffline: PropTypes.bool,
  loadingLabel: PropTypes.string,
  errorLabel: PropTypes.string,
  emptyLabel: PropTypes.string,
  hasMore: PropTypes.bool,
  isLoadingMore: PropTypes.bool,
  onLoadMore: PropTypes.func,
  onRetry: PropTypes.func,
  className: PropTypes.string
};
