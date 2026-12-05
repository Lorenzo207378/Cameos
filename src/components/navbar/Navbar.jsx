import PropTypes from 'prop-types';
import { useState, useEffect } from 'react';
import { Link, matchPath, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import '../../css/components/navbar.css';
import SearchBar from './SearchBar.jsx';
import { APP_ROUTES } from '../../utils/appRoutes.js';

const logoUrl = new URL('../../assets/app-icon.svg', import.meta.url).href;
const FLUSH_NAVBAR_PATHS = [
    APP_ROUTES.homeRoot,
    APP_ROUTES.home,
    APP_ROUTES.movies,
    APP_ROUTES.series,
    APP_ROUTES.tv,
    APP_ROUTES.search,
    APP_ROUTES.profile,
    APP_ROUTES.profileReviews,
    APP_ROUTES.friends,
    ...Object.values(APP_ROUTES.patterns)
];

/**
 * Login / User Avatar control rendered in the navbar.
 * @param {Object} props
 * @param {Object|null} props.user
 * @param {boolean} props.loading
 * @param {string|null} props.avatarUrl
 * @param {boolean} props.isAvatarBroken
 * @param {string|null} props.displayName
 * @param {(url: string) => void} props.onAvatarError
 */
function NavbarAuthControls({
    user,
    loading,
    avatarUrl,
    isAvatarBroken,
    displayName,
    onAvatarError
}) {
    const { t } = useTranslation();
    if (loading) return null;

    if (!user) {
        return (
            <div className="navbar-nav flex-row gap-md-2 flex-shrink-0">
                <Link
                    className="btn btn-outline-light shadow-lg border-2 d-inline-flex align-items-center justify-content-center text-nowrap navbar-login-btn"
                    to={APP_ROUTES.login}
                >
                    {t('nav.login')}
                </Link>
            </div>
        );
    }

    return (
        <div className="navbar-nav flex-row gap-md-3 align-items-md-center flex-shrink-0">
            <Link
                to={APP_ROUTES.profile}
                className="text-white text-decoration-none d-flex align-items-center gap-md-2"
            >
                {avatarUrl && !isAvatarBroken ? (
                    <img
                        src={avatarUrl}
                        className="rounded-circle navbar-avatar navbar-avatar-img"
                        alt="avatar"
                        referrerPolicy="no-referrer"
                        onError={() => onAvatarError(avatarUrl)}
                    />
                ) : (
                    <div className="rounded-circle bg-success text-white fw-bold d-flex align-items-center justify-content-center border border-white navbar-avatar navbar-avatar-fallback">
                        {displayName ? displayName.charAt(0).toUpperCase() : 'U'}
                    </div>
                )}
                <span className="small fw-semibold d-none d-xl-inline">{displayName || t('nav.user')}</span>
            </Link>
        </div>
    );
}

NavbarAuthControls.propTypes = {
    user: PropTypes.object,
    loading: PropTypes.bool.isRequired,
    avatarUrl: PropTypes.string,
    isAvatarBroken: PropTypes.bool.isRequired,
    displayName: PropTypes.string,
    onAvatarError: PropTypes.func.isRequired
};

export default function Navbar() {
    const { user, userProfile, avatarDataUrl, loading } = useAuth();
    const { t } = useTranslation();
    const { pathname: currentPath } = useLocation();

    const [isScrolled, setIsScrolled] = useState(false);
    const [failedAvatarUrl, setFailedAvatarUrl] = useState(/** @type {string|null} */ (null));

    useEffect(() => {
        const handleScroll = () => {
            const scrolled = window.scrollY > 10;
            setIsScrolled((prev) => (prev !== scrolled ? scrolled : prev));
        };
        window.addEventListener('scroll', handleScroll, { passive: true });
        handleScroll();
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const avatarUrl = avatarDataUrl || userProfile?.photoURL || user?.photoURL || null;
    const displayName = userProfile?.username || user?.displayName || null;
    const isAuthPage = currentPath === APP_ROUTES.login;
    const isNoMarginBottom = FLUSH_NAVBAR_PATHS.some((path) => matchPath(path, currentPath));

    const isMoviesActive = APP_ROUTES.isMoviesHome(currentPath);
    const isSeriesActive = APP_ROUTES.isSeriesSection(currentPath);

    return (
        <nav
            aria-label={t('nav.main')}
            className={`navbar navbar-expand navbar-top-bar shadow-sm w-100 flex-nowrap sticky-top navbar-safe-top ${isScrolled ? 'navbar-scrolled' : ''} ${isNoMarginBottom ? 'mb-0' : 'mb-md-4'}`.trim()}
        >
            <div className="container-fluid d-flex align-items-center justify-content-between justify-content-md-start flex-nowrap px-2 px-md-4 gap-2 gap-md-0">
                <Link
                    to={APP_ROUTES.home}
                    aria-label={t('nav.brand')}
                    className="navbar-brand navbar-brand-link fw-bold flex-shrink-0 d-flex align-items-center gap-2 me-0 me-md-3 py-0 py-md-1"
                >
                    <img alt="" aria-hidden="true" src={logoUrl} width="32" height="32" className="d-inline-block align-top navbar-brand-logo" />
                    <span className={`navbar-brand-name${isAuthPage ? '' : ' navbar-brand-name--with-search'}`}>
                        {t('nav.brand')}
                    </span>
                </Link>

                <div
                    className={`navbar-nav nav-underline d-none d-md-flex flex-row gap-3 ms-3 flex-shrink-0 ${isAuthPage ? 'invisible' : ''}`}
                >
                    <Link
                        className={`nav-link ${isMoviesActive ? 'active text-white fw-bold' : ''}`}
                        aria-current={isMoviesActive ? 'page' : undefined}
                        to={APP_ROUTES.home}
                    >
                        {t('nav.movies')}
                    </Link>
                    <Link
                        className={`nav-link ${isSeriesActive ? 'active text-white fw-bold' : ''}`}
                        aria-current={isSeriesActive ? 'page' : undefined}
                        to={APP_ROUTES.series}
                    >
                        {t('nav.tvSeries')}
                    </Link>
                </div>

                {!isAuthPage && (
                    <div className="navbar-search-wrapper d-flex justify-content-center align-items-center min-w-0">
                        <SearchBar />
                    </div>
                )}

                <div className={`${isAuthPage ? 'ms-md-auto ' : ''}d-flex align-items-center gap-2 gap-md-3 flex-shrink-0`}>
                    <NavbarAuthControls
                        user={user}
                        loading={loading}
                        avatarUrl={avatarUrl}
                        isAvatarBroken={Boolean(avatarUrl && failedAvatarUrl === avatarUrl)}
                        displayName={displayName}
                        onAvatarError={setFailedAvatarUrl}
                    />
                </div>
            </div>
        </nav>
    );
}
