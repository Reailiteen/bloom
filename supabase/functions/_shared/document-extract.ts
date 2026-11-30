import { Unzip, UnzipInflate } from 'npm:fflate@0.8.2';
import { getResolvedPDFJS } from 'npm:unpdf@2.2.3';
import {
  checkByteSize,
  checkTimeBudget,
  DEFAULT_MAX_BYTES,
  decodeXmlText,
  DEFAULT_MAX_MS,
  MAX_DOCX_UNCOMPRESSED,
  MAX_PAGES,
  MAX_TEXT,
  parseDocxXmlSections,
  selectRelevantSections,
  textSize,
  validateDocxArchive,
  type ExtractedSection,
  type ExtractOptions,
} from './document-extract-core.ts';

export type { ExtractedSection, ExtractOptions };
export { selectRelevantSections };

export function extractDocxSections(bytes: Uint8Array, options: ExtractOptions = {}): ExtractedSection[] {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxMs = options.maxMs ?? DEFAULT_MAX_MS;
  const now = options.now ?? Date.now;
  const startedAt = now();

  checkByteSize(bytes, maxBytes);
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error('This file is not a DOCX archive');
  validateDocxArchive(bytes);
  checkTimeBudget(startedAt, maxMs, now);

  const chunks: Uint8Array[] = [];
  let totalInflated = 0;
  let foundDocXml = false;
  let streamError: Error | null = null;

  const unzip = new Unzip((file) => {
    if (file.name !== 'word/document.xml') return;
    foundDocXml = true;
    file.ondata = (err, data) => {
      if (streamError) return;
      if (err) {
        streamError = new Error('Invalid DOCX archive');
        return;
      }
      totalInflated += data.length;
      if (totalInflated > MAX_DOCX_UNCOMPRESSED) {
        streamError = new Error('DOCX content is too large to process');
        return;
      }
      try {
        checkTimeBudget(startedAt, maxMs, now);
      } catch (e) {
        streamError = e instanceof Error ? e : new Error('Document extraction timed out');
        return;
      }
      if (data.length > 0) chunks.push(data);
    };
    file.start();
  });
  unzip.register(UnzipInflate);
  unzip.push(bytes, true);

  if (streamError) throw streamError;
  if (!foundDocXml) throw new Error('This DOCX file does not contain a readable document');

  const document = new Uint8Array(totalInflated);
  let offset = 0;
  for (const chunk of chunks) {
    document.set(chunk, offset);
    offset += chunk.length;
  }
  const xml = new TextDecoder('utf-8', { fatal: true }).decode(document);
  return parseDocxXmlSections(xml, { startedAt, maxMs, now });
}

