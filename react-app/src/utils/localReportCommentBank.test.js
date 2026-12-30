import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  COMMENT_NEGATIVE_TERMS,
  LOCAL_COMMENT_THRESHOLDS,
  classifyAcademicBand,
  classifyAttendance,
  classifyBehaviour,
  generateLocalReportComment,
} from './localReportCommentBank.js';

const assessmentPage = await readFile(new URL('../pages/AssessmentsPage.jsx', import.meta.url), 'utf8');
const bankSource = await readFile(new URL('./localReportCommentBank.js', import.meta.url), 'utf8');

const gradingBands = [
  { grade: 'A', min: 80 },
  { grade: 'B', min: 70 },
  { grade: 'C', min: 60 },
  { grade: 'D', min: 50 },
  { grade: 'E', min: 45 },
  { grade: 'F', min: 0 },
];
const academicCases = [
  ['Excellent', 85],
  ['Good', 75],
  ['Fair', 55],
  ['Needs improvement', 30],
];
const attendanceCases = [
  ['Good', 95],
  ['Some concerns', 82],
  ['Needs attention', 60],
];
const behaviourCases = [
  ['Positive', 5],
  ['Developing', 3],
  ['Needs support', 2],
];
const variants = [0, 1, 2];
const words = value => value.trim().split(/\s+/).filter(Boolean).length;

test('classification follows configured grading bands and central thresholds', () => {
  assert.deepEqual(LOCAL_COMMENT_THRESHOLDS.attendance, { goodAtLeast: 90, someConcernsAtLeast: 75 });
  assert.deepEqual(LOCAL_COMMENT_THRESHOLDS.behaviour, { positiveAtLeast: 4, developingAtLeast: 3, normalizedMinimum: 1, normalizedMaximum: 5 });
  assert.equal(classifyAcademicBand(85, gradingBands), 'Excellent');
  assert.equal(classifyAcademicBand(75, gradingBands), 'Good');
  assert.equal(classifyAcademicBand(65, gradingBands), 'Fair');
  assert.equal(classifyAcademicBand(47, gradingBands), 'Fair');
  assert.equal(classifyAcademicBand(30, gradingBands), 'Needs improvement');
  assert.equal(classifyAcademicBand(null, gradingBands), null);
  assert.equal(classifyAttendance(90), 'Good');
  assert.equal(classifyAttendance(89.99), 'Some concerns');
  assert.equal(classifyAttendance(75), 'Some concerns');
  assert.equal(classifyAttendance(74.99), 'Needs attention');
  const lateCountsAsPresent = generateLocalReportComment({ enabled: true, name: 'Amina', average: 85, gradingBands, attendance: { present: 80, late: 10, opened: 100 }, attendancePercent: 20, ratings: {}, level: 'Primary 4' });
  assert.equal(lateCountsAsPresent.parts.attendance.category, 'Good');
  assert.equal(classifyBehaviour({ affective: { punctuality: 4 }, psychomotor: { craft: 5 } }), 'Positive');
  assert.equal(classifyBehaviour({ affective: { punctuality: 3 }, psychomotor: { craft: 3 } }), 'Developing');
  assert.equal(classifyBehaviour({ affective: { punctuality: 1 }, psychomotor: { craft: 2 } }), 'Needs support');
  assert.equal(classifyBehaviour({ affective: { punctuality: 8 } }, [{ score: 1 }, { score: 10 }]), 'Positive');
  assert.equal(classifyBehaviour({ affective: { punctuality: 5 } }, [{ score: 1 }, { score: 10 }]), 'Needs support');
  assert.equal(classifyBehaviour({ affective: { punctuality: null } }), null);
});

