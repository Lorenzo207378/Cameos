import { useOutletContext } from 'react-router-dom';
import { useTranslation } from '../contexts/LanguageContext.jsx';
import { useGoBack } from '../utils/dom/domUtils.js';
import { APP_ROUTES } from '../utils/appRoutes.js';

export default function SearchFriends() {
  const { t } = useTranslation();
  const goBack = useGoBack(APP_ROUTES.friends);
  const content = /** @type {import('react').ReactNode} */ (useOutletContext());

  return (
    <div className="friends-page friends-search-page w-100">
      <div className="friends-container w-100 mx-auto d-flex flex-column">
        <div className="friends-top-bar d-flex align-items-center justify-content-between gap-3 mb-3">
          <button
            type="button"
            onClick={goBack}
            className="btn btn-dark rounded-circle shadow-lg d-flex align-items-center justify-content-center border border-secondary border-opacity-50 back-btn flex-shrink-0"
            aria-label={t('detail.goBack')}
            title={t('detail.goBack')}
          >
            <i className="bi bi-arrow-left text-white" aria-hidden="true" />
          </button>
        </div>

        {content}
      </div>
    </div>
  );
}
