import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { APP_ROUTES } from '../../utils/appRoutes.js';
import SpotlightCard from '../reactbits/SpotlightCard.jsx';
import '../../css/pages/splitAccountPages.css';
import '../../css/pages/profile.css';

// Card mostrata nella pagina profilo quando l'utente non è autenticato.
export default function ProfileGuestCard({ onBack, className = '' }) {
  const { t } = useTranslation();

  return (
    <div className={`profile-page d-flex flex-column${className ? ` ${className}` : ''}`}>
      <div className="profile-container w-100 mx-auto d-flex flex-column flex-grow-1">
        <div className="profile-top-bar d-flex align-items-center mb-3">
          <button
            type="button"
            onClick={onBack}
            className="btn btn-dark rounded-circle shadow-lg d-flex align-items-center justify-content-center border border-secondary border-opacity-50 back-btn flex-shrink-0"
            aria-label={t('detail.goBack')}
            title={t('detail.goBack')}
          >
            <i className="bi bi-arrow-left text-white" aria-hidden="true" />
          </button>
        </div>
        <div className="d-flex justify-content-center align-items-center flex-grow-1">
          <SpotlightCard
            spotlightColor="rgba(16, 185, 129, 0.22)"
            spotlightSize={260}
            intensity={0.2}
            borderGlow={0.65}
            className="profile-guest-card glass-card text-center text-white"
          >
            <i className="bi bi-person-circle text-success d-block profile-guest-icon" aria-hidden="true" />
            <h1 className="h5 fw-bold profile-guest-title mb-2">{t('profile.notLoggedInTitle')}</h1>
            <p className="text-white-50 profile-guest-text">{t('profile.notLoggedInText')}</p>
            <Link to={APP_ROUTES.login} className="btn btn-success rounded-pill fw-semibold profile-guest-btn">
              {t('profile.loginBtn')}
            </Link>
          </SpotlightCard>
        </div>
      </div>
    </div>
  );
}

ProfileGuestCard.propTypes = {
  onBack: PropTypes.func.isRequired,
  className: PropTypes.string
};