export async function extractPdfSections(bytes: Uint8Array, options: ExtractOptions = {}): Promise<ExtractedSection[]> {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxMs = options.maxMs ?? DEFAULT_MAX_MS;
  const now = options.now ?? Date.now;
  const startedAt = now();

  checkByteSize(bytes, maxBytes);
  if (bytes.length < 5 || new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') throw new Error('This file is not a PDF');
  const pdfjs = await getResolvedPDFJS();
  const task = pdfjs.getDocument({ data: bytes, disableFontFace: true, useSystemFonts: true });
  const document = await task.promise;
  try {
    if (!document.numPages || document.numPages > MAX_PAGES) throw new Error('PDF page count is outside the supported range');
    const sections: ExtractedSection[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      checkTimeBudget(startedAt, maxMs, now);
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items.map((item) => 'str' in item ? item.str : '').join(' ').replace(/\s+/g, ' ').trim();
      if (text) sections.push({ reference: `Page ${pageNumber}`, text });
      if (textSize(sections) > MAX_TEXT) throw new Error('Document text is too long to process');
      checkTimeBudget(startedAt, maxMs, now);
    }
    if (!sections.length) throw new Error('No selectable text was found. Scanned PDFs are not supported.');
    return sections;
  } finally {
    await task.destroy();
  }
}

export type ExtractionBatch = { cursor: number; finished: boolean; gaps: number; sections: ExtractedSection[] };

function boundedSection(section: ExtractedSection): ExtractedSection {
  return { ...section, text: section.text.slice(0, 6000) };
}

export async function extractPdfBatch(bytes: Uint8Array, cursor: number, maximum = 8): Promise<ExtractionBatch> {
  checkByteSize(bytes, DEFAULT_MAX_BYTES);
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') throw new Error('This file is not a PDF');
  const startedAt = Date.now();
  const pdfjs = await getResolvedPDFJS();
  const task = pdfjs.getDocument({ data: bytes, disableFontFace: true, useSystemFonts: true });
  try {
    const document = await task.promise;
    const total = Math.min(document.numPages, MAX_PAGES);
    if (!total || cursor >= total) throw new Error('PDF page count is outside the supported range');
    const sections: ExtractedSection[] = [];
    let gaps = 0;
    let pageNumber = cursor;
    while (pageNumber < Math.min(total, cursor + maximum)) {
      if (pageNumber > cursor && Date.now() - startedAt > DEFAULT_MAX_MS) break;
      pageNumber++;
      try {
        const page = await document.getPage(pageNumber);
        try {
          const content = await page.getTextContent();
          const text = content.items.map((item) => 'str' in item ? item.str : '').join(' ').replace(/\s+/g, ' ').trim();
          if (text) sections.push(boundedSection({ reference: 'Page ' + pageNumber, text }));
          if (!text || text.length > 6000) gaps++;
        } finally { page.cleanup(); }
      } catch { gaps++; }
    }
    const finished = pageNumber === total;
    if (finished && document.numPages > total) gaps++;
    return { cursor: pageNumber, finished, gaps, sections };
  } finally { await task.destroy(); }
}

function readPresentationParts(bytes: Uint8Array) {
  checkByteSize(bytes, DEFAULT_MAX_BYTES);
  validateDocxArchive(bytes);
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const files = new Map<string, string>();
  const startedAt = Date.now();
  let failed = false;
  let total = 0;
  const unzip = new Unzip((file) => {
    if (!/^ppt\/(?:presentation\.xml|_rels\/presentation\.xml\.rels|slides\/slide\d+\.xml)$/.test(file.name)) return;
    const chunks: Uint8Array[] = [];
    let length = 0;
    file.ondata = (error, data, final) => {
      if (failed) return;
      if (error || Date.now() - startedAt > DEFAULT_MAX_MS || (total += data.length) > MAX_DOCX_UNCOMPRESSED) {
        failed = true; return;
      }
      chunks.push(data); length += data.length;
      if (final) {
        const output = new Uint8Array(length);
        let offset = 0;
        for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.length; }
        files.set(file.name, decoder.decode(output));
      }
    };
    file.start();
  });
  unzip.register(UnzipInflate);
  unzip.push(bytes, true);
  if (failed || !files.has('ppt/presentation.xml') || !files.has('ppt/_rels/presentation.xml.rels')) {
    throw new Error('Presentation content could not be read');
  }
  return files;
}

export function extractPptxBatch(bytes: Uint8Array, cursor: number, maximum = 8): ExtractionBatch {
  const files = readPresentationParts(bytes);
  const relationships = new Map<string, string>();
  for (const [tag] of files.get('ppt/_rels/presentation.xml.rels')!.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /\bId="([^"]+)"/.exec(tag)?.[1];
    const target = /\bTarget="(?:\/ppt\/)?(slides\/slide\d+\.xml)"/.exec(tag)?.[1];
    if (id && target) relationships.set(id, 'ppt/' + target);
  }
  const ids = Array.from(files.get('ppt/presentation.xml')!.matchAll(/<p:sldId\b[^>]*\br:id="([^"]+)"[^>]*>/g), (match) => match[1]);
  const total = Math.min(ids.length, MAX_PAGES);
  if (!total || cursor >= total) throw new Error('Presentation has no supported slides');
  const sections: ExtractedSection[] = [];
  const end = Math.min(cursor + maximum, total);
  let gaps = 0;
  for (let index = cursor; index < end; index++) {
    const path = relationships.get(ids[index]);
    const xml = path ? files.get(path) : null;
    const lines = xml ? Array.from(xml.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g), (match) => decodeXmlText(match[1])).filter(Boolean) : [];
    const text = lines.join(' ');
    if (text) sections.push(boundedSection({ reference: 'Slide ' + (index + 1), text, ...(lines[0]?.length <= 120 ? { heading: lines[0] } : {}) }));
    if (!text || text.length > 6000) gaps++;
  }
  if (end === total && ids.length > total) gaps++;
  return { cursor: end, finished: end === total, gaps, sections };
}
