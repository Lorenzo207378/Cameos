import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import SpotlightCard from '../components/reactbits/SpotlightCard.jsx';
import { useTranslation } from '../contexts/LanguageContext.jsx';
import { APP_ROUTES } from '../utils/appRoutes.js';
import { useGoBack, useScrollToTop } from '../utils/dom/domUtils.js';
import sleepingChameleonUrl from '../assets/sleeping-chameleon.webp';
import '../css/pages/pageNotFound.css';

/**
 * Generic 404 / unavailable page used for malformed URIs, missing entities,
 * and recoverable full-page load errors when `onRetry` is provided.
 * @param {Object} [props]
 * @param {() => void} [props.onRetry]
 * @returns {import('react').ReactElement}
 */
export default function PageNotFound({ onRetry = undefined } = {}) {
  const { t } = useTranslation();
  const goBack = useGoBack(APP_ROUTES.home);
  const isErrorState = Boolean(onRetry);

  useScrollToTop('page-not-found');

  return (
    <section
      className="page-not-found d-flex flex-column flex-grow-1 align-items-center justify-content-center text-center w-100"
      aria-labelledby="page-not-found-title"
    >
      <div className="page-not-found-stage position-relative d-flex flex-column align-items-center w-100">
        {!isErrorState && (
          <img
            src={sleepingChameleonUrl}
            alt=""
            aria-hidden="true"
            width={512}
            height={350}
            decoding="async"
            className="page-not-found-chameleon d-block"
          />
        )}

        <SpotlightCard
          spotlightColor={isErrorState ? 'rgba(245, 158, 11, 0.2)' : 'rgba(16, 185, 129, 0.22)'}
          spotlightSize={280}
          intensity={0.2}
          borderGlow={0.65}
          className={`page-not-found-card glass-card card-border-primary text-center${isErrorState ? ' is-error' : ''}`}
        >
          <div
            className="d-flex flex-column align-items-center"
            role={isErrorState ? 'alert' : undefined}
          >

            {isErrorState ? (
              <i className="bi bi-wifi-off page-not-found-error-icon mb-2" aria-hidden="true" />
            ) : (
              <p className="page-not-found-code mb-2" aria-hidden="true">404</p>
            )}

            <h1 id="page-not-found-title" className="page-not-found-title fw-bold mb-2">
              {isErrorState ? t('common.error') : t('notFound.title')}
            </h1>

            <p className="page-not-found-description mx-auto mb-4">
              {isErrorState ? t('notFound.errorDescription') : t('notFound.description')}
            </p>

            <div className="d-flex flex-wrap align-items-center justify-content-center gap-2 w-100">
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="btn btn-success rounded-pill fw-semibold page-not-found-btn d-inline-flex align-items-center justify-content-center gap-2"
                >
                  <i className="bi bi-arrow-clockwise" aria-hidden="true" />
                  <span>{t('common.retry')}</span>
                </button>
              )}

              <Link
                to={APP_ROUTES.home}
                className={`btn ${isErrorState ? 'btn-outline-success' : 'btn-success'} rounded-pill fw-semibold page-not-found-btn d-inline-flex align-items-center justify-content-center gap-2`}
              >
                <i className="bi bi-house-door" aria-hidden="true" />
                <span>{t('notFound.backHome')}</span>
              </Link>

              <button
                type="button"
                onClick={goBack}
                className="btn btn-outline-success rounded-pill fw-semibold page-not-found-btn d-inline-flex align-items-center justify-content-center gap-2"
              >
                <i className="bi bi-arrow-left" aria-hidden="true" />
                <span>{t('detail.goBack')}</span>
              </button>
            </div>
          </div>
        </SpotlightCard>
      </div>
    </section>
  );
}

PageNotFound.propTypes = {
  onRetry: PropTypes.func
};
