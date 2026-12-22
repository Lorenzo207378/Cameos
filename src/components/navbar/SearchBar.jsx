import PropTypes from 'prop-types';
import { useState, useId } from 'react';
import { Dropdown } from 'react-bootstrap';
import { useLocation, useMatch, useNavigate } from 'react-router-dom';
import { useDevice } from '../../contexts/DeviceContext.jsx';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { APP_ROUTES } from '../../utils/appRoutes.js';
import { normalizeSearchRequest } from '../../utils/media/search.js';

/**
 * Shared search input bar used globally in Navbar (with filter dropdown)
 * and reused in controlled mode without filter (e.g. user search).
 * @param {Object} props
 * @param {string} props.value
 * @param {(nextValue: string) => void} props.onValueChange
 * @param {(query: string, filter: string) => void} props.onSubmitQuery
 * @param {string} [props.filter='all']
 * @param {(nextFilter: string) => void} [props.onFilterChange]
 * @param {boolean} [props.showFilter=true]
 * @param {string} [props.placeholder='']
 * @param {string} [props.ariaLabel='']
 * @param {string} [props.className='']
 * @param {import('react').RefObject<HTMLInputElement|null>} [props.inputRef]
 * @param {() => void} [props.onClear]
 * @param {() => void} [props.onFocus]
 * @param {() => void} [props.onClick]
 * @param {boolean} [props.submitDisabled=false]
 */
function SearchBarForm({
  value,
  onValueChange,
  onSubmitQuery,
  filter = 'all',
  onFilterChange = undefined,
  showFilter = true,
  placeholder = '',
  ariaLabel = '',
  className = '',
  inputRef = undefined,
  onClear = undefined,
  onFocus = undefined,
  onClick = undefined,
  submitDisabled = false
}) {
  const [filterOpen, setFilterOpen] = useState(false);
  const { t } = useTranslation();
  const id = useId();
  /** @type {{value: string, label: string}[]} */
  const options = [
    { value: 'all', label: t('search.all') },
    { value: 'title', label: t('search.media') },
    { value: 'actor', label: t('search.actors') },
    { value: 'director', label: t('search.directors') }
  ];
  const selected = options.find((option) => option.value === filter) || options[0];

  const handleSubmit = (event) => {
    event.preventDefault();
    if (document.activeElement instanceof HTMLElement && event.currentTarget.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    onSubmitQuery(value, filter);
  };

  return (
    <form
      role="search"
      onSubmit={handleSubmit}
      className={`input-group navbar-search flex-nowrap${className ? ` ${className}` : ''}`}
    >
      <button
        type="submit"
        disabled={submitDisabled}
        className="navSearchBar-button d-flex align-items-center justify-content-center"
        aria-label={ariaLabel}
      >
        <i className="bi bi-search" aria-hidden="true" />
      </button>
      <input
        ref={inputRef}
        type="search"
        name="q"
        className="form-control input-navbar"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        onFocus={onFocus}
        onClick={onClick}
        placeholder={placeholder}
        aria-label={ariaLabel}
        enterKeyHint="search"
        autoComplete="off"
      />
      {onClear && value.trim() && (
        <button
          type="button"
          className="btn bg-transparent border-0 pe-2 text-white-50 d-flex align-items-center"
          aria-label={t('common.close')}
          onClick={onClear}
        >
          <i className="bi bi-x-lg" aria-hidden="true" />
        </button>
      )}
      {showFilter && (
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
                  onFilterChange?.(option.value);
                }}
              >
                {option.label}
              </button>
            ))}
          </Dropdown.Menu>
        </Dropdown>
      )}
    </form>
  );
}

