import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "../../contexts/LanguageContext.jsx";
import { APP_ROUTES } from "../../utils/appRoutes.js";
import '../../css/components/navbar.css';

const SERIES_CATALOG_PATHS = new Set([APP_ROUTES.series, APP_ROUTES.tv]);

export default function BottomNavbar() {
    const location = useLocation();
    const currentPath = location.pathname;
    const { t } = useTranslation();

    const normalizedPath = APP_ROUTES.normalizePath(currentPath);
    const isFilmsCatalog = APP_ROUTES.isMoviesHome(normalizedPath);
    const isSeriesCatalog = SERIES_CATALOG_PATHS.has(normalizedPath);

    if (!isFilmsCatalog && !isSeriesCatalog) {
        return null;
    }

    const navItems = [
        { id: "films", label: t('nav.movies'), to: APP_ROUTES.home, icon: "bi-camera-reels", isActive: !isSeriesCatalog },
        { id: "series", label: t('nav.tvSeries'), to: APP_ROUTES.series, icon: "bi-tv", isActive: isSeriesCatalog }
    ];

    return (
        <nav
            aria-label={t('nav.media')}
            className="nav floating-bottom-navbar d-flex d-md-none flex-row flex-nowrap align-items-center justify-content-center gap-2"
        >
            {navItems.map((item) => (
                <div key={item.id} className="nav-item">
                    <Link
                        to={item.to}
                        aria-label={item.label}
                        aria-current={item.isActive ? 'page' : undefined}
                        className={`nav-link floating-bottom-nav-link d-flex flex-column align-items-center justify-content-center px-2 py-1 ${
                            item.isActive ? 'active' : ''
                        }`.trim()}
                    >
                        <i
                            aria-hidden="true"
                            className={`bi ${item.isActive ? `${item.icon}-fill` : item.icon} floating-bottom-nav-icon`}
                        />
                        {item.isActive && (
                            <span className="floating-bottom-nav-label">{item.label}</span>
                        )}
                    </Link>
                </div>
            ))}
        </nav>
    );
}
