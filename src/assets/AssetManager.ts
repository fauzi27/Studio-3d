import * as THREE from 'three';
import type { AssetRole, AssetSource, LoadedAssetRecord, ModelMetadata } from '../types/studio';
import { disposeObject3D } from '../utils/disposal';

export interface StoredAssetEntry {
  record: LoadedAssetRecord;
  object: THREE.Group;
  animations: THREE.AnimationClip[];
}

export class AssetManager {
  private readonly entries = new Map<string, StoredAssetEntry>();
  private counter = 0;

  public generateId(prefix: string): string {
    this.counter += 1;
    return `${prefix}-${Date.now().toString(36)}-${this.counter}`;
  }

  public addAsset(params: {
    id?: string;
    name: string;
    role: AssetRole;
    source: AssetSource;
    sourceUrl?: string;
    fileSizeBytes?: number;
    object: THREE.Group;
    animations: THREE.AnimationClip[];
    metadata: ModelMetadata;
  }): StoredAssetEntry {
    const id = params.id ?? this.generateId(params.role);
    const entry: StoredAssetEntry = {
      record: {
        id,
        name: params.name,
        role: params.role,
        source: params.source,
        sourceUrl: params.sourceUrl,
        fileSizeBytes: params.fileSizeBytes,
        loadedAt: Date.now(),
        isActive: false,
        metadata: params.metadata,
      },
      object: params.object,
      animations: params.animations,
    };

    if (this.entries.has(id)) {
      this.removeAsset(id);
    }

    this.entries.set(id, entry);
    return entry;
  }

  public getEntry(id: string | null): StoredAssetEntry | null {
    if (!id) return null;
    return this.entries.get(id) ?? null;
  }

  public setActiveForRole(role: AssetRole, activeId: string | null): void {
    for (const entry of this.entries.values()) {
      if (entry.record.role === role) {
        entry.record.isActive = entry.record.id === activeId;
      }
    }
  }

  public getRecords(): LoadedAssetRecord[] {
    return Array.from(this.entries.values())
      .map((e) => ({ ...e.record }))
      .sort((a, b) => {
        if (a.source === 'builtin' && b.source !== 'builtin') return 1;
        if (a.source !== 'builtin' && b.source === 'builtin') return -1;
        return b.loadedAt - a.loadedAt;
      });
  }

  public removeAsset(id: string): boolean {
    const entry = this.entries.get(id);
    if (!entry) return false;
    entry.object.removeFromParent();
    disposeObject3D(entry.object);
    this.entries.delete(id);
    return true;
  }

  public disposeAll(): void {
    for (const entry of this.entries.values()) {
      entry.object.removeFromParent();
      disposeObject3D(entry.object);
    }
    this.entries.clear();
  }
}
