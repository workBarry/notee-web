
import {prepareBackupImport} from '../v158-format/backup.js';
import {encodeLegacyVersions,encodeVersions} from '../versions.js';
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

// Preserve the legacy rollback profile when possible without rejecting newer editable formats.
export function encodeCompatibleNote(note){
 try{verifyV158(note)}catch{return encodeVersions(note)}
 return encodeLegacyVersions(note);
}
