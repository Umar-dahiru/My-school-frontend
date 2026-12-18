export function mergeDevelopmentAssessment(record = {}, saved = null, settings = {}) {
  const existing = record.development || {};
  return {
    development: {
      // Keep a student's saved configuration snapshot when one exists.
      // Otherwise attach the current level settings even when no ratings row exists.
      settings: saved?.settingsSnapshot || (settings && Object.keys(settings).length ? settings : existing.settings || {}),
      ratings: saved?.ratings || existing.ratings || {},
      teacherComment: saved?.teacherComment || existing.teacherComment || '',
    },
  };
}
