export const assessmentKinds = ['assignment', 'quiz', 'midterm', 'final', 'other'] as const;
export type AssessmentKind = typeof assessmentKinds[number];
export type AssessmentDate =
  | { precision: 'unknown' }
  | { precision: 'exact'; date: string }
  | { precision: 'approximate'; label: string }
  | { precision: 'approximate'; start: string; end: string; label?: string };

export type AssessmentDraft = {
  title: string;
  kind: AssessmentKind;
  date: AssessmentDate;
  weight?: number;
  reminder?: boolean;
};

const words: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};
const kinds: Record<string, AssessmentKind> = {
  assignment: 'assignment', assignments: 'assignment', quiz: 'quiz', quizzes: 'quiz',
  midterm: 'midterm', midterms: 'midterm', final: 'final', finals: 'final',
};
const names: Record<AssessmentKind, string> = {
  assignment: 'Assignment', quiz: 'Quiz', midterm: 'Midterm', final: 'Final', other: 'Other',
};

export function previewAssessmentBatch(input: string): AssessmentDraft[] {
  const groups = input.trim().toLowerCase().split(/\s*(?:,\s*(?:and\s+)?|\band\b)\s*/);
  const quantities = new Map<AssessmentKind, number>();
  let count = 0;
  for (const group of groups) {
    const match = /^(\d{1,2}|[a-z]+)\s+([a-z]+)$/.exec(group);
    const kind = match ? kinds[match[2]] : undefined;
    const quantity = match ? words[match[1]] ?? Number(match[1]) : 0;
    if (!kind || !Number.isInteger(quantity) || quantity < 1 || count + quantity > 50) {
      throw new Error('Enter quantities and assessment types, for example “three assignments, two quizzes and one final.” Choose up to 50.');
    }
    quantities.set(kind, (quantities.get(kind) ?? 0) + quantity);
    count += quantity;
  }
  return [...quantities].flatMap(([kind, quantity]) =>
    Array.from({ length: quantity }, (_, index) => ({
      kind,
      title: quantity === 1 ? names[kind] : names[kind] + ' ' + (index + 1),
      date: { precision: 'unknown' as const },
    })));
}

export function isStudyDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(value + 'T12:00:00.000Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function serializeAssessment(entry: AssessmentDraft) {
  const { date } = entry;
  const start = date.precision === 'exact' ? date.date : 'start' in date ? date.start : null;
  const end = 'end' in date ? date.end : null;
  const label = 'label' in date ? date.label?.trim() || null : null;
  if (!entry.title.trim()) throw new Error('Enter an assessment title.');
  if ((start !== null && !isStudyDate(start)) || (end !== null && (!isStudyDate(end) || end <= (start ?? '')))) {
    throw new Error('Use valid dates in YYYY-MM-DD format and put the end after the start of a range.');
  }
  if (date.precision === 'approximate' && !start && !label) throw new Error('Enter an approximate date label or a date range.');
  if (entry.weight !== undefined && !(entry.weight > 0 && entry.weight <= 100)) throw new Error('Enter a weight above 0 and up to 100%.');
  return { title: entry.title.trim(), kind: entry.kind, date_precision: date.precision,
    date_start: start, date_end: end, date_label: label, weight: entry.weight ?? null,
    reminder: Boolean(start && entry.reminder) };
}

export function suggestStudyCategory(title: string) {
  if (/\b(math|algebra|geometry|calculus|statistics|arithmetic)\b/i.test(title)) return 'Mathematics';
  if (/\b(science|biology|chemistry|physics|astronomy|geology)\b/i.test(title)) return 'Science';
  if (/\b(language|english|arabic|french|literature|writing)\b/i.test(title)) return 'Language and literature';
  if (/\b(history|geography|economics|psychology|sociology|politics)\b/i.test(title)) return 'Social studies';
  if (/\b(programming|computer|coding|software)\b/i.test(title)) return 'Computing';
  if (/\b(art|music|design|theater|theatre)\b/i.test(title)) return 'Arts';
  return '';
}
