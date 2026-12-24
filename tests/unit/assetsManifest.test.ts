import { describe, expect, it } from 'vitest';
import manifest from '../../src/data/assets.manifest.json';

const requiredIds = [
  'street/footpath',
  'street/verge',
  'street/kerb',
  'street/eucalypt-canopy',
  'street/awning',
  'street/letterbox',
  'bill/push',
  'bill/slow',
  'bill/shush',
  'bill/panic',
  'bill/eyes-fresh',
  'bill/eyes-tired',
  'bill/eyes-bloodshot',
  'lulu/sleeping',
  'lulu/stirring',
  'lulu/grunting',
  'lulu/awake',
  'lulu/crying',
  'pram/body',
  'pram/hood',
  'pram/wheel',
  'hazard/pothole',
  'hazard/kerb',
  'hazard/bin',
  'hazard/sprinkler',
  'hazard/magpie',
  'zone/sun',
  'zone/shade',
  'pickup/hood',
  'fx/z',
  'fx/dust',
  'fx/sparkle',
  'ui/logo',
  'ui/wake-face',
  'ui/progress-home'
];

describe('First Walk asset manifest', () => {
  it('declares exactly the original local asset contract with resolved local fallbacks', () => {
    expect(manifest.schemaVersion).toBe(1);
    expect(manifest.assets.map((asset) => asset.id).sort()).toEqual([...requiredIds].sort());
    for (const asset of manifest.assets) {
      expect(asset.provenance).toBe('Project original');
      expect(asset.licence).toContain('Project-owned');
      expect(asset.fallback.source).toBe('src/art/firstWalkArt.ts');
      expect(asset.fallback.export).toMatch(/^draw[A-Z]/);
    }
  });
});
