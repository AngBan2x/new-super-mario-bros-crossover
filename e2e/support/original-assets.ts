import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const extractedRoot = resolve(process.cwd(), 'public/assets/extracted');

export function hasExtractedOriginalAssets(...relativePaths: string[]): boolean {
  return relativePaths.every((path) => existsSync(resolve(extractedRoot, path)));
}

export const originalAssetsSkipReason =
  'Requires locally extracted original game assets. Run the documented asset extraction before this browser test.';
