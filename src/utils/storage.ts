import { get, set, del, keys } from 'idb-keyval';
import { ReadingProgress, CropSettings } from '../types';

const PROGRESS_PREFIX = 'pdf_progress_';
const LAST_DOC_KEY = 'pdf_last_opened_id';

export const defaultCropSettings: CropSettings = {
  enabled: false,
  auto: false,
  top: 10,
  bottom: 10,
  left: 8,
  right: 8,
  asymmetricEvenOdd: false,
  evenLeft: 8,
  evenRight: 8,
};

export async function saveReadingProgress(progress: ReadingProgress): Promise<void> {
  try {
    const key = `${PROGRESS_PREFIX}${progress.docId}`;
    await set(key, {
      ...progress,
      lastReadAt: Date.now(),
    });
    await set(LAST_DOC_KEY, progress.docId);
  } catch (err) {
    console.warn('Failed to save reading progress to IndexedDB:', err);
  }
}

export async function getReadingProgress(docId: string): Promise<ReadingProgress | null> {
  try {
    const key = `${PROGRESS_PREFIX}${docId}`;
    const data = await get<ReadingProgress>(key);
    return data || null;
  } catch (err) {
    console.warn('Failed to load reading progress from IndexedDB:', err);
    return null;
  }
}

export async function getLastOpenedDocId(): Promise<string | null> {
  try {
    return (await get<string>(LAST_DOC_KEY)) || null;
  } catch (err) {
    return null;
  }
}

export async function getAllProgressHistory(): Promise<ReadingProgress[]> {
  try {
    const allKeys = await keys();
    const progressKeys = allKeys.filter((k) => typeof k === 'string' && k.startsWith(PROGRESS_PREFIX));
    
    const items: ReadingProgress[] = [];
    for (const key of progressKeys) {
      const item = await get<ReadingProgress>(key);
      if (item) items.push(item);
    }

    return items.sort((a, b) => b.lastReadAt - a.lastReadAt);
  } catch (err) {
    console.warn('Failed to fetch progress history:', err);
    return [];
  }
}

export async function clearProgress(docId: string): Promise<void> {
  try {
    await del(`${PROGRESS_PREFIX}${docId}`);
  } catch (err) {
    console.warn('Failed to clear progress:', err);
  }
}

/**
 * Generate a consistent document hash/id from file properties or URL
 */
export function generateDocId(fileOrUrlName: string, size?: number): string {
  const str = `${fileOrUrlName}_${size || 0}`;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return `doc_${Math.abs(hash).toString(36)}`;
}
