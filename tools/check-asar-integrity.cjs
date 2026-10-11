// Lecture seule : vérifie la présence/absence du bloc `integrity` (asarIntegrity)
// dans l'en-tête JSON d'un app.asar (constat SEC-H-1, CH-91).
const fs = require('node:fs');
const path = process.argv[2];
if (!path) {
  console.error('usage: node check-asar-integrity.cjs <app.asar>');
  process.exit(2);
}
const fd = fs.openSync(path, 'r');
const head = Buffer.alloc(16);
fs.readSync(fd, head, 0, 16, 0);
// Format pickle : u32 (=4), u32 taille bloc en-tête, u32 taille chaîne JSON, u32 ?, puis JSON.
const jsonSize = head.readUInt32LE(12);
const jbuf = Buffer.alloc(16 + jsonSize + 8);
fs.readSync(fd, jbuf, 0, jbuf.length, 0);
fs.closeSync(fd);
const json = jbuf.slice(16, 16 + jsonSize).toString('utf8');
let parsed;
try {
  parsed = JSON.parse(json);
} catch (e) {
  console.error('en-tête asar illisible:', e.message);
  process.exit(1);
}
let entries = 0;
let withIntegrity = 0;
let sample = null;
const walk = (files) => {
  for (const [name, f] of Object.entries(files)) {
    if (f.files) {
      walk(f.files);
      continue;
    }
    entries += 1;
    if (f.integrity !== undefined) {
      withIntegrity += 1;
      if (sample === null) sample = name;
    }
  }
};
walk(parsed.files ?? {});
console.log(JSON.stringify({ file: path, entries, withIntegrity, sample, hasElectronAsarIntegrity: Object.keys(parsed).includes('electronAsarIntegrity') || json.includes('electronAsarIntegrity') }, null, 2));
