import classicGreen from './classic-green.js';
import modernBanner from './modern-banner.js';
import nurseryRatings from './nursery-ratings.js';
import nigerianDense from './nigerian-dense.js';
import classicGreenSample from './coming-kings-sample.js';
import classicBlueSample from './citadel-sample.js';
import comingKingsOriginal from './coming-kings-original-sample.js';
import citadelOriginal from './citadel-original-sample.js';

export const REPORT_DESIGNS = [classicGreen,modernBanner,nurseryRatings,nigerianDense,classicGreenSample,classicBlueSample,comingKingsOriginal,citadelOriginal];
export const DEFAULT_REPORT_DESIGN_ID = 'classic-green-sample';
export function getReportDesign(id) {
  return REPORT_DESIGNS.find(design => design.id === id) || REPORT_DESIGNS.find(design => design.id === DEFAULT_REPORT_DESIGN_ID);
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
