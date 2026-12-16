import PropTypes from 'prop-types';
import { useState, useId } from 'react';
import { Dropdown } from 'react-bootstrap';
import { useLocation, useMatch, useNavigate } from 'react-router-dom';
import { useDevice } from '../../contexts/DeviceContext.jsx';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { APP_ROUTES } from '../../utils/appRoutes.js';
import { normalizeSearchRequest } from '../../utils/media/search.js';

/** @param {{initialQuery: string, initialFilter: string}} props */
function SearchInput({ initialQuery, initialFilter }) {
  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState(initialFilter);
  const [filterOpen, setFilterOpen] = useState(false);
  const { isMobile } = useDevice();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const searchMatch = useMatch(APP_ROUTES.search);
  const id = useId();
  /** @type {{value: string, label: string}[]} */
  const options = [
    { value: 'all', label: t('search.all') },
    { value: 'title', label: t('search.media') },
    { value: 'actor', label: t('search.actors') },
    { value: 'director', label: t('search.directors') }
  ];
  const selected = options.find((option) => option.value === filter) || options[0];

  const search = (selectedFilter) => {
    const request = normalizeSearchRequest(query, selectedFilter);
    if (!request.query) return;
    // Keep the originating page immediately before the current search in history.
    navigate(APP_ROUTES.searchQuery(request.query, request.filter), {
      replace: Boolean(searchMatch)
    });
  };

  const submit = (event) => {
    event.preventDefault();
    if (document.activeElement instanceof HTMLElement && event.currentTarget.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    search(filter);
  };

  return (
    <form role="search" onSubmit={submit}
      className="input-group navbar-search flex-nowrap">
      <button type="submit" className="navSearchBar-button px-2 px-md-3 d-flex align-items-center justify-content-center" aria-label={t('nav.searchAriaLabel')}>
        <i className="bi bi-search" aria-hidden="true" />
      </button>
      <input type="search" name="q" className="form-control input-navbar" value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={isMobile ? t('nav.searchPlaceholder') : t('nav.searchPlaceholderDesktop')}
        aria-label={t('nav.searchAriaLabel')} enterKeyHint="search" autoComplete="off" />
      <Dropdown align="end" show={filterOpen} onToggle={setFilterOpen} className="navbar-search-filter">
        <Dropdown.Toggle id={id} variant="dark" className="navbar-search-filter-toggle" aria-label={`${t('search.filterLabel')}: ${selected.label}`} title={selected.label}>
          <i className="bi bi-funnel d-md-none" aria-hidden="true" />
          <span className="d-none d-md-inline">{selected.label}</span>
        </Dropdown.Toggle>
        <Dropdown.Menu variant="dark">
          {options.map((option) => (
            <button
              type="button"
              key={option.value}
              aria-pressed={filter === option.value}
              className={`dropdown-item${filter === option.value ? ' active' : ''}`}
              onClick={() => {
                setFilterOpen(false);
                if (filter === option.value) return;

                setFilter(option.value);
                search(option.value);
              }}
            >
              {option.label}
            </button>
          ))}
        </Dropdown.Menu>
      </Dropdown>
    </form>
  );
}

SearchInput.propTypes = {
  initialQuery: PropTypes.string.isRequired,
  initialFilter: PropTypes.string.isRequired
};

export default function SearchBar() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const { query, filter } = normalizeSearchRequest(params.get('q') || '', params.get('filter') || 'all');
  return <SearchInput key={`${location.pathname}:${location.search}`} initialQuery={query} initialFilter={filter} />;
}
