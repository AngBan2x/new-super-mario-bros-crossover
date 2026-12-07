import { afterEach, describe, expect, it, vi } from 'vitest';
import { assets } from '../engine/assets';

describe('lazy original music catalog loading', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads the catalog once and reuses it for subsequent callers', async () => {
    const catalog = { schemaVersion: 1, resources: [], games: [] };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => catalog,
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = await assets.ensureMusicCatalogLoaded();
    const second = await assets.ensureMusicCatalogLoaded();

    expect(first).toBe(catalog);
    expect(second).toBe(catalog);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/assets/extracted/music-catalog.json');
  });
});
