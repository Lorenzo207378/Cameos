import PropTypes from 'prop-types';
import { useId, useState } from 'react';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import '../../css/actor/actorBiography.css';

/**
 * PersonBiography
 * Sezione espandibile con la biografia dell'attore/personaggio.
 * @param {Object} props
 * @param {Object|null} props.person
 * @param {string} [props.className='']
 * @returns {import('react').ReactElement|null}
 */
export default function PersonBiography({ person, className = '' }) {
  const { t } = useTranslation();
  const [isBioExpanded, setIsBioExpanded] = useState(false);
  const bioId = useId();
  if (!person) return null;

  const bioText = person.biography || t('detail.bioUnavailable');
  const isExpandable = Boolean(person.biography && person.biography.length > 120);

  return (
    <section className={`glass-card rounded-4 actor-biography-card ${className}`.trim()}>
      <h2 className="actor-biography-title text-white fw-bold mb-2">{t('detail.biographyTitle')}</h2>
      <p id={bioId} className={`actor-biography-text text-white-50 mb-2 ${isBioExpanded ? 'expanded' : 'collapsed'}`}>
        {bioText}
      </p>
      {isExpandable && (
        <button
          type="button"
          onClick={() => setIsBioExpanded((prev) => !prev)}
          aria-expanded={isBioExpanded}
          aria-controls={bioId}
          className="btn btn-link text-success p-0 fw-semibold text-decoration-none actor-biography-toggle d-flex align-items-center gap-1"
        >
          <span>{isBioExpanded ? t('detail.showLess') : t('detail.readMore')}</span>
          <i className={`bi bi-chevron-${isBioExpanded ? 'up' : 'down'}`} aria-hidden="true" />
        </button>
      )}
    </section>
  );
}

PersonBiography.propTypes = {
  person: PropTypes.object,
  className: PropTypes.string
};
