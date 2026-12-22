import { SAMPLE_TEMPLATE_TRAITS } from './sample-template-fields.js';

export function traitMappingIdForDesign(designId) {
  return ['classic-blue-sample', 'citadel-original-sample'].includes(designId)
    ? 'citadelDemo'
    : 'comingKings';
}

export function getDevelopmentTraitsForDesign(settings = {}, designId) {
  const mapping = SAMPLE_TEMPLATE_TRAITS[traitMappingIdForDesign(designId)] || SAMPLE_TEMPLATE_TRAITS.comingKings;
  const byId = group => new Map((settings[group] || []).map(trait => [trait.id, trait]));
  const affective = byId('affectiveTraits');
  const psychomotor = byId('psychomotorTraits');

  return {
    ...settings,
    affectiveTraits: mapping.affective.map(id => affective.get(id)).filter(Boolean),
    psychomotorTraits: mapping.psychomotor.map(id => {
      const trait = psychomotor.get(id);
      return trait ? { ...trait, label: mapping.labels?.[id] || trait.label } : null;
    }).filter(Boolean),
  };
}
