/**
 * F2 étape 3 — parcours par l'API chez le second poste : Paul dépose, Marie (autre application, autre profil, autre nom, **même
 * Dossier des documents**) liste, inspecte, applique. Comparaison complète des deux projets, refus d'un projet déjà présent, fichier
 * déposé avant une différence de version, chemin forgé. Postes simulés : deux applications d'un même processus.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { collectProject } from '../../src/backend/modules/projectfile/select';
import { PROJECT_FILES_DIR } from '../../src/core/contracts/project-file';
import { signerOf, forge, forgeText, splitFile } from './f1a-montage';
import { call, depositKit, spaceFingerprint, type DepositKit } from './f2-montage';

let kit: DepositKit;
let deposited: any;
let path: string;

const tablesOf = (x: BackendApp, id: string) =>
  Object.fromEntries(
    collectProject(x.requireSession().db, x.modules, id).tables.map((t) => {
      const drop = t.name === 'project_migrations' ? [t.columns.indexOf('event_seq')] : [];
      return [t.name, { columns: t.columns, rows: t.rows.map((r) => r.filter((_, i) => !drop.includes(i))) }];
    }),
  );
const eventsOf = (x: BackendApp, id: string, withoutReceptionBy?: string) => {
  const t = collectProject(x.requireSession().db, x.modules, id).tables.find((y) => y.name === 'events')!;
  const kind = t.columns.indexOf('entity_kind');
  const actor = t.columns.indexOf('actor_id');
  return t.rows.filter((r) => !(withoutReceptionBy !== undefined && r[kind] === 'project_file' && r[actor] === withoutReceptionBy));
};

beforeAll(async () => {
  kit = await depositKit();
  deposited = await kit.deposit();
  path = join(kit.reserved, deposited.fileName);
}, 180_000);
afterAll(() => kit?.env.cleanup());

describe('F2 — Paul dépose, Marie lit le dossier partagé', () => {
  it('Marie liste : une entrée « ok », de Paul, pas encore ici ; l’aperçu retrouve le document dans le dossier partagé et dit où sont les pièces', async () => {
    const list = await call(kit.marie.app, 'projectfile.list', {});
    expect(list.folder).toMatchObject({ state: 'ready', path: kit.reserved });
    expect(list.entries).toHaveLength(1);
    expect(list.entries[0]).toMatchObject({ fileName: deposited.fileName, status: 'ok', compat: 'same', alreadyHere: false });
    expect(list.entries[0].summary).toMatchObject({ name: 'Déménagement', createdBy: { name: 'Paul' }, bodySha256: deposited.bodySha256 });
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: list.entries[0].path });
    expect(insp).toMatchObject({ relation: 'absent', canApply: true, project: { name: 'Déménagement' }, documentsFolderSet: true });
    expect(insp.method.name).toBe('Méthode simple — déménagement (essai)');
    expect(insp.authors.map((a: any) => a.name)).toEqual(['Paul']);
    const byTable = (t: string) => insp.files.filter((f: any) => f.table === t).map((f: any) => f.state);
    expect(byTable('document_versions')).toEqual(['found', 'found']); // rangés dans le dossier partagé : Marie les retrouve
    expect(byTable('card_files')).toEqual(['missing']); // la pièce de la carte est restée dans l'espace de Paul
    expect(insp.bodySha256).toBe(deposited.bodySha256);
  });

  it('Marie applique : projet identique à celui de Paul ; l’événement de dépôt n’a pas voyagé ; elle le voit « déjà ici »', async () => {
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: path });
    const applied = await call(kit.marie.app, 'projectfile.apply', { filePath: path, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect(applied.projectId).toBe(kit.seed.projectId);
    const a = tablesOf(kit.paul.app, kit.seed.projectId);
    const b = tablesOf(kit.marie.app, kit.seed.projectId);
    expect(Object.keys(b).sort()).toEqual(Object.keys(a).sort());
    for (const name of Object.keys(a)) if (name !== 'events') expect(b[name]!.rows, name).toEqual(a[name]!.rows);
    expect(eventsOf(kit.marie.app, kit.seed.projectId, kit.marie.app.profile().id)).toEqual(eventsOf(kit.paul.app, kit.seed.projectId));
    // La trace du dépôt est propre au poste de Paul : elle n'est pas dans le projet de Marie.
    const marieEvents = await call(kit.marie.app, 'history.list', { projectId: kit.seed.projectId, limit: 1000 });
    expect(marieEvents.filter((e: any) => e.entityKind === 'project_file_out')).toEqual([]);
    expect(marieEvents.some((e: any) => e.actorName === 'Paul')).toBe(true);
    expect((await call(kit.marie.app, 'projectfile.list', {})).entries[0]).toMatchObject({ alreadyHere: true, status: 'ok' });
  });

  it('Marie applique de nouveau : refusé « déjà présent », relation rendue, rien d’écrit', async () => {
    const before = spaceFingerprint(kit.marie.app.requireSession().db);
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: path });
    expect(insp.canApply).toBe(false);
    expect(insp.relation).toBe('local-newer'); // la copie de Marie porte en plus la trace de réception
    expect(insp.blockers.map((b: any) => b.reason)).toContain('already_present');
    await expect(call(kit.marie.app, 'projectfile.apply', { filePath: path, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } })).rejects.toMatchObject({ code: 'CONFLICT', details: { reason: 'already_present' } });
    expect(spaceFingerprint(kit.marie.app.requireSession().db)).toBe(before);
  });
});

describe('F2 — fichier déposé avant une différence de version', () => {
  const planted = (name: string, change: (migrations: string[]) => string[]): string => {
    const bytes = forge(readFileSync(path), (_body, header) => {
      header.schema.migrations = change(header.schema.migrations);
    });
    const p = join(kit.reserved, name);
    writeFileSync(p, bytes);
    return p;
  };

  it('migration réelle de D3 : un fichier d’avant `boards.0003_board_done` est « ici plus récent », un fichier d’après est « plus récent »', async () => {
    const migrations = splitFile(readFileSync(path)).header.schema.migrations as string[];
    expect(migrations).toContain('boards.0003_board_done'); // D3 est dans la base de cette tranche
    const before = planted('avant-d3.posprojet', (m) => m.filter((id) => id !== 'boards.0003_board_done'));
    const after = planted('apres.posprojet', (m) => [...m, 'boards.0099_une_migration_a_venir']);
    const space = spaceFingerprint(kit.marie.app.requireSession().db);
    const tree = readdirSync(kit.reserved).sort();
    const list = await call(kit.marie.app, 'projectfile.list', {});
    expect(list.entries.find((e: any) => e.fileName === 'avant-d3.posprojet')).toMatchObject({ status: 'ok', compat: 'here-newer' });
    expect(list.entries.find((e: any) => e.fileName === 'apres.posprojet')).toMatchObject({ status: 'ok', compat: 'file-newer' });
    for (const [p, side] of [[before, 'here-newer'], [after, 'file-newer']] as const) {
      const e = await call(kit.marie.app, 'projectfile.inspect', { filePath: p }).then(() => null, (x) => x);
      expect(e?.details).toMatchObject({ reason: 'schema_differs', side });
      const a = await call(kit.marie.app, 'projectfile.apply', { filePath: p, expected: { bodySha256: splitFile(readFileSync(p)).header.body.sha256, signerFingerprint: await signerOf(kit.marie.app, p) } }).then(() => null, (x) => x);
      expect(a?.details).toMatchObject({ reason: 'schema_differs', side });
    }
    expect(spaceFingerprint(kit.marie.app.requireSession().db)).toBe(space);
    expect(readdirSync(kit.reserved).sort()).toEqual(tree);
  });
});

describe('F2 — chemin forgé : jugé comme n’importe quel fichier par les règles de F1A', () => {
  it('un fichier hors du dossier réservé n’a aucun traitement de faveur : inspecté, jugé, jamais déplacé ni supprimé', async () => {
    const elsewhere = join(kit.env.root, 'ailleurs');
    mkdirSync(elsewhere, { recursive: true });
    const copy = join(elsewhere, 'copie.posprojet');
    copyFileSync(path, copy);
    const before = readFileSync(copy);
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: copy });
    expect(insp.project.name).toBe('Déménagement');
    expect(readFileSync(copy).equals(before)).toBe(true);
    expect(existsSync(copy)).toBe(true);
    // Un fichier trafiqué au même endroit reste refusé par les contrôles ordinaires.
    const forged = join(elsewhere, 'faux.posprojet');
    writeFileSync(forged, forgeText(before, (text) => text.replace('{"meta"', '{"__proto__":{"x":1},"meta"')));
    const e = await call(kit.marie.app, 'projectfile.inspect', { filePath: forged }).then(() => null, (x) => x);
    expect(e).not.toBeNull();
    expect(readdirSync(join(kit.shared)).includes(PROJECT_FILES_DIR)).toBe(true);
  });
});
