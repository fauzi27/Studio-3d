/**
 * Local IndexedDB manager for persisting imported asset metadata and
 * studio preferences without requiring a backend server.
 */

import type { ProjectListItem, StudioProjectData } from '../types/studio';
import { parseAndValidateScript } from '../script/ScriptParser';

const DB_NAME = 'cinematic_studio_db';
const DB_VERSION = 2;
const STORE_ASSETS = 'asset_history';
const STORE_PROJECTS = 'projects';

export interface AssetHistoryRecord {
  id: string;
  name: string;
  role: 'character' | 'environment';
  source: 'file' | 'url';
  sourceUrl?: string;
  fileSizeBytes?: number;
  animationCount: number;
  triangleCount: number;
  savedAt: number;
}

export class IndexedDBManager {
  private dbPromise: Promise<IDBDatabase | null> | null = null;

  private open(): Promise<IDBDatabase | null> {
    if (this.dbPromise) return this.dbPromise;
    if (typeof indexedDB === 'undefined') {
      return Promise.resolve(null);
    }

    this.dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_ASSETS)) {
            db.createObjectStore(STORE_ASSETS, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
            db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    return this.dbPromise;
  }

  public async saveAssetHistory(record: AssetHistoryRecord): Promise<void> {
    const db = await this.open();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_ASSETS, 'readwrite');
        tx.objectStore(STORE_ASSETS).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  public async listAssetHistory(): Promise<AssetHistoryRecord[]> {
    const db = await this.open();
    if (!db) return [];
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_ASSETS, 'readonly');
        const req = tx.objectStore(STORE_ASSETS).getAll();
        req.onsuccess = () => {
          const rows = (req.result || []) as AssetHistoryRecord[];
          rows.sort((a, b) => b.savedAt - a.savedAt);
          resolve(rows.slice(0, 20));
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  public async saveProject(project: StudioProjectData): Promise<void> {
    const db = await this.open();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_PROJECTS, 'readwrite');
        tx.objectStore(STORE_PROJECTS).put(project);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  public async loadProject(id: string): Promise<StudioProjectData | null> {
    const db = await this.open();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_PROJECTS, 'readonly');
        const req = tx.objectStore(STORE_PROJECTS).get(id);
        req.onsuccess = () => resolve((req.result as StudioProjectData) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  public async deleteProject(id: string): Promise<void> {
    const db = await this.open();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_PROJECTS, 'readwrite');
        tx.objectStore(STORE_PROJECTS).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  public async listProjects(): Promise<ProjectListItem[]> {
    const db = await this.open();
    if (!db) return [];
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_PROJECTS, 'readonly');
        const req = tx.objectStore(STORE_PROJECTS).getAll();
        req.onsuccess = () => {
          const rows = (req.result || []) as StudioProjectData[];
          const items: ProjectListItem[] = rows.map((p) => {
            const parsed = parseAndValidateScript(p.scriptRawJson);
            return {
              id: p.id,
              name: p.name,
              savedAt: p.savedAt,
              sceneCount: parsed.ok ? parsed.scenes.length : 0,
              durationSec: parsed.ok ? parsed.totalDuration : 0,
            };
          });
          items.sort((a, b) => b.savedAt - a.savedAt);
          resolve(items);
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }
}
