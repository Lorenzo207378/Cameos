import PropTypes from 'prop-types';
import Carousel from '../Carousel.jsx';
import CarouselHeading from '../CarouselHeading.jsx';
import PersonCard from '../person/PersonCard.jsx';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import '../../css/media/castCarousel.css';

/**
 * CameoCarousel
 * Carosello orizzontale dei camei con avatar circolari (PersonCard variant="cameo").
 * @param {Object} props
 * @param {Array<Object>} props.cameos
 * @returns {import('react').JSX.Element|null}
 */
export default function CameoCarousel({ cameos }) {
  const { t } = useTranslation();
  if (!cameos.length) return null;

  return (
    <Carousel
      header={<CarouselHeading title={t('cameos.title')} />}
      headerClassName="align-items-center mb-0"
      trackClassName="cast-carousel-track carousel-edge-track"
      previousLabel={t('cameos.scrollPrevious')}
      nextLabel={t('cameos.scrollNext')}
      itemCount={cameos.length}
    >
      {cameos.map((cameo, idx) => (
        <PersonCard
          key={cameo.id ?? `missing-${idx}`}
          member={cameo}
          variant="cameo"
        />
      ))}
    </Carousel>
  );
}

CameoCarousel.propTypes = {
  cameos: PropTypes.array.isRequired
};
