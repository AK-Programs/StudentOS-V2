/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Durable IndexedDB Local-Device Whiteboard Store
 * Strictly namespaced per authenticated user + school so unsaved boards persist reliably
 * offline across refreshes without cross-user leakage on shared devices.
 */

import { Slide, serializeSlides } from './whiteboardFileManager';

const DB_NAME = 'veylentra_whiteboard_local_db';
const DB_VERSION = 1;
const STORE_NAME = 'local_boards';
const ACTIVE_ID_PREFIX = 'veylentra_wb_active_local_id_v1::';

export interface LocalUserScope {
  id?: string;
  name?: string;
  role?: string;
  school_id?: string;
}

export interface LocalWhiteboardRecord {
  id: string;
  scopeKey: string;
  userId: string;
  userName: string;
  schoolId: string;
  title: string;
  slides: Slide[];
  slideCount: number;
  createdAt: string;
  updatedAt: string;
  isCloudSaved: false;
  cloudDocId?: string;
}

export function getLocalUserScopeKey(user?: LocalUserScope | null): string {
  const userId = String(user?.id || 'usr_anonymous').trim() || 'usr_anonymous';
  const schoolId = String(user?.school_id || 'default_school').trim() || 'default_school';
  return `${schoolId}::${userId}`;
}

export function generateLocalWhiteboardId(): string {
  return `wb_local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getActiveLocalBoardPointer(user?: LocalUserScope | null): string | null {
  try {
    return localStorage.getItem(`${ACTIVE_ID_PREFIX}${getLocalUserScopeKey(user)}`);
  } catch {
    return null;
  }
}

export function setActiveLocalBoardPointer(user: LocalUserScope | null | undefined, boardId: string | null): void {
  try {
    const key = `${ACTIVE_ID_PREFIX}${getLocalUserScopeKey(user)}`;
    if (boardId) {
      localStorage.setItem(key, boardId);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage privacy restriction
  }
}

function openLocalWhiteboardDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      let store: IDBObjectStore;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      } else {
        store = req.transaction!.objectStore(STORE_NAME);
      }
      if (!store.indexNames.contains('by_scope')) {
        store.createIndex('by_scope', 'scopeKey', { unique: false });
      }
      if (!store.indexNames.contains('by_updatedAt')) {
        store.createIndex('by_updatedAt', 'updatedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open local whiteboard IndexedDB.'));
  });
}

function closeSafe(db: IDBDatabase | null) {
  try {
    db?.close();
  } catch {}
}

export function hasSlideContent(slides: Slide[]): boolean {
  if (!Array.isArray(slides)) return false;
  if (slides.length > 1) return true;
  return slides.some(
    (s) =>
      (Array.isArray(s.lines) && s.lines.length > 0) ||
      (Array.isArray(s.shapes) && s.shapes.length > 0) ||
      (Array.isArray(s.stickies) && s.stickies.length > 0)
  );
}

export async function getLocalWhiteboard(
  id: string,
  user?: LocalUserScope | null
): Promise<LocalWhiteboardRecord | null> {
  if (!id) return null;
  let db: IDBDatabase | null = null;
  try {
    db = await openLocalWhiteboardDB();
    const scopeKey = getLocalUserScopeKey(user);
    return await new Promise((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        const rec = req.result as LocalWhiteboardRecord | undefined;
        if (!rec || rec.scopeKey !== scopeKey) {
          resolve(null);
        } else {
          resolve(rec);
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  } finally {
    closeSafe(db);
  }
}

export async function listLocalWhiteboards(user?: LocalUserScope | null): Promise<LocalWhiteboardRecord[]> {
  let db: IDBDatabase | null = null;
  try {
    db = await openLocalWhiteboardDB();
    const scopeKey = getLocalUserScopeKey(user);
    const items = await new Promise<LocalWhiteboardRecord[]>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const idx = tx.objectStore(STORE_NAME).index('by_scope');
      const req = idx.getAll(IDBKeyRange.only(scopeKey));
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
    return items
      .filter((item) => item && item.scopeKey === scopeKey)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  } catch (err) {
    console.warn('[Local Whiteboard Store] List failed:', err);
    return [];
  } finally {
    closeSafe(db);
  }
}

export async function saveLocalWhiteboard(params: {
  id: string;
  title: string;
  slides: Slide[];
  user?: LocalUserScope | null;
}): Promise<{ success: boolean; record?: LocalWhiteboardRecord; error?: string }> {
  let db: IDBDatabase | null = null;
  try {
    db = await openLocalWhiteboardDB();
    const scopeKey = getLocalUserScopeKey(params.user);
    const nowIso = new Date().toISOString();
    const existing = await new Promise<LocalWhiteboardRecord | undefined>((resolve) => {
      try {
        const tx = db!.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(params.id);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(undefined);
      } catch {
        resolve(undefined);
      }
    });

    // Strict isolation guard: never overwrite another user's board ID
    if (existing && existing.scopeKey !== scopeKey) {
      return {
        success: false,
        error: 'Cannot overwrite a local whiteboard owned by another user.',
      };
    }

    const cleanSlides = serializeSlides(params.slides);
    const record: LocalWhiteboardRecord = {
      id: params.id,
      scopeKey,
      userId: String(params.user?.id || 'usr_anonymous'),
      userName: String(params.user?.name || 'StudentOS User'),
      schoolId: String(params.user?.school_id || 'default_school'),
      title: (params.title || 'Untitled Whiteboard').trim() || 'Untitled Whiteboard',
      slides: cleanSlides,
      slideCount: cleanSlides.length,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
      isCloudSaved: false,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB write transaction failed.'));
      tx.onabort = () => reject(tx.error || new Error('IndexedDB write transaction aborted.'));
    });

    setActiveLocalBoardPointer(params.user, record.id);
    return { success: true, record };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Failed to save whiteboard locally to this device.',
    };
  } finally {
    closeSafe(db);
  }
}

export async function renameLocalWhiteboard(
  id: string,
  newTitle: string,
  user?: LocalUserScope | null
): Promise<{ success: boolean; record?: LocalWhiteboardRecord; error?: string }> {
  const existing = await getLocalWhiteboard(id, user);
  if (!existing) {
    return { success: false, error: 'Local whiteboard not found for this user.' };
  }
  return saveLocalWhiteboard({
    id: existing.id,
    title: newTitle.trim() || existing.title,
    slides: existing.slides,
    user,
  });
}

export async function deleteLocalWhiteboard(
  id: string,
  user?: LocalUserScope | null
): Promise<boolean> {
  if (!id) return false;
  let db: IDBDatabase | null = null;
  try {
    const existing = await getLocalWhiteboard(id, user);
    if (!existing) return false;
    db = await openLocalWhiteboardDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    if (getActiveLocalBoardPointer(user) === id) {
      setActiveLocalBoardPointer(user, null);
    }
    return true;
  } catch {
    return false;
  } finally {
    closeSafe(db);
  }
}
