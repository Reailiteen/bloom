import type { DocumentPickerAsset } from 'expo-document-picker';
import { File as ExpoFile } from 'expo-file-system';
import { checkFileByteSizeBeforeBuffer, runDocumentUpload } from './document-lifecycle';
import { confirmGrowthDocument, createGrowthDocument, uploadGrowthDocumentContent } from './growth-modules';

export const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const pptxMime = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
export const epubMime = 'application/epub+zip';

export function growthDocumentFormat(moduleId: 'study' | 'read', name: string) {
  const fileName = name.toLowerCase();
  if (fileName.endsWith('.pdf')) return { format: 'pdf' as const, mimeType: 'application/pdf' };
  if (moduleId === 'study' && fileName.endsWith('.docx')) return { format: 'docx' as const, mimeType: docxMime };
  if (moduleId === 'study' && fileName.endsWith('.pptx')) return { format: 'pptx' as const, mimeType: pptxMime };
  if (moduleId === 'read' && fileName.endsWith('.epub')) return { format: 'epub' as const, mimeType: epubMime };
  return null;
}

export async function uploadPickedGrowthDocument(input: {
  moduleId: 'study' | 'read'; itemId: string; title: string; asset: DocumentPickerAsset; requestId: string;
}) {
  const { moduleId, itemId, title, asset, requestId } = input;
  const supported = growthDocumentFormat(moduleId, asset.name);
  if (!supported) throw new Error('This file format is not supported.');
  const maxMegabytes = moduleId === 'study' ? 10 : 25;
  const maxBytes = maxMegabytes * 1024 * 1024;
  const checkedBytes = await checkFileByteSizeBeforeBuffer({
    reportedSize: asset.file?.size ?? asset.size,
    maxBytes,
    inspectSize: () => {
      const info = new ExpoFile(asset.uri).info();
      return info.exists ? info.size : null;
    },
  });
  const content = asset.file ? await asset.file.arrayBuffer() : await new ExpoFile(asset.uri).arrayBuffer();
  if (!content.byteLength || content.byteLength > maxBytes || content.byteLength !== checkedBytes) {
    throw new Error('Choose a non-empty file smaller than ' + maxMegabytes + ' MB.');
  }
  return runDocumentUpload({
    prepare: () => createGrowthDocument({ moduleId, itemId, title, fileName: asset.name, format: supported.format,
      mimeType: supported.mimeType, byteSize: content.byteLength, requestId }),
    uploadObject: (storagePath) => uploadGrowthDocumentContent(storagePath, content, supported.mimeType),
    confirm: confirmGrowthDocument,
  });
}
