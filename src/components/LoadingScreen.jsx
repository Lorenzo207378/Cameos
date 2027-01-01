import { useTranslation } from '../contexts/LanguageContext.jsx';
import '../css/common/loadingScreen.css';

const logoUrl = new URL('../assets/app-icon.svg', import.meta.url).href;

// Schermata di caricamento a tutto schermo con logo Cameos e spinner.
export default function LoadingScreen() {
  const { t } = useTranslation();

  return (
    <div
      className="cameos-loading-screen position-relative w-100 flex-grow-1 d-flex flex-column align-items-center justify-content-center text-center px-3 pb-5"
      role="status"
    >
      <div className="cameos-loading-logo-frame d-flex align-items-center justify-content-center mb-4">
        <img
          src={logoUrl}
          alt="Cameos"
          width="48"
          height="48"
          className="cameos-loading-logo"
        />
      </div>

      <div
        className="cameos-loading-spinner spinner-border text-success mb-3"
        aria-hidden="true"
      />

      <span className="text-secondary fw-semibold fs-6">
        {t('common.loading')}
      </span>
    </div>
  );
}
