import PropTypes from 'prop-types';
import { useId } from 'react';
import { useTranslation } from '../contexts/LanguageContext.jsx';
import { useElementOuterHeight, useModal } from '../utils/dom/domUtils.js';
import '../css/common/confirmDialog.css';

/**
 * Compact opaque top confirmation dialog replacing native browser confirm() prompts.
 * Anchors right below the sticky top navbar without dimming the page behind.
 * @param {Object} props
 * @param {boolean} [props.isOpen=false]
 * @param {import('react').ReactNode} props.message
 * @param {() => void} props.onConfirm
 * @param {() => void} props.onCancel
 * @returns {import('react').JSX.Element|null}
 */
export default function ConfirmDialog({
  isOpen = false,
  message,
  onConfirm,
  onCancel
}) {
  const { t } = useTranslation();
  const messageId = useId();
  const dialogRef = useModal(isOpen, onCancel);
  const navbarOffset = useElementOuterHeight('.navbar-top-bar', isOpen);

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={messageId}
      className="confirm-dialog-backdrop m-0 border-0 w-100 h-100 px-3"
      style={/** @type {import('react').CSSProperties} */ ({ '--confirm-navbar-offset': `${navbarOffset}px` })}
    >
      <div className="confirm-dialog-card d-flex flex-column gap-2 rounded-4 p-3">
        <div className="d-flex align-items-start gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="btn confirm-dialog-close p-0 border-0 flex-shrink-0"
            aria-label={t('common.close')}
          >
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>

          <p id={messageId} className="confirm-dialog-message mb-0 min-w-0">
            {message}
          </p>
        </div>

        <div className="d-flex justify-content-end align-items-center gap-2">
          <button
            type="button"
            onClick={onConfirm}
            className="btn btn-sm btn-success confirm-dialog-btn rounded-2 fw-semibold"
          >
            {t('common.yes')}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="btn btn-sm confirm-dialog-btn confirm-dialog-btn--cancel rounded-2 fw-semibold"
          >
            {t('common.no')}
          </button>
        </div>
      </div>
    </dialog>
  );
}

ConfirmDialog.propTypes = {
  isOpen: PropTypes.bool,
  message: PropTypes.node.isRequired,
  onConfirm: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired
};
