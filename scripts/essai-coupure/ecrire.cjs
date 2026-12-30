/**
 * Écrivain : des gestes à la suite, sans fin. Un geste que l'application a confirmé est noté dans un journal hors du disque coupé ; le
 * programme est ensuite figé n'importe où. Chaque texte porte un numéro qui ne fait que monter.
 */
const { createHash, randomBytes } = require('node:crypto');
const { appendFileSync, existsSync, rmSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { PASSWORD, openApp, workspaceOf } = require('./commun.cjs');

const [bundle, root, journal, round, sources] = process.argv.slice(2);
const confirmed = (o) => appendFileSync(journal, `${JSON.stringify(o)}\n`);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

(async () => {
  const app = openApp(bundle, root);
  const directory = workspaceOf(root);
  if (existsSync(path.join(directory, 'workspace.sqlite'))) await app.call('workspace.open', { directory, password: PASSWORD, rememberOnStation: true });
  else {
    await app.call('workspace.create', { directory, name: 'Essai', password: PASSWORD, rememberOnStation: true });
    await app.call('projects.create', { name: 'Projet', code: 'PRJ', methodKey: 'builtin.simple' });
  }
  const project = (await app.call('projects.list', {}))[0].id;
  const items = (await app.call('items.list', { projectId: project })).filter((i) => i.typeKey === 'action');
  const pieces = [];
  let n = Number(round) * 1_000_000;
  let draft;
  confirmed({ geste: 'ouvert' });
  const file = (size) => {
    const source = path.join(sources, `f${n}.txt`);
    const content = randomBytes(size).toString('hex');
    writeFileSync(source, content);
    return { source, sha256: createHash('sha256').update(content).digest('hex') };
  };
  const gestures = [
    async () => {
      const i = await app.call('items.create', { projectId: project, typeKey: 'action', title: `Tâche ${n}` });
      items.push(i);
      confirmed({ geste: 'tâche', id: i.id, n });
    },
    async () => {
      const k = Math.floor(Math.random() * items.length);
      items[k] = await app.call('items.update', { id: items[k].id, rev: items[k].rev, title: `Tâche ${n}` });
      confirmed({ geste: 'tâche', id: items[k].id, n });
    },
    async () => {
      const { source, sha256 } = file([200, 40_000, 1_500_000][n % 3]);
      const { files } = await app.call('cardfile.add', { itemId: pick(items).id, sourcePath: source });
      pieces.push(files.find((f) => f.fileName === path.basename(source)).id);
      confirmed({ geste: 'pièce', sha256 });
      rmSync(source);
    },
    // D-1031 : la pièce retirée est dans la corbeille, jamais nulle part.
    async () => {
      if (pieces.length === 0) return;
      const [id] = pieces.splice(Math.floor(Math.random() * pieces.length), 1);
      await app.call('cardfile.remove', { id });
      confirmed({ geste: 'pièce retirée', id });
    },
    async () => {
      const { source, sha256 } = file(20_000);
      const d = await app.call('documents.importFile', { projectId: project, typeKey: 'document', title: `Document ${n}`, sourcePath: source });
      confirmed({ geste: 'document', id: d.item.id, sha256 });
      rmSync(source);
    },
    // D-1030 : le commentaire en cours, gardé pendant la frappe.
    async () => {
      const subject = draft?.subject ?? pick(items).id;
      const kept = await app.call('ui.keepDraft', { ...(draft ? { id: draft.id } : {}), kind: 'comment', subjectId: subject, baseVersion: 0, content: JSON.stringify({ text: `Commentaire ${n}` }), open: true });
      draft = { id: kept.id, subject };
      confirmed({ geste: 'commentaire', id: kept.id, n });
    },
  ];
  for (;;) {
    n += 1;
    await (items.length < 3 ? gestures[0] : pick(gestures))();
  }
})().catch((e) => {
  confirmed({ geste: 'ERREUR', message: String(e?.stack ?? e) });
  process.exit(2);
});
