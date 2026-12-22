import React, { useState } from 'react';
import { FolderOpen, Globe, Trash2, Box, User } from 'lucide-react';
import type { AssetRole, LoadedAssetRecord } from '../types/studio';
import { formatBytes, formatCompactCount, formatDimensions } from '../utils/format';

interface AssetPanelProps {
  assets: LoadedAssetRecord[];
  activeCharacterId: string | null;
  activeEnvironmentId: string | null;
  importRole: AssetRole;
  loading: boolean;
  onChangeImportRole: (role: AssetRole) => void;
  onTriggerFilePicker: (role: AssetRole) => void;
  onImportUrl: (url: string, role: AssetRole) => void;
  onSelectAsset: (assetId: string) => void;
  onRemoveAsset: (assetId: string) => void;
}

export const AssetPanel: React.FC<AssetPanelProps> = ({
  assets,
  activeCharacterId,
  activeEnvironmentId,
  importRole,
  loading,
  onChangeImportRole,
  onTriggerFilePicker,
  onImportUrl,
  onSelectAsset,
  onRemoveAsset,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);

  const activeCharacter = assets.find((a) => a.id === activeCharacterId) ?? null;
  const activeEnvironment = assets.find((a) => a.id === activeEnvironmentId) ?? null;
  const inspected = activeCharacter ?? activeEnvironment;

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setUrlError('Enter a direct .glb or .gltf URL.');
      return;
    }
    setUrlError(null);
    onImportUrl(trimmed, importRole);
    setUrlInput('');
  };

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto p-4 studio-scroll">
      {/* Import Controls */}
      <section aria-label="Import 3D asset" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-zinc-200 tracking-wide">Import GLB / GLTF</h2>
          <span className="text-[11px] text-zinc-500">Device or URL</span>
        </div>

        {/* Role segmented control */}
        <div
          className="grid grid-cols-2 gap-1 rounded-md bg-[#0c0e12] p-1"
          role="group"
          aria-label="Import target role"
        >
          <button
            type="button"
            onClick={() => onChangeImportRole('character')}
            className={`flex items-center justify-center gap-1.5 rounded px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              importRole === 'character'
                ? 'bg-[#222732] text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <User className="h-3.5 w-3.5" aria-hidden="true" />
            Character
          </button>
          <button
            type="button"
            onClick={() => onChangeImportRole('environment')}
            className={`flex items-center justify-center gap-1.5 rounded px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              importRole === 'environment'
                ? 'bg-[#222732] text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Box className="h-3.5 w-3.5" aria-hidden="true" />
            Environment
          </button>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => onTriggerFilePicker(importRole)}
          className="flex w-full items-center justify-center gap-2 rounded-md border border-white/10 bg-[#191d25] px-3 py-2.5 text-xs font-medium text-zinc-100 transition-colors hover:border-[#e5a00d]/60 hover:bg-[#222732] disabled:opacity-50 min-h-[42px]"
        >
          <FolderOpen className="h-4 w-4 text-[#e5a00d]" aria-hidden="true" />
          Choose {importRole === 'character' ? 'Character' : 'Environment'} File
        </button>

        {/* Cloud / Direct URL import */}
        <form onSubmit={handleUrlSubmit} className="space-y-1.5">
          <label htmlFor="glb-url-input" className="block text-[11px] text-zinc-400">
            Load from URL
          </label>
          <div className="flex gap-1.5">
            <input
              id="glb-url-input"
              type="url"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (urlError) setUrlError(null);
              }}
              placeholder="https://.../model.glb"
              className="min-w-0 flex-1 rounded-md border border-white/10 bg-[#0c0e12] px-2.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-[#e5a00d] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              aria-label="Load model from URL"
              className="flex shrink-0 items-center justify-center rounded-md border border-white/10 bg-[#191d25] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-[#222732] disabled:opacity-50"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          {urlError && <p className="text-[11px] text-amber-400">{urlError}</p>}
        </form>
      </section>

      <div className="h-px bg-white/[0.06]" />

      {/* Loaded Library */}
      <section aria-label="Loaded scene assets" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-zinc-200 tracking-wide">Scene Library</h2>
          <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
            {assets.length}
          </span>
        </div>

        <ul className="space-y-1.5">
          {assets.map((asset) => {
            const isSelected = asset.id === activeCharacterId || asset.id === activeEnvironmentId;
            return (
              <li key={asset.id} className="group flex items-stretch gap-1">
                <button
                  type="button"
                  onClick={() => onSelectAsset(asset.id)}
                  className={`flex min-w-0 flex-1 flex-col items-start rounded-md border px-3 py-2 text-left transition-colors ${
                    isSelected
                      ? 'border-[#e5a00d]/60 bg-[#1e2128]'
                      : 'border-white/[0.06] bg-[#161920] hover:border-white/15 hover:bg-[#1a1e26]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium text-zinc-100">
                      {asset.name}
                    </span>
                    <span
                      className={`shrink-0 text-[10px] font-medium whitespace-nowrap ${
                        isSelected ? 'text-[#e5a00d]' : 'text-zinc-500'
                      }`}
                    >
                      {isSelected ? 'Active' : asset.role === 'character' ? 'Char' : 'Env'}
                    </span>
                  </div>
                  <div className="mt-1 flex w-full items-center gap-1.5 font-mono text-[10px] text-zinc-400 tabular-nums whitespace-nowrap overflow-hidden">
                    <span>{asset.metadata.animations.length} clips</span>
                    <span className="text-zinc-600" aria-hidden="true">·</span>
                    <span>{formatCompactCount(asset.metadata.triangleCount)} tris</span>
                    <span className="text-zinc-600" aria-hidden="true">·</span>
                    <span className="truncate">
                      {asset.source === 'builtin'
                        ? 'Demo'
                        : asset.role === 'character'
                          ? 'Char'
                          : 'Env'}
                    </span>
                  </div>
                </button>
                {asset.source !== 'builtin' && (
                  <button
                    type="button"
                    onClick={() => onRemoveAsset(asset.id)}
                    aria-label={`Remove ${asset.name}`}
                    className="flex shrink-0 items-center justify-center rounded-md border border-white/[0.06] bg-[#161920] px-2 text-zinc-500 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Model Technical Inspection */}
      {inspected && (
        <>
          <div className="h-px bg-white/[0.06]" />
          <section aria-label="Model details" className="space-y-2.5">
            <h2 className="text-xs font-semibold text-zinc-200 tracking-wide">Model Info</h2>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
              <div>
                <dt className="text-zinc-500">Meshes</dt>
                <dd className="font-mono text-zinc-200 tabular-nums">
                  {inspected.metadata.meshCount}
                  {inspected.metadata.skinnedMeshCount > 0
                    ? ` (${inspected.metadata.skinnedMeshCount} skinned)`
                    : ''}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">Triangles</dt>
                <dd className="font-mono text-zinc-200 tabular-nums">
                  {formatCompactCount(inspected.metadata.triangleCount)}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">Skeleton</dt>
                <dd className="font-mono text-zinc-200 tabular-nums">
                  {inspected.metadata.hasSkeleton
                    ? `${inspected.metadata.boneCount} bones`
                    : 'Rigid hierarchy'}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">Materials / Tex</dt>
                <dd className="font-mono text-zinc-200 tabular-nums">
                  {inspected.metadata.materialCount} / {inspected.metadata.textureCount}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-zinc-500">Dimensions</dt>
                <dd className="font-mono text-zinc-200 tabular-nums">
                  {formatDimensions(inspected.metadata.dimensions)}
                </dd>
              </div>
              {inspected.fileSizeBytes !== undefined && (
                <div className="col-span-2">
                  <dt className="text-zinc-500">File size</dt>
                  <dd className="font-mono text-zinc-200 tabular-nums">
                    {formatBytes(inspected.fileSizeBytes)}
                  </dd>
                </div>
              )}
              {inspected.metadata.generator && (
                <div className="col-span-2">
                  <dt className="text-zinc-500">Generator</dt>
                  <dd className="truncate text-zinc-300">{inspected.metadata.generator}</dd>
                </div>
              )}
            </dl>
          </section>
        </>
      )}
    </div>
  );
};
