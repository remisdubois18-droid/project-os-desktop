/** Après la coupure : l'Espace de travail s'ouvre, sa base et son Journal sont sains, et tout geste confirmé est là. Sort en 1 sinon. */
const { readFileSync, rmSync } = require('node:fs');
const path = require('node:path');
const { PASSWORD, openApp, workspaceOf } = require('./commun.cjs');

const [bundle, root, journal] = process.argv.slice(2);
const numberIn = (text) => Number(/(\d+)\D*$/.exec(text ?? '')?.[1] ?? -1);

(async () => {
  const app = openApp(bundle, root);
  const directory = workspaceOf(root);
  const open = () => app.call('workspace.open', { directory, password: PASSWORD, rememberOnStation: true });
  // La marque « ouvert » du programme coupé : la personne la reprend depuis l'accueil.
  await open().catch((e) => {
    if (e.code !== 'WORKSPACE_LOCKED') throw e;
    rmSync(path.join(directory, '.project-os.lock'), { recursive: true });
    return open();
  });
  const db = app.requireSession().db;
  const wrong = [];
  const base = db.all('PRAGMA integrity_check')[0].integrity_check;
  if (base !== 'ok') wrong.push(`base : ${base}`);
  if (db.all('PRAGMA foreign_key_check').length > 0) wrong.push('base : lien cassé');

  const tasks = new Map();
  const drafts = new Map();
  const files = [];
  const documents = [];
  const removed = [];
  for (const line of readFileSync(journal, 'utf8').trim().split('\n')) {
    const g = JSON.parse(line);
    if (g.geste === 'tâche') tasks.set(g.id, g.n);
    if (g.geste === 'commentaire') drafts.set(g.id, g.n);
    if (g.geste === 'pièce') files.push(g.sha256);
    if (g.geste === 'ouvert') removed.length = 0;
    if (g.geste === 'pièce retirée') removed.push(g.id);
    if (g.geste === 'document') documents.push(g);
    if (g.geste === 'ERREUR') wrong.push(g.message);
  }
  // Un geste écrit, mais coupé avant d'être confirmé, peut avoir laissé un numéro plus grand.
  for (const [id, n] of tasks) if (numberIn(db.get('SELECT title FROM items WHERE id = ?', id)?.title) < n) wrong.push(`tâche ${n} perdue`);
  for (const [id, n] of drafts) {
    const kept = await app.call('ui.readDraft', { id }).catch(() => null);
    if (numberIn(kept?.content) < n) wrong.push(`commentaire en cours ${n} perdu`);
  }
  // Chaque pièce ajoutée est sur sa carte ou dans la corbeille ; remise, son contenu est relu avec les autres.
  const project = (await app.call('projects.list', {}))[0].id;
  const trashed = (await app.call('trash.list', { projectId: project })).filter((e) => e.kind === 'file');
  // Restaurées aux tours d'avant, les pièces ont changé d'identifiant : le journal ne porte que sur ce tour.
  for (const id of removed) if (db.get('SELECT 1 AS x FROM card_files WHERE id = ?', id) || !trashed.some((t) => t.id === id)) wrong.push(`retrait de la pièce ${id.slice(0, 8)} perdu`);
  for (const { id } of trashed) await app.call('trash.restore', { kind: 'file', id });
  for (const sha256 of files) if (!db.get('SELECT 1 AS x FROM card_files WHERE sha256 = ?', sha256)) wrong.push(`pièce ${sha256.slice(0, 8)} perdue`);
  for (const d of documents) if (!db.get('SELECT 1 AS x FROM document_versions WHERE document_id = ? AND sha256 = ?', d.id, d.sha256)) wrong.push(`document ${d.sha256.slice(0, 8)} perdu`);
  await app.call('backup.verifyFiles');
  for (const f of await app.call('backup.filesToCheck')) wrong.push(`contenu ${f.problem} : ${f.title}`);
  const log = await app.call('backup.auditIntegrity');
  if (log.ok === false) wrong.push('Journal : contrôle refusé');

  console.log(`${wrong.length === 0 ? 'bon' : 'MAUVAIS'} : ${tasks.size} tâches, ${files.length} pièces dont ${trashed.length} revenues de la corbeille, ${documents.length} documents, ${drafts.size} commentaires en cours`);
  for (const w of wrong.slice(0, 10)) console.log(`   ${w}`);
  process.exit(wrong.length === 0 ? 0 : 1);
})().catch((e) => {
  console.log(`MAUVAIS : ${e?.message ?? e}`);
  process.exit(1);
});
