import PropTypes from 'prop-types';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { useDropdownMenu } from '../../utils/dom/domUtils.js';
import '../../css/tv/tvSeasonsSection.css';

/**
 * SeasonSelectionDropDown
 * Dropdown a pillola compatto per la selezione della stagione in modalità mobile.
 * @param {Object} props
 * @param {number} props.seasonsCount
 * @param {number} [props.selectedSeasonNumber=1]
 * @param {(seasonNumber: number) => void} props.onSelectSeason
 * @param {string} [props.className='']
 * @returns {import('react').ReactElement|null}
 */
export default function SeasonSelectionDropDown({
  seasonsCount,
  selectedSeasonNumber = 1,
  onSelectSeason,
  className = ''
}) {
  const { t, formatTranslation } = useTranslation();
  const prefersReducedMotion = useReducedMotion();
  const { isOpen, toggle, close, containerRef, triggerRef, optionRefs, listboxId } = useDropdownMenu();

  const handleSelect = (seasonNum) => {
    close(true);
    onSelectSeason?.(seasonNum);
  };

  if (!seasonsCount || seasonsCount <= 0) return null;

  const seasonNumbers = Array.from({ length: seasonsCount }, (_, idx) => idx + 1);

  return (
    <div
      ref={containerRef}
      className={`season-selection-dropdown-container position-relative d-inline-block ${className}`.trim()}
    >
      {/* Pillola trigger del dropdown con lo stesso stile del pill della stagione selezionata */}
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        className="btn btn-success text-white rounded-pill px-3 py-2 d-inline-flex align-items-center gap-2 text-nowrap fw-semibold small shadow-sm season-dropdown-pill"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={isOpen ? listboxId : undefined}
      >
        <i
          className={`bi bi-chevron-down small text-white season-dropdown-chevron ${
            isOpen ? 'is-open' : ''
          }`}
          aria-hidden="true"
        />
        <span>
          {formatTranslation(t('detail.seasonLabel'), { number: selectedSeasonNumber })}
        </span>

      </button>

      {/* Menu dropdown a comparsa */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            id={listboxId}
            initial={prefersReducedMotion ? false : { opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
            transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="season-dropdown-menu position-absolute end-0 mt-2 py-1 rounded-3 shadow-lg bg-dark border border-secondary border-opacity-25"
            role="listbox"
            aria-label={t('detail.seasonsGuideTitle')}
          >
            {seasonNumbers.map((seasonNum, index) => (
              <button
                key={seasonNum}
                ref={(el) => {
                  optionRefs.current[index] = el;
                }}
                type="button"
                role="option"
                aria-selected={seasonNum === selectedSeasonNumber}
                onClick={() => handleSelect(seasonNum)}
                className={`dropdown-item px-3 py-2 text-start small w-100 border-0 bg-transparent d-flex justify-content-between align-items-center season-dropdown-item ${
                  seasonNum === selectedSeasonNumber ? 'text-success fw-bold' : 'text-white'
                }`}
              >
                <span>{formatTranslation(t('detail.seasonLabel'), { number: seasonNum })}</span>
                {seasonNum === selectedSeasonNumber && <i className="bi bi-check2 text-success ms-2" aria-hidden="true" />}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

SeasonSelectionDropDown.propTypes = {
  seasonsCount: PropTypes.number.isRequired,
  selectedSeasonNumber: PropTypes.number,
  onSelectSeason: PropTypes.func.isRequired,
  className: PropTypes.string
};
