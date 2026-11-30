import assert from 'node:assert/strict';
import test from 'node:test';
import { previewAssessmentBatch, serializeAssessment, suggestStudyCategory } from '../src/lib/study-workspace-model.ts';

test('assessment counts preserve distinct types and preview unknown dates', () => {
  const entries = previewAssessmentBatch('three assignments, two quizzes, one midterm and one final');
  assert.deepEqual(entries.map((entry) => entry.kind), ['assignment', 'assignment', 'assignment', 'quiz', 'quiz', 'midterm', 'final']);
  assert.equal(new Set(entries.map((entry) => entry.title)).size, 7);
  assert.ok(entries.every((entry) => entry.date.precision === 'unknown'));
  assert.throws(() => previewAssessmentBatch('51 quizzes'), /up to 50/);
  assert.throws(() => previewAssessmentBatch('three assignments and next Friday'), /assessment/);
});

test('assessment dates keep approximate labels and ranges separate from exact dates', () => {
  const base = { title: ' Term test ', kind: 'quiz' };
  assert.equal(serializeAssessment({ ...base, date: { precision: 'unknown' }, reminder: true }).reminder, false);
  assert.equal(serializeAssessment({ ...base, date: { precision: 'exact', date: '2028-02-29' }, reminder: true }).date_start, '2028-02-29');
  assert.equal(serializeAssessment({ ...base, date: { precision: 'approximate', label: 'Late term' } }).date_label, 'Late term');
  assert.equal(serializeAssessment({ ...base, date: { precision: 'approximate', start: '2028-02-29', end: '2028-03-08' } }).date_end, '2028-03-08');
  assert.throws(() => serializeAssessment({ ...base, date: { precision: 'exact', date: '2027-02-29' } }), /valid dates/);
  assert.throws(() => serializeAssessment({ ...base, date: { precision: 'approximate', start: '2028-03-08', end: '2028-02-29' } }), /valid dates/);
  assert.equal(suggestStudyCategory('Biology 2'), 'Science');
});
