import PropTypes from 'prop-types';
import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModal } from '../../utils/dom/domUtils.js';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import MediaProviders from './MediaProviders.jsx';
import '../../css/media/mediaProvidersSection.css';
import '../../css/common/mediaIconButton.css';

/**
 * Watch providers section.
 * Renders provider blocks inline on desktop/tablet, or a trigger pill with a portaled modal on mobile.
 * @param {Object} props
 * @param {Object} props.media - Movie or Series model instance
 * @param {boolean} [props.isModal=false] - Whether to render as mobile trigger + overlay modal
 */
export default function MediaProvidersSection({ media, isModal = false }) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const titleId = useId();
  const closeModal = () => setIsOpen(false);
  const dialogRef = useModal(Boolean(media) && isModal && isOpen, closeModal);
  /** @type {Array<{ key: string, items: Array<import('../../models/WatchProvider.js').WatchProvider> }>} */
  const categories = media?.watchProviders || [];

  if (!media || (!isModal && !categories.length)) return null;

  const categoryMeta = {
    subscription: { label: t('detail.subscription'), badgeClass: 'bg-primary' },
    freeStream: { label: t('detail.freeStream'), badgeClass: 'bg-success' },
    rent: { label: t('detail.rent'), badgeClass: 'bg-info text-dark' },
    buy: { label: t('detail.buy'), badgeClass: 'bg-secondary' }
  };

  /** @type {Array<import('react').JSX.Element>} */
  const providerBlocks = categories.map(({ key, items }) => (
    <MediaProviders
      key={key}
      label={categoryMeta[key].label}
      badgeClass={categoryMeta[key].badgeClass}
      items={items}
    />
  ));

  if (isModal) {
    return (
      <>
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="media-pref-platforms-btn"
          aria-label={t('detail.platforms')}
        >
          <i className="bi bi-tv text-success" aria-hidden="true" />
          <span>{t('detail.platforms')}</span>
        </button>

        {isOpen && typeof document !== 'undefined' && createPortal(
          <dialog ref={dialogRef} className="media-providers-modal-backdrop m-0 border-0 w-100 h-100 p-3" aria-labelledby={titleId}>
            <div className="media-providers-modal-card glass-card rounded-4 p-3 p-md-4 shadow-lg position-relative">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <span id={titleId} className="text-white fw-semibold small text-uppercase letter-spacing-1">
                  {t('detail.platforms')}
                </span>
                <button
                  type="button"
                  onClick={closeModal}
                  className="media-icon-button"
                  aria-label={t('common.close')}
                  title={t('common.close')}
                >
                  <i className="bi bi-x-lg" aria-hidden="true" />
                </button>
              </div>

              <div className="media-providers-modal-body">
                {categories.length > 0 ? (
                  <div className="media-providers-section d-flex flex-column gap-1">{providerBlocks}</div>
                ) : (
                  <div className="py-2 text-center text-secondary small">
                    <i className="bi bi-tv me-2 text-warning fs-5 align-middle" aria-hidden="true" />
                    <span>{t('detail.noProvidersAvailable')}</span>
                  </div>
                )}
              </div>
            </div>
          </dialog>,
          document.body
        )}
      </>
    );
  }

  return (
    <div className="glass-card rounded-3 media-providers-section d-flex flex-column gap-1 media-providers-card">
      {providerBlocks}
    </div>
  );
}

MediaProvidersSection.propTypes = {
  media: PropTypes.object,
  isModal: PropTypes.bool
};
