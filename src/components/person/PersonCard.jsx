import { useEffect, useId, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { IMAGE_PLACEHOLDERS, getProfileSrc } from '../../utils/dom/imageUtils.js';
import { mergeCharacterRoles } from '../../utils/formatters/personFormatters.js';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { APP_ROUTES } from '../../utils/appRoutes.js';
import '../../css/common/text.css';
import '../../css/media/castCarousel.css';

// Scheda persona per carosello orizzontale (varianti "cast" e "cameo").
export default function PersonCard({ member, variant = 'cast', showRole = true, className = '' }) {
  const { t } = useTranslation();
  const [rolesExpanded, setRolesExpanded] = useState(false);
  const [rolesOverflow, setRolesOverflow] = useState(false);
  const rolesRef = useRef(null);
  const rolesId = useId();

  let character = '';
  if (showRole) {
    const roles = member.character ? [member.character] : member.roles?.map((role) => role.character) ?? [];
    character = mergeCharacterRoles(...roles) || t('common.role');
  }

  useEffect(() => {
    const element = rolesRef.current;
    if (!showRole || !element) return undefined;

    const observer = new ResizeObserver(() => {
      const lineHeight = parseFloat(getComputedStyle(element).lineHeight);
      setRolesOverflow(element.scrollHeight > lineHeight * 4 + 1);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [character, showRole]);

  const actorName = member.name || t('common.actor');
  const profileSrc = getProfileSrc(member);
  const actorLink = member.id ? APP_ROUTES.person(member.id) : null;
  const uncreditedLabel = t('cards.uncredited');

  const cardContent = (
    <>
      <div className="cast-card-avatar rounded-circle overflow-hidden mx-auto mb-2 bg-dark shadow-sm border border-secondary border-opacity-25">
        <img
          src={profileSrc}
          alt={actorName}
          className="w-100 h-100 object-fit-cover"
          loading="lazy"
          onError={(e) => {
            e.currentTarget.src = IMAGE_PLACEHOLDERS.PROFILE;
          }}
        />
      </div>
      <h3 className="fw-bold text-white mb-0 cast-card-name" title={actorName}>
        {actorName}
      </h3>
      {showRole && (
        <small
          ref={rolesRef}
          id={rolesId}
          className={`cast-card-character${rolesExpanded ? ' is-expanded' : ''}`}
          title={character}
        >
          {character}
        </small>
      )}
      {variant === 'cameo' && (
        <div className="cast-card-uncredited-slot mt-1">
          {member.isUncredited && (
            <span className="cast-card-uncredited text-warning small fw-bold d-block text-truncate mb-0" title={uncreditedLabel}>
              {uncreditedLabel}
            </span>
          )}
        </div>
      )}
    </>
  );

  return (
    <div className={`cast-card text-center${className ? ` ${className}` : ''}`}>
      {actorLink ? (
        <Link
          to={actorLink}
          className="cast-card-link text-decoration-none text-white d-block"
        >
          {cardContent}
        </Link>
      ) : (
        <div className="cast-card-link text-white d-block">
          {cardContent}
        </div>
      )}
      {showRole && rolesOverflow && (
        <button
          type="button"
          className="cast-card-roles-toggle d-inline-flex align-items-center gap-1 mt-2"
          aria-expanded={rolesExpanded}
          aria-controls={rolesId}
          onClick={() => setRolesExpanded((expanded) => !expanded)}
        >
          {rolesExpanded ? t('common.seeLess') : t('common.seeMore')}
          <i
            className={`bi bi-chevron-up media-card-collapse-icon${rolesExpanded ? '' : ' is-collapsed'}`}
            aria-hidden="true"
          />
        </button>
      )}
    </div>
  );
}

PersonCard.propTypes = {
  member: PropTypes.object.isRequired,
  variant: PropTypes.oneOf(['cast', 'cameo']),
  showRole: PropTypes.bool,
  className: PropTypes.string
};
