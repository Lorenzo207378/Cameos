import PropTypes from 'prop-types';
import { IMAGE_PLACEHOLDERS } from '../../models/utils/modelUtils.js';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { formatDate, calculateAge } from '../../utils/formatters.js';
import CountUp from '../reactbits/CountUp/CountUp.jsx';
import GlareHover from '../reactbits/GlareHover.jsx';
import '../../css/actor/actorHeader.css';

/**
 * PersonHeader
 * Intestazione profilo persona con immagine, metadati anagrafici, popolarità e alias.
 * @param {Object} props
 * @param {Object|null} props.person
 * @param {() => void} [props.onGoBack]
 * @param {string} [props.className='']
 * @returns {import('react').ReactElement|null}
 */
export default function PersonHeader({ person, onGoBack, className = '' }) {
  const { t, langKey, language, formatTranslation } = useTranslation();
  if (!person) return null;

  const profileSrc = person.getProfileUrl(langKey, 'h632');
  const profileSmallSrc = person.getProfileUrl(langKey, 'w185');
  const profileSrcSet = profileSrc !== IMAGE_PLACEHOLDERS.PROFILE && profileSrc !== profileSmallSrc
    ? `${profileSmallSrc} 185w, ${profileSrc} 421w`
    : undefined;
  const isAlive = person.isAlive;
  const statusLife = isAlive
    ? t('detail.alive')
    : formatTranslation(t('detail.deceased'), { year: (person.deathday || '').slice(0, 4) });
  const departments = {
    Acting: t('actor.acting'),
    Directing: t('detail.directing'),
    Writing: t('detail.writing'),
    Production: t('detail.production'),
    Creator: t('detail.creation')
  };

  const formattedBirthday = person.birthday ? formatDate(person.birthday, language || langKey) : null;
  const age = (isAlive && person.birthday) ? calculateAge(person.birthday) : null;
  const [popularityPrefix, popularitySuffix = ''] = formatTranslation(t('actor.popularity'), {
    value: '__COUNT__'
  }).split('__COUNT__');
  /** @type {string[]} */
  const aliases = Array.isArray(person.alsoKnownAs)
    ? [...new Set(person.alsoKnownAs.map((alias) => String(alias || '').trim()).filter(Boolean))].slice(0, 4)
    : [];

  return (
    <section className={`actor-header w-100 ${className}`.trim()}>
      {/* HEADER PROFILO ATTORE */}
      <div className="actor-header-layout">
        <div className="actor-header-top-bar">
          {onGoBack && (
            <div className="actor-header-nav">
              <button
                type="button"
                onClick={onGoBack}
                className="btn btn-dark rounded-circle d-flex align-items-center justify-content-center back-btn m-0 flex-shrink-0"
                aria-label={t('detail.goBack')}
                title={t('detail.goBack')}
              >
                <i className="bi bi-arrow-left text-white" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* DATI: PILLS (DIPARTIMENTO, STATO, POPOLARITA) */}
          <div className="actor-header-pills d-flex align-items-center justify-content-end justify-content-md-start ms-auto ms-md-0 mb-md-1 flex-wrap">
            <span className="badge rounded-pill bg-success fw-bold">
              {departments[person.knownForDepartment] || person.knownForDepartment || t('actor.acting')}
            </span>
            <span className={`badge rounded-pill ${isAlive ? 'bg-primary' : 'bg-secondary'}`}>
              {statusLife}
            </span>
            {person.popularity > 0 && (
              <span className="badge rounded-pill bg-warning text-dark fw-bold">
                <span className="d-none d-sm-inline">{popularityPrefix}</span>
                <span className="visually-hidden d-sm-none">{popularityPrefix}</span>
                <i className="bi bi-star-fill me-1 d-inline d-sm-none" aria-hidden="true" />
                <CountUp to={person.popularity} decimals={1} duration={2.1} delay={0.25} trigger="view" />
                {popularitySuffix && <span className="d-none d-sm-inline">{popularitySuffix}</span>}
              </span>
            )}
          </div>
        </div>

        {/* FOTO PROFILO */}
        <div className="actor-header-photo">
          <div
            className="actor-header-portrait rounded-4 overflow-hidden bg-dark shadow-lg border border-secondary border-opacity-25"
          >
            <GlareHover
              width="100%"
              height="100%"
              borderRadius="inherit"
              borderColor="transparent"
              glareColor="#10b981"
              glareOpacity={0.2}
              glareSize={40}
              transitionDuration={650}
              className="w-100 h-100 d-block"
            >
              <img
                src={profileSrc}
                srcSet={profileSrcSet}
                sizes={profileSrcSet ? '(max-width: 767.98px) 20vw, 192px' : undefined}
                alt={person.name}
                className="w-100 h-100 object-fit-cover"
                onError={(e) => {
                  e.currentTarget.srcset = '';
                  e.currentTarget.src = IMAGE_PLACEHOLDERS.PROFILE;
                }}
              />
            </GlareHover>
          </div>
        </div>

        {/* DATI & BIOGRAFIA */}
        <div className="actor-header-info text-white">
          <h1 className="fw-bold text-white mb-2 actor-header-name">{person.name}</h1>

          <div className="actor-header-meta d-flex flex-wrap gap-2 gap-md-3 text-white-50 mb-2 mb-md-3">
            {person.birthday && (
              <span className="d-inline-flex align-items-center flex-wrap">
                <i className="bi bi-calendar3 me-1 text-success" aria-hidden="true" />
                <span>{t('detail.dateOfBirth')}: {formattedBirthday}</span>
                {isAlive && age !== null && (
                  <span className="ms-1 text-white-50">
                    • {formatTranslation(t('actor.age'), { age })}
                  </span>
                )}
              </span>
            )}
            {person.placeOfBirth && (
              <span className="d-inline-flex align-items-center">
                <i className="bi bi-geo-alt me-1 text-success" aria-hidden="true" />
                <span>{person.placeOfBirth}</span>
              </span>
            )}
          </div>

          {/* ALIAS & NOMI NOTI */}
          {aliases.length > 0 && (
            <div className="actor-header-aliases d-flex flex-wrap align-items-center gap-1 mt-2 mt-md-3">
              <span className="actor-header-alias-label text-white-50 me-1">
                {t('detail.alsoKnownAs')}:
              </span>
              {aliases.map((alias) => (
                <span key={alias} className="badge bg-dark text-white-50 border border-secondary border-opacity-25 actor-header-alias-pill">
                  {alias}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

PersonHeader.propTypes = {
  person: PropTypes.object,
  onGoBack: PropTypes.func,
  className: PropTypes.string
};
