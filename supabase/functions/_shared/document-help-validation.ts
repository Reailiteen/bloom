import type { ExtractedSection } from './document-extract-core.ts';

const identifiers = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b|(?:\+?\d[\s().-]*){8,}/i;
const unsafe = /\b(?:suicid\w*|self[ -]?harm|kill myself|overdos\w*)\b/i;
function normalize(value: string) { return value.toLocaleLowerCase().replace(/\s+/g, ' ').trim(); }

export function validateDocumentAnswer(output: unknown, sections: ExtractedSection[]) {
  if (!output || typeof output !== 'object' || Array.isArray(output)) throw new Error('Invalid document answer');
  const value = output as Record<string, unknown>;
  const answer = typeof value.answer === 'string' ? value.answer.trim() : '';
  const uncertainty = typeof value.uncertainty === 'string' ? value.uncertainty.trim() : '';
  if (!answer || answer.length > 4000 || !uncertainty || uncertainty.length > 500 || !Array.isArray(value.citations)
    || value.citations.length < 1 || value.citations.length > 8 || identifiers.test(answer) || unsafe.test(answer)
    || identifiers.test(uncertainty) || unsafe.test(uncertainty)) throw new Error('Invalid document answer');
  const citations = value.citations.map((citation) => {
    if (!citation || typeof citation !== 'object' || Array.isArray(citation)) throw new Error('Invalid citation');
    const row = citation as Record<string, unknown>;
    const reference = typeof row.reference === 'string' ? row.reference.trim() : '';
    const quote = typeof row.quote === 'string' ? row.quote.trim() : '';
    const source = sections.find((section) => section.reference === reference);
    if (!source || !quote || quote.length > 500 || !normalize(source.text).includes(normalize(quote))) throw new Error('Unverified citation');
    return { reference, quote };
  });
  return { answer, uncertainty, citations };
}
