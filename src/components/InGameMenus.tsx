/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AssetLoadStatus } from '../engine/assets';

interface InGameMenusProps {
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  assetsStatus: AssetLoadStatus;
  campaignMissing: boolean;
  onImportSaveFile: (file: File) => void;
  onRetryAssets: () => void;
}

export default function InGameMenus({
  fileInputRef,
  assetsStatus,
  campaignMissing,
  onImportSaveFile,
  onRetryAssets,
}: InGameMenusProps) {
  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.txt"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            onImportSaveFile(f);
          }
          e.currentTarget.value = '';
        }}
      />

      {(assetsStatus === 'missing' || campaignMissing) && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/90 p-6">
          <div className="bg-[#080B14] border-2 border-[#E2E8F0] p-6 max-w-sm w-full text-center space-y-4">
            <h2 className="text-sm font-arcade text-[#F5C451]">GAME ASSETS MISSING</h2>
            <p className="text-xs text-[#9BA3B4] leading-relaxed">
              Extracted game sprites or campaign XML files could not be loaded from disk.
            </p>
            <button
              type="button"
              onClick={onRetryAssets}
              className="px-4 py-2 bg-[#D94814] hover:bg-[#EA580C] text-white text-xs font-arcade"
            >
              RETRY LOAD
            </button>
          </div>
        </div>
      )}
    </>
  );
}
