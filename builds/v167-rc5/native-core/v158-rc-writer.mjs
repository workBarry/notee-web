
import {prepareBackupImport} from '../v158-format/backup.js';
import {encodeLegacyVersions} from '../versions.js';
const markSafe=m=>m&&m.shape!=='svg-path'&&!m.animation&&!m.penDynamics&&
 (m.kind!=='group'||m.members.every(markSafe));
const boardsSafe=boards=>boards.every(b=>!b.page&&b.marks.every(markSafe));
export function verifyV158(note){
 if(note._gateSync||!boardsSafe(note.boards)||!note.versions.every(v=>boardsSafe(v.boards))||
  !(note.versionDrafts??[]).every(v=>boardsSafe(v.boards)))
  throw Error('Not compatible with the v158 rollback profile');
 prepareBackupImport(JSON.stringify({format:'notee-v1',notes:[note]}),()=>note.id);
}
export function encodeV158(note){verifyV158(note);return encodeLegacyVersions(note)}
