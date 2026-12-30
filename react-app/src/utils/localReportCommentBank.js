const WORDING = {
  nurseryPrimary: {
    academic: {
      Excellent: [
        "{name} has achieved excellent results across the subjects this term. Continue the good work!",
        "Excellent work this term. {name} should be proud of these results.",
        "{name} has had an excellent term, with very good subject results.",
      ],
      Good: [
        "{name} has done well this term, with good results across the subjects.",
        "A good term for {name}, with steady progress in the subjects assessed.",
        "Good results this term. With continued effort, {name} can aim even higher.",
      ],
      Fair: [
        "{name} has made fair progress this term and can do better with more practice.",
        "{name}'s results this term are fair. Regular revision at home will help.",
        "{name} is making some progress. More practice will lift the results.",
      ],
      "Needs improvement": [
        "{name} needs more support to improve in many subjects. Please help with regular practice at home.",
        "{name}'s results this term are below what is expected. Extra practice and support will help.",
        "{name} is finding some work difficult. Extra practice and class support will help.",
      ],
    },
    attendance: {
      Good: [
        "Attendance has been very good this term.",
        "{name} has attended school regularly this term.",
        "Regular attendance this term is much appreciated.",
      ],
      "Some concerns": [
        "{name} missed some school days this term. More regular attendance will help.",
        "Attendance was not fully regular this term. Please help {name} attend daily.",
        "Some absences this term may have affected learning. Regular attendance will help.",
      ],
      "Needs attention": [
        "{name} was absent often this term. Regular attendance is needed for better progress.",
        "Frequent absences this term are a concern. Please make sure {name} attends school every day.",
        "Poor attendance this term may have held back progress. Regular attendance is needed.",
      ],
    },
    behaviour: {
      Positive: [
        "{name} shows positive behaviour and good skills in class.",
        "{name}'s behaviour and class skills are very good. Well done.",
        "Good conduct and skills this term. {name} should continue the good work.",
      ],
      Developing: [
        "{name}'s behaviour and skills are developing well. Keep encouraging {name}.",
        "{name} is making progress in behaviour and skills. Encouragement will help.",
        "Behaviour and skills are improving. Class support will continue.",
      ],
      "Needs support": [
        "More support with behaviour and skills will help {name} at home and in class.",
        "{name} needs guidance to improve class habits and skills.",
        "Encouragement and guidance will help {name} develop behaviour and skills.",
      ],
    },
  },
  jss: {
    academic: {
      Excellent: [
        "{name} has achieved excellent results across the subjects this term. Keep up the hard work.",
        "An excellent term. {name} has performed very well in the subjects assessed.",
        "Excellent performance this term. {name} should aim to keep this standard.",
      ],
      Good: [
        "{name} has performed well this term, with good results across the subjects.",
        "A good term. {name} can do even better with steady effort.",
        "Good results this term. With more focus, {name} can reach the top band.",
      ],
      Fair: [
        "{name} has made fair progress this term. More private study will improve the results.",
        "Fair results this term. {name} should revise and ask teachers for help.",
        "{name}'s performance is average across the assessed subjects. Consistent effort will bring improvement.",
      ],
      "Needs improvement": [
        "{name}'s results need improvement. Regular study and subject-teacher support are advised.",
        "{name} needs more effort next term. Please seek help from subject teachers.",
        "{name}'s performance is below what is expected. Steady effort is needed.",
      ],
    },
    attendance: {
      Good: [
        "Attendance has been very good this term.",
        "{name} has attended school regularly this term.",
        "Attendance has been commendable throughout the school term.",
      ],
      "Some concerns": [
        "{name} missed some school days this term. Better attendance will help.",
        "Attendance has been irregular at times. Please ensure regular attendance.",
        "Some absences this term may have affected learning. Regular attendance is advised.",
      ],
      "Needs attention": [
        "{name} missed too many school days. Daily attendance is essential for progress.",
        "Frequent absences this term are a serious concern. Daily attendance is required.",
        "Poor attendance may limit progress. Please ensure {name} attends daily.",
      ],
    },
    behaviour: {
      Positive: [
        "{name} shows positive behaviour and good skills.",
        "{name}'s conduct and practical skills are very good this term.",
        "Good conduct and skills this term. {name} should maintain this standard.",
      ],
      Developing: [
        "{name}'s behaviour and skills are developing well, with room to grow.",
        "{name} is making progress in behaviour and skills. Encouragement will help.",
        "Behaviour and skills are improving. {name} should continue working consistently.",
      ],
      "Needs support": [
        "More guidance with behaviour and skills will help {name} in class.",
        "{name} needs guidance with conduct and practical skills.",
        "Extra encouragement and guidance will help {name} improve behaviour and skills.",
      ],
    },
  },
};
const SSS_CLOSING = {
  Excellent: "Continue this standard in preparation for the external examinations.",
  Good: "Maintain this standard while preparing for the external examinations.",
  Fair: "Serious preparation is needed before the external examinations.",
  "Needs improvement": "Urgent and focused preparation is needed before the external examinations.",
};
export const LOCAL_REPORT_COMMENT_BANK_ENABLED = false;
export const LOCAL_COMMENT_THRESHOLDS = Object.freeze({
  academic: { highest: "Excellent", secondHighest: "Good", middle: "Fair", lowest: "Needs improvement" },
  attendance: { goodAtLeast: 90, someConcernsAtLeast: 75 },
  behaviour: { positiveAtLeast: 4, developingAtLeast: 3, normalizedMinimum: 1, normalizedMaximum: 5 },
});
export const COMMENT_NEGATIVE_TERMS = ["absent", "missed", "irregular", "poor", "concern", "improve"];

