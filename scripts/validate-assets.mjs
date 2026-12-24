#!/usr/bin/env node
/* global console, process */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve, isAbsolute, extname } from 'node:path';
import { gzipSync } from 'node:zlib';

const repo = process.cwd();
const manifestPath = process.argv[2] ?? 'src/data/assets.manifest.json';
const requiredIds = new Set([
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
]);
const errors = [];
const fail = (message) => errors.push(message);
const isLocalFile = (path) =>
  typeof path === 'string' &&
  path.length > 0 &&
  !isAbsolute(path) &&
  !path.includes('..') &&
  !/^[a-z]+:/i.test(path);
const resolveLocal = (path) => resolve(repo, path);

let manifest;
try {
  manifest = JSON.parse(readFileSync(resolveLocal(manifestPath), 'utf8'));
} catch (error) {
  console.error(`Asset manifest cannot be read: ${error.message}`);
  process.exit(1);
}
if (manifest.schemaVersion !== 1) fail('schemaVersion must equal 1');
const budgets = manifest.budgets ?? {};
for (const key of [
  'initialGzipBytes',
  'maxSvgBytes',
  'maxAtlasWidth',
  'maxAtlasHeight',
  'maxAtlasGzipBytes'
])
  if (!Number.isFinite(budgets[key]) || budgets[key] <= 0)
    fail(`budget ${key} must be a positive finite number`);
if (!Array.isArray(manifest.assets)) fail('assets must be an array');
const seen = new Set();
let payload = 0;
for (const asset of manifest.assets ?? []) {
  if (!asset || typeof asset !== 'object') {
    fail('asset must be an object');
    continue;
  }
  if (!requiredIds.has(asset.id)) fail(`unexpected asset id: ${asset.id}`);
  if (seen.has(asset.id)) fail(`duplicate asset id: ${asset.id}`);
  seen.add(asset.id);
  if (!['svg', 'atlas', 'generated-vector', 'audio'].includes(asset.type))
    fail(`${asset.id}: unsupported type ${asset.type}`);
  if (!isLocalFile(asset.source) || !existsSync(resolveLocal(asset.source)))
    fail(`${asset.id}: missing or unsafe source ${asset.source}`);
  if (
    !asset.render ||
    !Number.isFinite(asset.render.width) ||
    asset.render.width <= 0 ||
    !Number.isFinite(asset.render.height) ||
    asset.render.height <= 0
  )
    fail(`${asset.id}: render dimensions must be positive finite numbers`);
  if (typeof asset.provenance !== 'string' || !asset.provenance.trim())
    fail(`${asset.id}: provenance is required`);
  if (typeof asset.licence !== 'string' || !asset.licence.trim())
    fail(`${asset.id}: licence is required`);
  const fallback = asset.fallback;
  if (
    !fallback ||
    !isLocalFile(fallback.source) ||
    !existsSync(resolveLocal(fallback.source)) ||
    !fallback.export
  )
    fail(`${asset.id}: local fallback source and export are required`);
  if (
    fallback?.source === asset.source &&
    fallback?.export &&
    !readFileSync(resolveLocal(fallback.source), 'utf8').includes(`export const ${fallback.export}`)
  )
    fail(`${asset.id}: fallback export ${fallback.export} is absent`);
  if (asset.type === 'generated-vector' && extname(asset.source) !== '.ts')
    fail(`${asset.id}: generated-vector must reference a .ts source`);
  if (asset.type === 'svg') {
    if (extname(asset.source) !== '.svg') fail(`${asset.id}: svg must reference a .svg source`);
    const body = readFileSync(resolveLocal(asset.source), 'utf8');
    if (!/<svg\b/.test(body) || /<script\b|on\w+\s*=|(?:href|url)\s*\([^)]*https?:/i.test(body))
      fail(`${asset.id}: SVG must be local, script-free vector content`);
    if (statSync(resolveLocal(asset.source)).size > budgets.maxSvgBytes)
      fail(`${asset.id}: SVG exceeds maxSvgBytes`);
  }
  if (asset.type !== 'generated-vector')
    payload += gzipSync(readFileSync(resolveLocal(asset.source))).length;
}
for (const id of requiredIds) if (!seen.has(id)) fail(`missing required asset id: ${id}`);
if (payload > budgets.initialGzipBytes)
  fail(`runtime gzip payload ${payload} exceeds ${budgets.initialGzipBytes}`);
if (errors.length) {
  console.error(`Asset validation failed (${errors.length}):\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log(
  `Asset validation passed: ${seen.size} required IDs; runtime asset gzip payload ${payload}/${budgets.initialGzipBytes} bytes; generated-vector sources excluded from payload.`
);
