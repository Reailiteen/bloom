import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeExamAnswerKey, parseExamQuestionPaste, validateAuthoredQuestion } from '../src/lib/study-exam-model.ts';

test('manual paste isolates answer keys and preserves notation for review', () => {
  let index = 0;
  const entries = parseExamQuestionPaste('Simplify x² + x².\nAnswer: 2x²\n\nDifferentiate x³.', () => String(++index));
  assert.equal(entries[0].prompt, 'Simplify x² + x².');
  assert.equal(entries[0].expected_answer, '2x²');
  assert.equal(entries[1].expected_answer, '');
  const updated = mergeExamAnswerKey(entries, '1. 2x²\n2. 3x²');
  assert.equal(updated[1].rubric, '3x²');
  assert.throws(() => mergeExamAnswerKey(entries, '1. 2x²'), /one answer/);
});

test('authored formats reject invalid keys and marks', () => {
  const base = { id: 'q', type: 'multiple_selection', prompt: 'Select the even numbers.',
    options: ['2', '3', '4'], expected_answer: '2\n4', rubric: '', explanation: 'Even values are divisible by two.', marks: 2 };
  assert.equal(validateAuthoredQuestion(base), null);
  assert.match(validateAuthoredQuestion({ ...base, expected_answer: '2\n2' }), /distinct options/);
  assert.match(validateAuthoredQuestion({ ...base, type: 'numeric', expected_answer: 'one hundred' }), /numeric answer/);
  assert.match(validateAuthoredQuestion({ ...base, marks: -1 }), /1 to 100 marks/);
});