export function classifyAcademicBand(average, gradingBands) {
  const score = Number(average);
  if (average == null || average === "" || !Number.isFinite(score) || !Array.isArray(gradingBands) || !gradingBands.length) return null;
  const bands = gradingBands
    .filter(band => Number.isFinite(Number(band.min)))
    .sort((a, b) => Number(b.min) - Number(a.min));
  if (!bands.length) return null;
  const index = bands.findIndex((band, position) => score >= Number(band.min)
    && (position === 0 || score < Number(bands[position - 1].min)));
  if (index < 0) return "Needs improvement";
  if (index === 0) return LOCAL_COMMENT_THRESHOLDS.academic.highest;
  if (index === 1) return LOCAL_COMMENT_THRESHOLDS.academic.secondHighest;
  if (index === bands.length - 1) return LOCAL_COMMENT_THRESHOLDS.academic.lowest;
  return LOCAL_COMMENT_THRESHOLDS.academic.middle;
}

export function classifyAttendance(attendancePercent) {
  const value = Number(attendancePercent);
  if (attendancePercent == null || attendancePercent === "" || !Number.isFinite(value)) return null;
  if (value >= LOCAL_COMMENT_THRESHOLDS.attendance.goodAtLeast) return "Good";
  if (value >= LOCAL_COMMENT_THRESHOLDS.attendance.someConcernsAtLeast) return "Some concerns";
  return "Needs attention";
}

export function classifyBehaviour(ratings, ratingScale = []) {
  const configured = [...(ratingScale || [])].map(item => Number(item.score)).filter(Number.isFinite).sort((a, b) => a - b);
  const minimum = configured.length > 1 ? configured[0] : LOCAL_COMMENT_THRESHOLDS.behaviour.normalizedMinimum;
  const maximum = configured.length > 1 ? configured[configured.length - 1] : LOCAL_COMMENT_THRESHOLDS.behaviour.normalizedMaximum;
  const normalize = value => maximum > minimum
    ? LOCAL_COMMENT_THRESHOLDS.behaviour.normalizedMinimum
      + ((value - minimum) / (maximum - minimum))
      * (LOCAL_COMMENT_THRESHOLDS.behaviour.normalizedMaximum - LOCAL_COMMENT_THRESHOLDS.behaviour.normalizedMinimum)
    : value;
  const values = Object.values(ratings || {}).flatMap(group => Object.values(group || {}))
    .map(Number).filter(value => Number.isFinite(value) && value >= minimum && value <= maximum)
    .map(normalize);
  if (!values.length) return null;
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  if (average >= LOCAL_COMMENT_THRESHOLDS.behaviour.positiveAtLeast) return "Positive";
  if (average >= LOCAL_COMMENT_THRESHOLDS.behaviour.developingAtLeast) return "Developing";
  return "Needs support";
}

function sentence(group, part, category, variant) {
  const choices = WORDING[group]?.[part]?.[category];
  if (!choices) return null;
  return choices[Math.max(0, Math.min(2, Number(variant) || 0))];
}

export function generateLocalReportComment({
  enabled = LOCAL_REPORT_COMMENT_BANK_ENABLED,
  name,
  average,
  gradingBands,
  attendancePercent,
  attendance = null,
  ratings,
  ratingScale = [],
  level,
  variants = {},
}) {
  if (!enabled) return { enabled: false, text: "", parts: null, message: "Local comment suggestions are switched off." };
  const academicCategory = classifyAcademicBand(average, gradingBands);
  if (!academicCategory) return { enabled: true, text: "", parts: null, message: "Marks are not available yet. No comment suggestion can be generated." };

  let attendanceValue = null;
  if (attendance && Number(attendance.counted) > 0) {
    attendanceValue = (Number(attendance.attended) / Number(attendance.counted)) * 100;
  } else if (attendance && Number(attendance.opened) > 0) {
    attendanceValue = ((Number(attendance.present || 0) + Number(attendance.late || 0)) / Number(attendance.opened)) * 100;
  } else {
    attendanceValue = attendancePercent;
  }
  const attendanceCategory = classifyAttendance(attendanceValue);
  const behaviourCategory = classifyBehaviour(ratings, ratingScale);
  const section = String(level || "").toLowerCase();
  const group = section.includes("sss") || section.includes("senior") ? "sss"
    : section.includes("jss") || section.includes("junior") ? "jss" : "nurseryPrimary";
  const toneGroup = group === "nurseryPrimary" ? "nurseryPrimary" : "jss";
  const safeName = String(name || "").trim().split(/\s+/)[0] || "the student";
  const replaceName = value => value.replace(/\{name\}/g, safeName);
  const academic = replaceName(sentence(toneGroup, "academic", academicCategory, variants.academic));
  const attendanceText = attendanceCategory ? replaceName(sentence(toneGroup, "attendance", attendanceCategory, variants.attendance)) : null;
  const behaviourText = behaviourCategory ? replaceName(sentence(toneGroup, "behaviour", behaviourCategory, variants.behaviour)) : null;
  const closing = group === "sss" ? SSS_CLOSING[academicCategory] : null;
  const parts = {
    academic: { category: academicCategory, text: academic },
    attendance: attendanceCategory ? { category: attendanceCategory, text: attendanceText } : null,
    behaviour: behaviourCategory ? { category: behaviourCategory, text: behaviourText } : null,
    closing: closing ? { category: academicCategory, text: closing } : null,
  };
  return {
    enabled: true,
    text: [academic, attendanceText, behaviourText, closing].filter(Boolean).join(" "),
    parts,
    message: null,
  };
}
