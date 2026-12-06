import PropTypes from 'prop-types';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useGoBack, useScrollToTop } from '../utils/domUtils.js';
import { APP_ROUTES } from '../utils/appRoutes.js';
import PersonHeader from '../components/person/PersonHeader.jsx';
import PersonBiography from '../components/person/PersonBiography.jsx';
import PersonCameos from '../components/person/PersonCameos.jsx';
import PersonFilmography from '../components/person/PersonFilmography.jsx';
import LoadingScreen from '../components/LoadingScreen.jsx';
import PageNotFound from './PageNotFound.jsx';
import { useTranslation } from '../contexts/LanguageContext.jsx';
import { usePersonViewModel, useCameoViewModel } from '../viewmodel/index.js';
import { useMovieImagesReady } from '../utils/imageUtils.js';
import '../css/common/carouselControls.css';
import '../css/actor/actorDetail.css';

export default function PersonDetail() {
  const { id } = useParams();

  // Reset local reveal and biography collapse state when navigating between people,
  // while keeping the page mounted across live IT/EN language switches.
  return <PersonProfile key={id ?? ''} id={id} />;
}

/**
 * @param {Object} props
 * @param {string} [props.id]
 */
function PersonProfile({ id = undefined }) {
  const { t, normalizedLang, langKey } = useTranslation();
  const {
    personProfile,
    requestedPersonId,
    personError,
    isPersonLoading,
    loadPersonFilmography,
    getPersonPageData
  } = usePersonViewModel({ language: normalizedLang });
  const { extractActorCameos } = useCameoViewModel({ language: normalizedLang });

  const loading = isPersonLoading(id);
  const activePersonError = String(requestedPersonId) === String(id) ? personError : null;
  const [revealedPersonId, setRevealedPersonId] = useState(/** @type {string|null} */ (null));

  useEffect(() => {
    if (id) {
      void loadPersonFilmography({
        personId: id,
        mediaType: 'all',
        sortBy: 'popularity',
        language: normalizedLang
      });
    }
  }, [id, normalizedLang, loadPersonFilmography]);

  const handleRetryPerson = useCallback(() => {
    if (!id) return;
    void loadPersonFilmography({
      personId: id,
      mediaType: 'all',
      sortBy: 'popularity',
      language: normalizedLang,
      force: true
    });
  }, [id, normalizedLang, loadPersonFilmography]);

  const activeProfile = personProfile && String(personProfile.id) === String(id) ? personProfile : null;
  const rawCameos = useMemo(() => extractActorCameos(activeProfile), [activeProfile, extractActorCameos]);
  const { person, cameos: cameosList, credits, creativeCredits } = getPersonPageData(id, rawCameos);

  const personId = person ? String(person.id) : null;
  const profileSrc = person?.getProfileUrl(langKey, 'h632');
  const isImageReady = useMovieImagesReady(personId, profileSrc);
  const isReadyNow = Boolean(person && personId === String(id) && isImageReady && !loading);
  if (isReadyNow && revealedPersonId !== personId) {
    setRevealedPersonId(personId);
  }
  const isPageReady = isReadyNow || Boolean(person && personId === String(id) && revealedPersonId === personId);

  useScrollToTop(id, isPageReady);

  const goBack = useGoBack(APP_ROUTES.movies);

  if (!loading && !person) {
    return <PageNotFound onRetry={activePersonError ? handleRetryPerson : undefined} />;
  }

  if (!isPageReady || !person) {
    return <LoadingScreen />;
  }

  return (
    <div className="actor-detail-page w-100 carousel-page-padding carousel-page-padding-compact pt-2 pt-md-3 pb-5">
      <PersonHeader person={person} onGoBack={goBack} className="mb-3 mb-md-4" />
      <PersonBiography person={person} className="mb-4 mb-md-5" />
      <PersonFilmography credits={credits} />
      <PersonCameos cameos={cameosList} />
      <PersonFilmography credits={creativeCredits} title={t('detail.directingAndWriting')} rows={1} />
    </div>
  );
}

PersonProfile.propTypes = {
  id: PropTypes.string
};
