import PropTypes from 'prop-types';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { formatDate } from '../../utils/formatters/itemFormatters.js';
import FriendCard from './FriendCard.jsx';

/**
 * FriendRequestList
 * Elenco condiviso per richieste di amicizia ricevute e inviate.
 * @param {Object} props
 * @param {Array<import('../../models/FriendRequest.js').FriendRequest>} props.requests
 * @param {'incoming'|'outgoing'} props.variant
 * @param {(requestId: string) => (void|Promise<any>)} props.onDismiss
 * @param {(request: import('../../models/FriendRequest.js').FriendRequest) => (void|Promise<any>)} [props.onAccept]
 * @param {boolean} props.disabled
 * @returns {import('react').JSX.Element}
 */
export default function FriendRequestList({
  requests,
  variant,
  onDismiss,
  onAccept,
  disabled
}) {
  const { t, normalizedLang, formatTranslation } = useTranslation();
  const incoming = variant === 'incoming';
  const heading = incoming ? t('social.receivedRequestsTab') : t('social.sentRequestsTab');
  const emptyLabel = incoming ? t('social.noIncomingRequests') : t('social.noPendingRequests');
  const emptyIcon = incoming ? 'bi-ticket-perforated' : 'bi-send-check';
  const emptyEmblemClass = incoming ? 'friends-empty-emblem-amber' : 'friends-empty-emblem-muted';

  return (
    <section>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h3 className="text-white fw-bold mb-0 friends-section-title">{heading}</h3>
        <span className="text-white-50 friends-section-count">({requests.length})</span>
      </div>

      {requests.length === 0 ? (
        <div className="friends-editorial-empty">
          <div className={`friends-empty-emblem d-inline-flex align-items-center justify-content-center mb-3 ${emptyEmblemClass}`} aria-hidden="true">
            <i className={`bi ${emptyIcon}`} />
          </div>
          <p className="mb-0 text-white fw-semibold friends-state-text">{emptyLabel}</p>
        </div>
      ) : (
        <div className="friends-grid">
          {requests.map(/** @returns {import('react').JSX.Element} */ (req) => {
            const uid = incoming ? req.fromUid : req.toUid;
            const username = incoming ? req.fromUsername : req.toUsername;
            const photoURL = incoming ? req.fromPhotoURL : req.toPhotoURL;
            const date = formatDate(req.createdAt, normalizedLang, { day: '2-digit', month: '2-digit', year: 'numeric' });

            return (
              <FriendCard
                key={req.id}
                uid={uid}
                name={username || uid || t('social.friendFallback')}
                photoURL={photoURL}
                subtitle={formatTranslation(t('social.sentOn'), { date })}
                variant={variant}
                onDismiss={() => onDismiss(req.id)}
                onAccept={incoming && onAccept ? () => onAccept(req) : undefined}
                disabled={disabled}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}

FriendRequestList.propTypes = {
  requests: PropTypes.array.isRequired,
  variant: PropTypes.oneOf(['incoming', 'outgoing']).isRequired,
  onDismiss: PropTypes.func.isRequired,
  onAccept: PropTypes.func,
  disabled: PropTypes.bool.isRequired
};
