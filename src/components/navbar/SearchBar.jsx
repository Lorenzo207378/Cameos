import PropTypes from 'prop-types';
import { useId } from 'react';
import { Dropdown } from 'react-bootstrap';
import { useTranslation } from '../../contexts/LanguageContext.jsx';

// Barra di ricerca controllata; mostra il menu filtri solo se viene passato onFilterChange.
export default function SearchBar({
  value,
  onChange,
  onSearch,
  filter = 'all',
  onFilterChange,
  placeholder = '',
  className = '',
  onClear,
  submitDisabled = false
}) {
  const { t } = useTranslation();
  const id = useId();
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
    onSearch(value, filter);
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
        aria-label={placeholder}
      >
        <i className="bi bi-search" aria-hidden="true" />
      </button>
      <input
        type="search"
        name="q"
        className="form-control input-navbar"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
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
      {onFilterChange && (
        <Dropdown align="end" className="navbar-search-filter">
          <Dropdown.Toggle
            id={id}
            variant="dark"
            className="navbar-search-filter-toggle"
            aria-label={`${t('search.filterLabel')}: ${selected.label}`}
            title={selected.label}
          >
            <i className="bi bi-funnel d-md-none" aria-hidden="true" />
            <span className="d-none d-md-inline">{selected.label}</span>
          </Dropdown.Toggle>
          <Dropdown.Menu variant="dark">
            {options.map((option) => (
              <Dropdown.Item
                as="button"
                type="button"
                key={option.value}
                active={filter === option.value}
                aria-pressed={filter === option.value}
                onClick={() => {
                  if (option.value !== filter) onFilterChange(option.value);
                }}
              >
                {option.label}
              </Dropdown.Item>
            ))}
          </Dropdown.Menu>
        </Dropdown>
      )}
    </form>
  );
}

SearchBar.propTypes = {
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func.isRequired,
  onSearch: PropTypes.func.isRequired,
  filter: PropTypes.string,
  onFilterChange: PropTypes.func,
  placeholder: PropTypes.string,
  className: PropTypes.string,
  onClear: PropTypes.func,
  submitDisabled: PropTypes.bool
};
