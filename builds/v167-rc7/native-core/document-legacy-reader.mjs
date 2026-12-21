// Gate B: read an already-hydrated legacy note. This module has no storage access.
import {decodeVersions} from '../versions.js';

export const LEGACY_PROJECTION_SCHEMA = 'notee-legacy-projection-v1';
const knownDelta = 'notee-delta-v1';
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function readLegacyDocument(source) {
 if (!record(source) || typeof source.id !== 'string' || !source.id ||
     !Array.isArray(source.boards) || !Array.isArray(source.versions)) {
  throw new TypeError('Expected a hydrated NOTEE legacy note');
 }
 if (Object.hasOwn(source, 'historyEncoding') && source.historyEncoding !== knownDelta) {
  throw new Error('Unsupported legacy history encoding');
 }
 // Embedded snapshots and deltas both yield copies. Consumer edits cannot mutate the source.
 const document = decodeVersions(structuredClone(source));
 return {schema:LEGACY_PROJECTION_SCHEMA, document};
}
