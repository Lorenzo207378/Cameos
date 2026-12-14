import PropTypes from 'prop-types';
import { useId } from 'react';
import { useModal } from '../../utils/dom/domUtils.js';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import MediaProviders from './MediaProviders.jsx';
import '../../css/media/mediaProvidersSection.css';
import '../../css/common/mediaIconButton.css';

/**
 * Watch providers section.
 * Renders the available options blocks (MediaProviders) with clean spacing,
 * without extra cards or footers on desktop, or as a modal overlay on mobile.
 *
 * @param {Object} props
 * @param {Object} props.media - Movie or Series model instance
 * @param {boolean} [props.isModal=false] - Whether to render as an overlay modal
 * @param {boolean} [props.isOpen=false] - Open status for modal mode
 * @param {() => void} [props.onClose] - Callback when modal is closed
 */
export default function MediaProvidersSection({ media, isModal = false, isOpen = false, onClose }) {
  const { t } = useTranslation();

  const titleId = useId();
  const dialogRef = useModal(Boolean(media) && isModal && isOpen, onClose);
  /** @type {Array<{ key: string, label?: string, badgeClass?: string, items?: Array<any> }>} */
  const categories = media?.watchProviders || [];

  if (!media || (isModal && !isOpen) || (!isModal && !categories.length)) return null;

  const categoryMeta = {
    subscription: { label: t('detail.subscription'), badgeClass: 'bg-primary' },
    freeStream: { label: t('detail.freeStream'), badgeClass: 'bg-success' },
    rent: { label: t('detail.rent'), badgeClass: 'bg-info text-dark' },
    buy: { label: t('detail.buy'), badgeClass: 'bg-secondary' }
  };

  const renderProviders = () => categories.map(({ key, label, badgeClass, ...category }) => (
    <MediaProviders
      key={key}
      label={categoryMeta[key]?.label || label}
      badgeClass={categoryMeta[key]?.badgeClass || badgeClass}
      {...category}
    />
  ));

  // Modal mode for mobile overlay
  if (isModal) {
    return (
      <dialog ref={dialogRef} className="media-providers-modal-backdrop m-0 border-0 w-100 h-100 p-3" aria-labelledby={titleId}>
        <div
          className="media-providers-modal-card glass-card rounded-4 p-3 p-md-4 shadow-lg position-relative"
        >
          <div className="d-flex justify-content-between align-items-center mb-3">
            <span id={titleId} className="text-white fw-semibold small text-uppercase letter-spacing-1">
              {t('detail.platforms')}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="media-icon-button"
              aria-label={t('common.close')}
              title={t('common.close')}
            >
              <i className="bi bi-x-lg" aria-hidden="true" />
            </button>
          </div>

          <div className="media-providers-modal-body">
            {categories.length > 0 ? (
              <div className="media-providers-section d-flex flex-column gap-1">{renderProviders()}</div>
            ) : (
              <div className="py-2 text-center text-secondary small">
                <i className="bi bi-tv me-2 text-warning fs-5 align-middle" aria-hidden="true" />
                <span>{t('detail.noProvidersAvailable')}</span>
              </div>
            )}
          </div>
        </div>
      </dialog>
    );
  }

  // Inline render for desktop / tablet con glass-card secondaria meno prominente
  return (
    <div className="glass-card rounded-3 media-providers-section d-flex flex-column gap-1 media-providers-card">
      {renderProviders()}
    </div>
  );
}

MediaProvidersSection.propTypes = {
  media: PropTypes.object,
  isModal: PropTypes.bool,
  isOpen: PropTypes.bool,
  onClose: PropTypes.func
};
