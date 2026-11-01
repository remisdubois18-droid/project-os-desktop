/**
 * F3 étape 6 — aides communes des essais de mise à jour : Paul donne, Marie reprend, modifie beaucoup de choses et rend.
 * Aucune variable d'environnement, horloges injectées par poste.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { collectProject } from '../../src/backend/modules/projectfile/select';
import { call, type RelayKit, type Station } from './f3-montage';
import { resignHeader } from './f1a-montage';

export const pathIn = (kit: RelayKit, r: { fileName: string }): string => join(kit.reserved, r.fileName);
export const sql = <T = any>(s: Station, q: string, ...a: unknown[]): T[] => s.app.requireSession().db.all<T>(q, ...a);
export const inspectAt = (path: string, s: Station): Promise<any> => call(s.app, 'projectfile.inspect', { filePath: path });

export async function takeAt(path: string, s: Station, motive?: string): Promise<any> {
  const insp = await inspectAt(path, s);
  return call(s.app, 'projectfile.take', { filePath: path, expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer?.relayId ?? null, motiveRequired: insp.relay.motiveRequired, signerFingerprint: insp.signature.fingerprint }, ...(motive === undefined ? {} : { motive }) });
}

/** Lignes collectées d'un poste, par table, sans la colonne `event_seq` (numéro local d'historique). */
export function projected(s: Station, projectId: string): Record<string, string[]> {
  const c = collectProject(s.app.requireSession().db, s.app.modules, projectId);
  return Object.fromEntries(
    c.tables.map((t) => {
      const drop = t.columns.indexOf('event_seq');
      return [t.name, t.rows.map((r) => JSON.stringify(drop < 0 ? r : r.filter((_, i) => i !== drop))).sort()];
    }),
  );
}
export const without = (o: Record<string, string[]>, k: string): Record<string, string[]> => Object.fromEntries(Object.entries(o).filter(([n]) => n !== k));

/** Les postes à la même date (aucun décalage d'horloge). */
export function setDay(kit: RelayKit, day: string): void {
  for (const s of [kit.paul, kit.marie, kit.lea]) s?.clock.set(`${day}T10:00:00.000Z`);
}

/** Paul donne à Marie ; Marie reprend, modifie beaucoup de choses, ajoute un document et une pièce, puis rend. */
export async function marieWorks(kit: RelayKit): Promise<{ gift: { fileName: string }; back: { fileName: string } }> {
  const g = await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
  setDay(kit, '2026-11-02');
  await takeAt(pathIn(kit, g), kit.marie);
  const m = kit.marie;
  const s = kit.seed;
  for (const id of [s.items.a1, s.items.a2, s.items.withFile]) {
    const cur = await call(m.app, 'items.get', { id });
    await call(m.app, 'items.update', { id, rev: cur.rev, title: `${cur.title} (Marie)` });
  }
  await call(m.app, 'items.create', { projectId: s.projectId, typeKey: 'decision', title: 'Décision de Marie' });
  await call(m.app, 'comment.add', { itemId: s.items.a2, text: 'Commentaire de Marie' });
  await call(m.app, 'label.create', { projectId: s.projectId, name: 'Nouvelle étiquette', color: 'bleu' });
  await call(m.app, 'links.delete', { id: s.ids.link });
  const attached = sql(m, 'SELECT item_id, label_id FROM label_assignments')[0];
  await call(m.app, 'label.detach', { itemId: attached.item_id, labelId: attached.label_id });
  await call(m.app, 'checklist.remove', { id: sql(m, 'SELECT id FROM checklist_items')[0].id });
  writeFileSync(join(kit.env.root, 'sources', 'marie.txt'), 'document de Marie\n');
  await call(m.app, 'documents.importFile', { projectId: s.projectId, typeKey: 'document', sourcePath: join(kit.env.root, 'sources', 'marie.txt'), title: 'Document de Marie' });
  writeFileSync(join(kit.env.root, 'sources', 'carte.txt'), 'pièce de Marie\n');
  await call(m.app, 'cardfile.add', { itemId: s.items.a1, sourcePath: join(kit.env.root, 'sources', 'carte.txt') });
  setDay(kit, '2026-11-04');
  const back = await call(m.app, 'projectfile.handBack', { projectId: s.projectId, plain: true });
  return { gift: g, back };
}

let forged = 0;
/** Copie forgée d'un fichier du dossier réservé : longueur et code de contrôle recalculés (le fichier passe l'intégrité). */
export function forgedCopy(kit: RelayKit, path: string, mutate: (body: any, header: any) => void, recount = true): string {
  const bytes = readFileSync(path);
  const eol = bytes.indexOf(10);
  const header = JSON.parse(bytes.subarray(0, eol).toString('utf8'));
  const body = JSON.parse(bytes.subarray(eol + 1).toString('utf8'));
  mutate(body, header);
  if (recount) {
    header.counts = Object.fromEntries(body.tables.map((t: any) => [t.name, t.rows.length]));
    const events = body.tables.find((t: any) => t.name === 'events');
    const last = events?.rows[events.rows.length - 1];
    header.history = { events: events?.rows.length ?? 0, head: last ? { eventId: last[events.columns.indexOf('id')], at: last[events.columns.indexOf('at')] } : null };
    body.meta = { project: header.project, migrations: header.schema.migrations, history: header.history, counts: header.counts };
    if (header.relay && typeof header.relay === 'object' && last) header.relay.headEventId = last[events.columns.indexOf('id')];
  }
  const text = Buffer.from(JSON.stringify(body), 'utf8');
  
  header.body = { bytes: text.length, sha256: createHash('sha256').update(text).digest('hex') };
  // Le fichier forgé est resigné par le poste de Marie (qui a rendu le projet) : Paul la reconnaît, la signature est donc juste.
  const signed = resignHeader(header, kit.marie.secrets);
  const out = join(kit.reserved, `20261104-forge-${++forged}-aaaaaaaa-retour-${String(forged).padStart(8, '0')}.posprojet`);
  writeFileSync(out, Buffer.concat([Buffer.from(JSON.stringify(signed), 'utf8'), Buffer.from('\n'), text]));
  return out;
}
export const tableOf = (body: any, name: string): { columns: string[]; rows: any[][] } => body.tables.find((t: any) => t.name === name);
