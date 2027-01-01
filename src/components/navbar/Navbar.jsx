import PropTypes from 'prop-types';
import { useState, useEffect } from 'react';
import { Link, useLocation, useMatch, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useDevice } from '../../contexts/DeviceContext.jsx';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import '../../css/components/navbar.css';
import SearchBar from './SearchBar.jsx';
import { APP_ROUTES } from '../../utils/appRoutes.js';
import { normalizeSearchRequest } from '../../utils/media/search.js';

const logoUrl = new URL('../../assets/app-icon.svg', import.meta.url).href;

function GlobalSearchBar() {
    const location = useLocation();
    const { isMobile } = useDevice();
    const { t } = useTranslation();
    const navigate = useNavigate();
    const searchMatch = useMatch(APP_ROUTES.search);

    const urlKey = `${location.pathname}:${location.search}`;
    const params = new URLSearchParams(location.search);
    const urlRequest = normalizeSearchRequest(params.get('q') || '', params.get('filter') || 'all');

    const [prevUrlKey, setPrevUrlKey] = useState(urlKey);
    const [query, setQuery] = useState(urlRequest.query);
    const [filter, setFilter] = useState(urlRequest.filter);

    if (urlKey !== prevUrlKey) {
        setPrevUrlKey(urlKey);
        setQuery(urlRequest.query);
        setFilter(urlRequest.filter);
    }

    const runSearch = (nextQuery, selectedFilter) => {
        const request = normalizeSearchRequest(nextQuery, selectedFilter);
        if (!request.query) return;
        // Mantiene in cronologia la pagina di partenza subito prima della ricerca.
        navigate(APP_ROUTES.searchQuery(request.query, request.filter), {
            replace: Boolean(searchMatch)
        });
    };

    const handleFilterChange = (nextFilter) => {
        setFilter(nextFilter);
        runSearch(query, nextFilter);
    };

    return (
        <SearchBar
            value={query}
            onChange={setQuery}
            onSearch={runSearch}
            filter={filter}
            onFilterChange={handleFilterChange}
            placeholder={isMobile ? t('nav.searchPlaceholder') : t('nav.searchPlaceholderDesktop')}
        />
    );
}

function NavbarAuthControls() {
    const { user, userProfile, loading } = useAuth();
    const { t } = useTranslation();
    const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);

    if (loading) return null;

    if (!user) {
        return (
            <Link
                className="btn btn-outline-light shadow-lg border-2 d-inline-flex align-items-center justify-content-center text-nowrap flex-shrink-0 navbar-login-btn"
                to={APP_ROUTES.login}
            >
                {t('nav.login')}
            </Link>
        );
    }

    const avatarUrl = userProfile?.photoURL || user?.photoURL || null;
    const displayName = userProfile?.username || user?.displayName || null;
    const isAvatarBroken = Boolean(avatarUrl && failedAvatarUrl === avatarUrl);
    const profileLabel = displayName ? `${t('profile.title')}: ${displayName}` : t('profile.title');

    return (
        <Link
            to={APP_ROUTES.profile}
            aria-label={profileLabel}
            className="text-white text-decoration-none d-flex align-items-center gap-md-2 flex-shrink-0"
        >
            {avatarUrl && !isAvatarBroken ? (
                <img
                    src={avatarUrl}
                    className="rounded-circle navbar-avatar navbar-avatar-img"
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    onError={() => setFailedAvatarUrl(avatarUrl)}
                />
            ) : (
                <div
                    aria-hidden="true"
                    className="rounded-circle bg-success text-white fw-bold d-flex align-items-center justify-content-center border border-white navbar-avatar navbar-avatar-fallback"
                >
                    {displayName ? displayName.charAt(0).toUpperCase() : 'U'}
                </div>
            )}
            <span className="small fw-semibold d-none d-xl-inline">{displayName || t('nav.user')}</span>
        </Link>
    );
}

export default function Navbar({ className = '' }) {
    const { t } = useTranslation();
    const { pathname: currentPath } = useLocation();

    const [isScrolled, setIsScrolled] = useState(false);

    useEffect(() => {
        const handleScroll = () => setIsScrolled(window.scrollY > 10);
        window.addEventListener('scroll', handleScroll, { passive: true });
        handleScroll();
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const normalizedPath = APP_ROUTES.normalizePath(currentPath);
    const isAuthPage = normalizedPath === APP_ROUTES.login;

    const isMoviesActive = APP_ROUTES.isMoviesHome(normalizedPath);
    const isSeriesActive = APP_ROUTES.isSeriesSection(normalizedPath);

    return (
        <nav
            aria-label={t('nav.main')}
            className={`navbar navbar-expand navbar-top-bar shadow-sm flex-nowrap navbar-safe-top${isScrolled ? ' navbar-scrolled' : ''}${className ? ` ${className}` : ''}`}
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
                        <GlobalSearchBar />
                    </div>
                )}

                <div className={`${isAuthPage ? 'ms-md-auto ' : ''}d-flex align-items-center gap-2 gap-md-3 flex-shrink-0`}>
                    <NavbarAuthControls />
                </div>
            </div>
        </nav>
    );
}

Navbar.propTypes = {
    className: PropTypes.string
};
