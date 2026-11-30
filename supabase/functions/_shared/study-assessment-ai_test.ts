import { validateGeneratedQuestions } from './study-assessment-ai.ts';
import { validateDocumentAnswer } from './document-help-validation.ts';

function mustReject(action: () => unknown) {
  let rejected = false;
  try { action(); } catch { rejected = true; }
  if (!rejected) throw new Error('Expected rejection');
}

Deno.test('exam generation checks count, difficulty, total marks, duplicate prompts, and source claims', () => {
  const specification = JSON.stringify({ count: 2, marks: 4, difficulty: 'steady', format: 'multiple_choice' });
  const question = { prompt: 'Which value is even?', type: 'multiple_choice', options: ['2', '3'], expected_answer: '2',
    rubric: '', explanation: 'Two is divisible by two.', marks: 2, topic: 'Parity', difficulty: 'steady', source: 'general' };
  const second = { ...question, prompt: 'Which value is odd?', expected_answer: '3', explanation: 'Three is odd.' };
  const accepted = validateGeneratedQuestions({ questions: [question, second] }, specification, 'exam');
  if (JSON.parse(accepted.answer).questions.length !== 2) throw new Error('Valid question set rejected');
  mustReject(() => validateGeneratedQuestions({ questions: [question] }, specification, 'exam'));
  mustReject(() => validateGeneratedQuestions({ questions: [question, { ...question, prompt: 'Which value is even!' }] }, specification, 'exam'));
  mustReject(() => validateGeneratedQuestions({ questions: [question, { ...second, marks: 1 }] }, specification, 'exam'));
  mustReject(() => validateGeneratedQuestions({ questions: [question, { ...second, expected_answer: '4' }] }, specification, 'exam'));
  mustReject(() => validateGeneratedQuestions({ questions: [question, { ...second, difficulty: 'gentle' }] }, specification, 'exam'));
  mustReject(() => validateGeneratedQuestions({ questions: [question, { ...second, explanation: 'According to your notes, the answer is 3.' }] }, specification, 'exam'));
});

Deno.test('document citations must quote the actual excerpt and its location', () => {
  const source = [{ reference: 'Page 2', text: 'Linear functions have a constant rate of change.' }];
  const result = { answer: 'The rate of change is constant.', uncertainty: 'Scope is the excerpt.',
    citations: [{ reference: 'Page 2', quote: 'constant rate of change' }] };
  if (validateDocumentAnswer(result, source).citations.length !== 1) throw new Error('Verified citation rejected');
  mustReject(() => validateDocumentAnswer({ ...result, citations: [{ reference: 'Page 3', quote: 'constant rate of change' }] }, source));
  mustReject(() => validateDocumentAnswer({ ...result, citations: [{ reference: 'Page 2', quote: 'this text was never present' }] }, source));
});