for (const [level, expectedGroup] of [['Primary 4', 'nurseryPrimary'], ['JSS 2', 'jss'], ['SSS 2', 'sss']]) {
  test(level + ': every academic × attendance × behaviour category and wording combination matches its source categories', () => {
    let combinations = 0;
    for (const [academicCategory, average] of academicCases) {
      for (const [attendanceCategory, attendancePercent] of attendanceCases) {
        for (const [behaviourCategory, rating] of behaviourCases) {
          for (const academicVariant of variants) {
            for (const attendanceVariant of variants) {
              for (const behaviourVariant of variants) {
                const result = generateLocalReportComment({
                  enabled: true,
                  name: 'Amina Yusuf',
                  average,
                  gradingBands,
                  attendancePercent,
                  ratings: { affective: { punctuality: rating }, psychomotor: { craft: rating } },
                  level,
                  variants: { academic: academicVariant, attendance: attendanceVariant, behaviour: behaviourVariant },
                });
                assert.equal(result.parts.academic.category, academicCategory);
                assert.equal(result.parts.attendance.category, attendanceCategory);
                assert.equal(result.parts.behaviour.category, behaviourCategory);
                assert.ok(result.text.includes('Amina'), 'The first name must be substituted into the generated comment.');
                assert.ok(words(result.text) >= 25 && words(result.text) <= 45,
                  level + ' comment length ' + words(result.text) + ': ' + result.text);
                assert.doesNotMatch(result.text, /\b(?:he|she|they|them|his|her|their|we|us|our|you|your)\b/i,
                  'Generated wording must not introduce pronouns: ' + result.text);
                assert.equal(Boolean(result.parts.closing), expectedGroup === 'sss');
                combinations += 1;
              }
            }
          }
        }
      }
    }
    assert.equal(combinations, 972);
  });
}

for (const level of ['Nursery 2', 'Primary 5', 'JSS 1', 'SSS 1']) {
  test(level + ': Good attendance and Positive behaviour wording stays free of prohibited negative terms across all comment combinations', () => {
    for (const [academicCategory, average] of academicCases) {
      for (const academicVariant of variants) {
        for (const attendanceVariant of variants) {
          for (const behaviourVariant of variants) {
            const result = generateLocalReportComment({
              enabled: true, name: 'Amina Yusuf', average, gradingBands,
              attendancePercent: 95,
              ratings: { affective: { punctuality: 5 }, psychomotor: { craft: 5 } },
              level,
              variants: { academic: academicVariant, attendance: attendanceVariant, behaviour: behaviourVariant },
            });
            assert.equal(result.parts.attendance.category, 'Good');
            assert.equal(result.parts.behaviour.category, 'Positive');
            for (const sentence of [result.parts.attendance.text, result.parts.behaviour.text]) {
              const lower = sentence.toLowerCase();
              for (const term of COMMENT_NEGATIVE_TERMS) {
                assert.equal(lower.includes(term), false, 'Unexpected "' + term + '" in: ' + sentence);
              }
            }
          }
        }
      }
    }
  });
}

test('SSS closing sentence exactly matches each academic category', () => {
  const expected = {
    Excellent: 'Continue this standard in preparation for the external examinations.',
    Good: 'Maintain this standard while preparing for the external examinations.',
    Fair: 'Serious preparation is needed before the external examinations.',
    'Needs improvement': 'Urgent and focused preparation is needed before the external examinations.',
  };
  for (const [category, average] of academicCases) {
    const result = generateLocalReportComment({
      enabled: true, name: 'Amina', average, gradingBands, level: 'SSS 2',
    });
    assert.equal(result.parts.closing.text, expected[category]);
  }
});

test('missing marks return no suggestion and a friendly message', () => {
  const result = generateLocalReportComment({ enabled: true, name: 'Amina', average: null, gradingBands });
  assert.equal(result.text, '');
  assert.match(result.message, /Marks are not available/);
});

test('missing attendance and trait ratings omit only those parts', () => {
  const result = generateLocalReportComment({
    enabled: true, name: 'Amina Yusuf', average: 85, gradingBands, level: 'Primary 3',
    attendancePercent: null, ratings: {},
  });
  assert.equal(result.parts.academic.category, 'Excellent');
  assert.equal(result.parts.attendance, null);
  assert.equal(result.parts.behaviour, null);
  assert.equal(result.text, result.parts.academic.text);
});

test('the bank is disabled by default and does not generate text', () => {
  const result = generateLocalReportComment({ name: 'Amina', average: 85, gradingBands, level: 'JSS 2' });
  assert.equal(result.enabled, false);
  assert.equal(result.text, '');
  assert.match(result.message, /switched off/);
});

test('teacher UI keeps the local bank off by default and exposes three local wording options', () => {
  assert.match(assessmentPage, /useState\(LOCAL_REPORT_COMMENT_BANK_ENABLED\)/);
  assert.match(assessmentPage, /Enable local comment suggestions \(test only\)/);
  assert.match(assessmentPage, /Generate suggestion · Option/);
  assert.match(assessmentPage, /unroundedAverage \?\? report\.average/);
  assert.match(assessmentPage, /gradingBands: report\.gradingBands/);
});

test('the local comment generator contains no network or external model calls', () => {
  assert.doesNotMatch(bankSource, /\b(?:fetch|XMLHttpRequest|WebSocket|gemini|openai)\b/i);
});