/** @param {{initialQuery: string, initialFilter: string}} props */
function GlobalSearchInput({ initialQuery, initialFilter }) {
  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState(initialFilter);
  const { isMobile } = useDevice();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const searchMatch = useMatch(APP_ROUTES.search);

  const runSearch = (nextQuery, selectedFilter) => {
    const request = normalizeSearchRequest(nextQuery, selectedFilter);
    if (!request.query) return;
    // Keep the originating page immediately before the current search in history.
    navigate(APP_ROUTES.searchQuery(request.query, request.filter), {
      replace: Boolean(searchMatch)
    });
  };

  return (
    <SearchBarForm
      value={query}
      onValueChange={setQuery}
      onSubmitQuery={runSearch}
      filter={filter}
      onFilterChange={(nextFilter) => {
        setFilter(nextFilter);
        runSearch(query, nextFilter);
      }}
      placeholder={isMobile ? t('nav.searchPlaceholder') : t('nav.searchPlaceholderDesktop')}
      ariaLabel={t('nav.searchAriaLabel')}
    />
  );
}

function GlobalSearchBar() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const { query, filter } = normalizeSearchRequest(params.get('q') || '', params.get('filter') || 'all');
  return <GlobalSearchInput key={`${location.pathname}:${location.search}`} initialQuery={query} initialFilter={filter} />;
}

/**
 * SearchBar
 * Without `onSearch`, acts as the global URL-synced navbar search bar with filter dropdown.
 * With `onSearch`, acts as a controlled reusable search bar (e.g. user discovery without filter).
 * @param {Object} [props={}]
 * @param {string} [props.value]
 * @param {(nextValue: string) => void} [props.onChange]
 * @param {(query: string, filter: string) => void} [props.onSearch]
 * @param {boolean} [props.showFilter=true]
 * @param {string} [props.placeholder]
 * @param {string} [props.ariaLabel]
 * @param {string} [props.className]
 * @param {import('react').RefObject<HTMLInputElement|null>} [props.inputRef]
 * @param {() => void} [props.onClear]
 * @param {() => void} [props.onFocus]
 * @param {() => void} [props.onClick]
 * @param {boolean} [props.submitDisabled]
 */
export default function SearchBar({
  value = undefined,
  onChange = undefined,
  onSearch = undefined,
  showFilter = true,
  placeholder = '',
  ariaLabel = '',
  className = '',
  inputRef = undefined,
  onClear = undefined,
  onFocus = undefined,
  onClick = undefined,
  submitDisabled = false
} = {}) {
  if (typeof onSearch === 'function') {
    return (
      <SearchBarForm
        value={value ?? ''}
        onValueChange={onChange ?? (() => {})}
        onSubmitQuery={onSearch}
        showFilter={showFilter}
        placeholder={placeholder}
        ariaLabel={ariaLabel || placeholder}
        className={className}
        inputRef={inputRef}
        onClear={onClear}
        onFocus={onFocus}
        onClick={onClick}
        submitDisabled={submitDisabled}
      />
    );
  }
  return <GlobalSearchBar />;
}

SearchBarForm.propTypes = {
  value: PropTypes.string.isRequired,
  onValueChange: PropTypes.func.isRequired,
  onSubmitQuery: PropTypes.func.isRequired,
  filter: PropTypes.string,
  onFilterChange: PropTypes.func,
  showFilter: PropTypes.bool,
  placeholder: PropTypes.string,
  ariaLabel: PropTypes.string,
  className: PropTypes.string,
  inputRef: PropTypes.oneOfType([
    PropTypes.func,
    PropTypes.shape({ current: PropTypes.any })
  ]),
  onClear: PropTypes.func,
  onFocus: PropTypes.func,
  onClick: PropTypes.func,
  submitDisabled: PropTypes.bool
};

GlobalSearchInput.propTypes = {
  initialQuery: PropTypes.string.isRequired,
  initialFilter: PropTypes.string.isRequired
};

SearchBar.propTypes = {
  value: PropTypes.string,
  onChange: PropTypes.func,
  onSearch: PropTypes.func,
  showFilter: PropTypes.bool,
  placeholder: PropTypes.string,
  ariaLabel: PropTypes.string,
  className: PropTypes.string,
  inputRef: PropTypes.oneOfType([
    PropTypes.func,
    PropTypes.shape({ current: PropTypes.any })
  ]),
  onClear: PropTypes.func,
  onFocus: PropTypes.func,
  onClick: PropTypes.func,
  submitDisabled: PropTypes.bool
};
