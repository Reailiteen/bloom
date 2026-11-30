export const studyQuestionTypes = ['multiple_choice', 'multiple_selection', 'true_false', 'short_answer', 'long_answer',
  'numeric', 'matching', 'multi_part', 'written_code'] as const;
export type QuestionType = typeof studyQuestionTypes[number];
export const questionTypeLabel: Record<QuestionType, string> = {
  multiple_choice: 'Multiple choice', multiple_selection: 'Multiple selection', true_false: 'True or false',
  short_answer: 'Short answer', long_answer: 'Long answer', numeric: 'Numeric', matching: 'Matching',
  multi_part: 'Multi-part', written_code: 'Written code',
};
export type ExamQuestion = { id: string; type: QuestionType; prompt: string; options: string[];
  expected_answer: string; rubric: string; explanation: string; marks?: number; topic?: string };

export const numericAnswerPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d{1,3})?$/;
export const isChoiceQuestion = (type: QuestionType) => type === 'multiple_choice' || type === 'multiple_selection';
export const isWrittenQuestion = (type: QuestionType) => ['short_answer', 'long_answer', 'matching', 'multi_part', 'written_code'].includes(type);

export function parseExamQuestionPaste(paste: string, createId: () => string): ExamQuestion[] {
  const source = paste.trim();
  const blocks = source.split(/\n\s*\n/).filter((block) => block.trim());
  if (!blocks.length || blocks.length > 50) throw new Error('Paste 1 to 50 questions separated by blank lines.');
  return blocks.map((block) => {
    const lines = block.split('\n');
    const answerIndex = lines.findIndex((line) => /^\s*(?:answer|key)\s*:/i.test(line));
    const prompt = lines.slice(0, answerIndex < 0 ? lines.length : answerIndex).join('\n').trim();
    const key = answerIndex >= 0 ? lines.slice(answerIndex).join('\n').replace(/^\s*(?:answer|key)\s*:/i, '').trim() : '';
    if (!prompt || prompt.length > 1000 || key.length > 1000) throw new Error('Check the length and text of each pasted question.');
    return { id: createId(), type: 'short_answer', prompt, options: [], expected_answer: key,
      rubric: key, explanation: '', marks: 1 };
  });
}

export function mergeExamAnswerKey(questions: ExamQuestion[], paste: string) {
  const entries = paste.split('\n').filter((line) => line.trim());
  if (entries.length !== questions.length) throw new Error('Provide one answer per question, in question order.');
  return questions.map((question, index) => {
    const key = entries[index].replace(/^\s*\d+[.)]\s+/, '').trim();
    if (!key || key.length > 1000) throw new Error('Check each answer key entry.');
    return { ...question, expected_answer: key, rubric: isWrittenQuestion(question.type) ? key : question.rubric };
  });
}

export function validateAuthoredQuestion(question: ExamQuestion) {
  const { type, expected_answer: answer, options } = question;
  if (!question.prompt.trim() || !question.explanation.trim()) return 'Add a question and a brief explanation.';
  if (isChoiceQuestion(type)) {
    const keys = type === 'multiple_selection' ? answer.split('\n') : [answer];
    if (options.length < 2 || options.length > 6 || new Set(options).size !== options.length
      || new Set(keys).size !== keys.length || keys.some((key) => !options.includes(key))) {
      return 'Use 2–6 distinct options and enter each correct option exactly as written.';
    }
  }
  if (type === 'true_false' && !['true', 'false'].includes(answer)) return 'Choose true or false as the correct answer.';
  if (type === 'numeric' && (answer.length > 100 || !numericAnswerPattern.test(answer) || !Number.isFinite(Number(answer)))) {
    return 'Enter a numeric answer such as 12.5 or 1.2e3.';
  }
  if (type === 'matching' && !answer.trim()) return 'Enter the expected matching pairs, one per line.';
  if (isWrittenQuestion(type) && !question.rubric.trim() && !answer.trim()) return 'Add a marking rubric or an expected answer.';
  if (!Number.isInteger(question.marks ?? 1) || (question.marks ?? 1) < 1 || (question.marks ?? 1) > 100) return 'Enter 1 to 100 marks.';
  return null;
}
