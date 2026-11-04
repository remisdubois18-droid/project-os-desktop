import { readFileSync } from 'node:fs';
import { parseRegistry, checkRegistry } from '/home/user/project-os-desktop/scripts/controle/overlaps-lib.mjs';
const text = readFileSync('/home/user/project-os-desktop/docs/chantiers/controle/REGISTRE_RESPONSABILITES.md', 'utf8');
const reg = parseRegistry(text);
const fns = reg.functions || reg.rows || [];
console.log(Object.keys(reg));
const pick = (id) => (reg.functions||[]).find((r) => r.id === id);
for (const id of ['UC13.brouillon-conflit','UC13.boutons-droits','UC42.replication-packs']) { const r = pick(id); console.log(id, r ? JSON.stringify({owners:r.owners,state:r.state}) : 'absent'); }
const ch = reg.chantiers; console.log('STU', JSON.stringify((ch.get?ch.get('STU'):ch.find(c=>c.id==='STU'))?.state), 'DOC-3', JSON.stringify((ch.get?ch.get('DOC-3'):ch.find(c=>c.id==='DOC-3'))?.state));
// Simulation : STU clos
const reg2 = parseRegistry(text.replace(/(\| STU \| Studio et méthodes complètes \(session\) \|[^|]*\|[^|]*\|) actif \|/, '$1 clos |'));
const out = checkRegistry(reg2, {}, []);
console.log(out.filter(f => f.code === 'RESPONSABLE_CLOS').map(f => f.message).join('\n'));
