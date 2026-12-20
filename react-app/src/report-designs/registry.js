import classicGreen from './classic-green.js';
import modernBanner from './modern-banner.js';
import nurseryRatings from './nursery-ratings.js';
import nigerianDense from './nigerian-dense.js';
import comingKingsSample from './coming-kings-sample.js';
import citadelSample from './citadel-sample.js';

export const REPORT_DESIGNS = [classicGreen,modernBanner,nurseryRatings,nigerianDense,comingKingsSample,citadelSample];
export const DEFAULT_REPORT_DESIGN_ID = 'classic-green';
export function getReportDesign(id) {
  return REPORT_DESIGNS.find(design => design.id === id) || REPORT_DESIGNS[0];
}
export function validateReportDesignRegistry() {
  const ids = REPORT_DESIGNS.map(design => design.id);
  if (new Set(ids).size !== ids.length) throw new Error('Report design IDs must be unique.');
  for (const design of REPORT_DESIGNS) {
    if (!design.id || !design.name || !Array.isArray(design.levels) || !Array.isArray(design.supports) || !Array.isArray(design.defaultSections) || !design.theme || !design.blockVariants) {
      throw new Error('Every report design must define its identity, levels, theme and block variants.');
    }
  }
  return true;
}
