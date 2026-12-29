/** Agenda entrant via l’API réelle, fichiers fictifs et SQLite ; aucun parseur/convertisseur simulé. */
import { chmodSync, closeSync, existsSync, fstatSync, openSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { ModuleContext } from '../../src/backend/modules/types';
import type { ConnectorAnalysis, IncomingCalendarConfig, SyncChoices } from '../../src/core/contracts/api/connectors';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { testEnv, type TestEnv } from '../helpers/backend';

const FIXTURE = readFileSync(join(import.meta.dirname, '../fixtures/connectors/agenda-entrant.ics'), 'utf8');
const CONFIG: IncomingCalendarConfig = { direction: 'incoming', typeKey: 'action', fields: [
  { target: 'title', column: 'Titre' }, { target: 'field:debut', column: 'Début' }, { target: 'field:description', column: 'Description' },
] };
let env: TestEnv, app: BackendApp, ctx: ModuleContext, projectId: string, file: string, ws: string;
const contexts = new Map<string, ModuleContext>();
beforeEach(async () => {
  env = testEnv(); contexts.clear();
  app = env.makeApp({ modules: BACKEND_MODULES.map((m) => m.createHandlers ? { ...m, createHandlers: (ctx) => {
    contexts.set(m.id, ctx); return m.createHandlers!(ctx);
  } } : m) });
  ws = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: ws, name: 'Agenda fictif' });
  ctx = contexts.get('connectors')!;
  projectId = (await app.call('projects.create', { name: 'Réception agenda', methodKey: 'builtin.simple' })).id;
  file = join(env.root, 'agenda.ics'); writeFileSync(file, FIXTURE);
});
afterEach(() => { if (existsSync(file)) chmodSync(file, 0o600); env.cleanup(); });
/** Contenu et date du fichier, lus sur le même fichier ouvert. */
const fileState = () => { const fd = openSync(file, 'r'); try { return { mtime: fstatSync(fd).mtimeMs, bytes: readFileSync(fd) }; } finally { closeSync(fd); } };
const connect = (calendar = CONFIG) => app.call('connectors.create', { projectId, kind: 'calendar', label: 'Agenda entrant', filePath: file, calendar });
const analyse = (id: string, choices?: SyncChoices) => app.call('connectors.analyse', { id, ...(choices ? { choices } : {}) });
const apply = (id: string, a: ConnectorAnalysis, choices?: SyncChoices, confirmDecisionsTaken?: boolean) => app.call('connectors.apply', {
  id, fingerprint: a.fingerprint, ...(choices ? { choices } : {}), ...(confirmDecisionsTaken ? { confirmDecisionsTaken } : {}),
});
const items = () => app.call('items.list', { projectId, includeDeleted: true });
const event = (uid = 'x@example.invalid', extra = '', title = 'Événement fictif') => [
  'BEGIN:VEVENT', `UID:${uid}`, `SUMMARY:${title}`, 'DTSTART;VALUE=DATE:20261020', extra, 'END:VEVENT',
].filter(Boolean).join('\r\n');
const calendar = (...events: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events, 'END:VCALENDAR'].join('\r\n');

describe('agenda ICS entrant local, manuel', () => {
  it('inspection sans écriture ; import structuré, source en lecture seule, idempotence et persistance (formats:ics:import)', async () => {
    chmodSync(file, 0o444);
    const before = fileState();
    const inspected = await app.call('connectors.inspect', { projectId, typeKey: 'action', sourceKind: 'calendar', filePath: file });
    expect(inspected).toMatchObject({ problems: [], file: { format: 'ics', dataRows: 2, headers: expect.arrayContaining(['UID', 'Fuseau', 'Heure']) }, suggestion: { idColumn: 'UID' } });
    expect(await items()).toEqual([]);
    const c = await connect();
    expect(c).toMatchObject({ typeKey: 'action', typeLabel: 'Action', calendar: CONFIG });
    const a = await analyse(c.id);
    expect(a).toMatchObject({ problems: [], counts: { toProject: 2, toFile: 0, errors: 0 }, file: { format: 'ics' } });
    expect(await items()).toEqual([]);
    const sync = await apply(c.id, a);
    expect(sync).toMatchObject({ outcome: 'applied', previousCopy: null, fileBefore: a.file.sha256, fileAfter: a.file.sha256, counts: { toProject: 2, toFile: 0 } });
    expect((await items()).map((i) => ({ title: i.title, debut: i.fields.debut, description: i.fields.description, origin: i.origin.kind }))).toEqual(expect.arrayContaining([
      { title: 'Atelier fictif', debut: '2026-10-20', description: 'Préparer le témoin, sans donnée réelle.', origin: 'connector' },
      { title: 'Contrôle fictif', debut: '2026-10-21', description: 'Vérifier les résultats.', origin: 'connector' },
    ]));
    expect((await items())[0]!.origin).toMatchObject({ connectionId: c.id, syncId: sync.id });
    expect((await analyse(c.id))).toMatchObject({ nothingToDo: true, counts: { toProject: 0, toFile: 0, unchanged: 2 } });
    expect(existsSync(join(ws, 'files', 'connectors', c.id))).toBe(false);
    expect(fileState()).toEqual(before);
    app.dispose(); app = env.makeApp(); await app.call('workspace.open', { directory: ws });
    expect(await analyse(c.id)).toMatchObject({ nothingToDo: true, counts: { toProject: 0, toFile: 0, unchanged: 2 } });
    expect((await app.call('connectors.get', { id: c.id })).linked).toBe(2);
    expect((await app.call('connectors.getSync', { id: sync.id })).rows).toHaveLength(2);
  });

  it('même UID mis à jour ; casse exacte, titre identique et objet manuel ne rapprochent jamais des identités', async () => {
    writeFileSync(file, calendar(event('a@example.invalid'), event('A@example.invalid')));
    const manual = await app.call('items.create', { projectId, typeKey: 'action', title: 'Événement fictif' });
    const c = await connect(); await apply(c.id, await analyse(c.id));
    expect(await items()).toHaveLength(3);
    const linked = ctx.requireSession().db.all<{ entry_key: string; item_id: string }>('SELECT entry_key, item_id FROM connector_links WHERE connection_id = ?', c.id);
    expect(linked.map((l) => l.entry_key).sort()).toEqual(['A@example.invalid', 'a@example.invalid']);
    writeFileSync(file, calendar(event('a@example.invalid', '', 'Modifié'), event('A@example.invalid')));
    const a = await analyse(c.id); expect(a.counts).toMatchObject({ toProject: 1, toFile: 0 }); await apply(c.id, a);
    expect(await app.call('items.get', { id: linked.find((l) => l.entry_key === 'a@example.invalid')!.item_id })).toMatchObject({ title: 'Modifié', rev: 2 });
    expect(await app.call('items.get', { id: manual.id })).toMatchObject({ title: manual.title, rev: manual.rev });
    expect(await items()).toHaveLength(3);
    expect((await analyse(c.id)).nothingToDo).toBe(true);
  });

  it('date civile, heure, fuseau et fin exclusive restent des valeurs séparées ; blancs explicites sans défaut caché', async () => {
    const c = await connect({ ...CONFIG, fields: [
      { target: 'title', column: 'Titre' }, { target: 'field:debut', column: 'Début' },
      { target: 'field:description', column: 'Heure' }, { target: 'field:responsable', column: 'Fuseau' },
      { target: 'field:echeance', column: 'Fin exclusive (journée entière)' }, { target: 'field:priorite', column: 'Catégories' },
    ] });
    await apply(c.id, await analyse(c.id));
    const all = await items();
    expect(all.find((i) => i.title === 'Atelier fictif')!.fields).toMatchObject({ debut: '2026-10-20', description: '00:30', responsable: 'Europe/Paris' });
    expect(all.find((i) => i.title === 'Contrôle fictif')!.fields).toMatchObject({ debut: '2026-10-21', echeance: '2026-10-22' });
    expect(all.every((i) => i.fields.priorite === undefined)).toBe(true);
    expect((await analyse(c.id)).nothingToDo).toBe(true);
  });

  it('secondes et fin horodatée conservées dans les objets ; colonnes historiques stables et second passage sans changement', async () => {
    const definition = structuredClone(simpleMethod);
    definition.key = 'exemple.agenda_secondes'; definition.version = '1.0.0'; definition.name = 'Recette fictive des horaires';
    definition.objectTypes.find((type) => type.key === 'action')!.fields.push(
      { key: 'fin_horodatee', label: 'Date de fin horodatée', type: 'date' },
      { key: 'heure_fin', label: 'Heure de fin', type: 'text' },
      { key: 'fuseau_fin', label: 'Fuseau de fin', type: 'text' },
      { key: 'fin_exclusive', label: 'Fin de journée entière exclusive', type: 'date' },
    );
    await app.call('methods.importDefinition', { definition });
    projectId = (await app.call('projects.create', { name: 'Projet horaires fictif', methodKey: definition.key })).id;
    const content = readFileSync(join(import.meta.dirname, '../fixtures/connectors/agenda-secondes-fin.ics'), 'utf8');
    writeFileSync(file, content);
    const inspection = await app.call('connectors.inspect', { projectId, typeKey: 'action', sourceKind: 'calendar', filePath: file });
    expect(inspection.problems).toEqual([]);
    const headers = inspection.file!.headers;
    expect(headers.slice(0, 9)).toEqual(['UID', 'Titre', 'Description', 'Début', 'Heure', 'Fuseau', 'Fin exclusive (journée entière)', 'État', 'Catégories']);
    expect(headers.slice(9)).toEqual(['Fin (date-heure)', 'Heure de fin', 'Fuseau de fin']);
    const c = await connect({ ...CONFIG, fields: [
      { target: 'title', column: 'Titre' }, { target: 'field:debut', column: 'Début' },
      { target: 'field:description', column: 'Heure' }, { target: 'field:responsable', column: 'Fuseau' },
      { target: 'field:fin_exclusive', column: headers[6]! }, { target: 'field:fin_horodatee', column: headers[9]! },
      { target: 'field:heure_fin', column: headers[10]! }, { target: 'field:fuseau_fin', column: headers[11]! },
    ] });
    const a = await analyse(c.id); expect(a.problems).toEqual([]); expect(a.counts).toMatchObject({ errors: 0, toProject: 2, toFile: 0 });
    await apply(c.id, a);
    const created = await items();
    expect(created.find((i) => i.title === 'Séance fictive avec fuseau')!.fields).toMatchObject({
      debut: '2026-10-20', description: '00:30:25', responsable: 'Europe/Paris',
      fin_horodatee: '2026-10-20', heure_fin: '01:45:40', fuseau_fin: 'Europe/Paris',
    });
    expect(created.find((i) => i.title === 'Séance fictive en UTC')!.fields).toMatchObject({
      debut: '2026-10-20', description: '23:59:59', responsable: 'UTC',
      fin_horodatee: '2026-10-21', heure_fin: '00:12:15', fuseau_fin: 'UTC',
    });
    expect(created.every((i) => i.fields.fin_exclusive === undefined)).toBe(true);
    expect(await analyse(c.id)).toMatchObject({ nothingToDo: true, counts: { toProject: 0, toFile: 0, unchanged: 2 } });
    expect(readFileSync(file, 'utf8')).toBe(content);
  });

  it.each(['DURATION:P1D', 'DU\r\n RATION:PT2H'])('durée non développée %s : diagnostic et refus sans import partiel', async (duration) => {
    const content = calendar(event(undefined, duration)); writeFileSync(file, content);
    const c = await connect(); const a = await analyse(c.id);
    expect(a.problems.join(' ')).toMatch(/durée|DURATION/i);
    await expect(apply(c.id, a)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await items()).toEqual([]); expect(readFileSync(file, 'utf8')).toBe(content);
  });

  it('décision terminée : correspondance de statut et confirmation distincte obligatoires ; transition invalide exposée', async () => {
    writeFileSync(file, calendar(event(undefined, 'STATUS:CONFIRMED\r\nDESCRIPTION:Personne fictive', 'Choix fictif')));
    const c = await connect({ direction: 'incoming', typeKey: 'decision', fields: [
      { target: 'title', column: 'Titre' }, { target: 'state', column: 'État' },
      { target: 'field:decideur', column: 'Description' }, { target: 'field:date_decision', column: 'Début' },
    ] });
    const unknown = await analyse(c.id); expect(unknown.counts.errors).toBe(1);
    const mapped = await app.call('connectors.update', { id: c.id, rev: c.rev, calendar: {
      ...(c.calendar as IncomingCalendarConfig), valueMappings: { state: { CONFIRMED: 'prise' } },
    } });
    const a = await analyse(c.id); expect(a.decisionsTaken).toBe(1);
    await expect(apply(c.id, a)).rejects.toMatchObject({ code: 'VALIDATION' }); expect(await items()).toEqual([]);
    const sync = await apply(c.id, a, undefined, true); expect(sync.decisionConfirmation).toMatchObject({ count: 1, confirmedBy: 'Testeur' });
    expect((await items())[0]!.state).toBe('prise'); expect((await analyse(c.id)).nothingToDo).toBe(true);
    // La configuration conserve les correspondances si le formulaire les omet.
    const { valueMappings: _omit, ...withoutMappings } = mapped.calendar as IncomingCalendarConfig;
    const updated = await app.call('connectors.update', { id: c.id, rev: mapped.rev, calendar: withoutMappings });
    expect((updated.calendar as IncomingCalendarConfig).valueMappings).toEqual({ state: { CONFIRMED: 'prise' } });
    writeFileSync(file, calendar(event('nouveau@example.invalid', 'STATUS:CONFIRMED', 'Sans décideur')));
    const invalid = await analyse(c.id); expect(invalid.rows.find((r) => r.title === 'Sans décideur')!.status).toBe('error');
    expect(invalid.counts.toProject).toBe(0);
  });

  it('statut vide associé : erreur explicite avant création, jamais un état initial déclaré synchronisé à tort', async () => {
    const c = await connect({ ...CONFIG, fields: [...CONFIG.fields, { target: 'state', column: 'État' }] });
    const a = await analyse(c.id); expect(a.counts).toMatchObject({ errors: 2, toProject: 0 });
    expect(a.rows[0]!.errors.join(' ')).toContain('statut ne peut pas être vidé');
    await apply(c.id, a); expect(await items()).toEqual([]);
    const inspection = await app.call('connectors.inspect', { projectId, typeKey: 'action', sourceKind: 'calendar', filePath: file });
    expect(inspection.suggestion.fields.some((f) => f.target === 'state')).toBe(false);
  });

  it('conflit ignoré reste en attente ; fichier choisi réconcilie la base sans réécrire la source', async () => {
    writeFileSync(file, calendar(event())); const c = await connect(); await apply(c.id, await analyse(c.id));
    const i = (await items())[0]!; await app.call('items.update', { id: i.id, rev: i.rev, title: 'Version locale' });
    const content = calendar(event(undefined, '', 'Version agenda')); writeFileSync(file, content);
    const a = await analyse(c.id); expect(a.counts.conflicts).toBe(1);
    const key = a.rows[0]!.changes.find((v) => v.conflictId)!.conflictId!;
    const ignore: SyncChoices = { conflicts: { [key]: 'ignore' } };
    const ignored = await analyse(c.id, ignore); expect(ignored.nothingToDo).toBe(false);
    await apply(c.id, ignored, ignore);
    expect((await app.call('connectors.get', { id: c.id })).pendingConflicts).toBe(1);
    expect((await items())[0]!.title).toBe('Version locale');
    expect((await analyse(c.id)).counts.conflicts).toBe(1);
    const choose: SyncChoices = { conflicts: { [key]: 'file' } };
    await apply(c.id, await analyse(c.id, choose), choose);
    expect((await items())[0]!.title).toBe('Version agenda');
    expect((await analyse(c.id)).nothingToDo).toBe(true); expect(readFileSync(file, 'utf8')).toBe(content);
    const bad: SyncChoices = { conflicts: { [key]: 'project' } };
    const refused = await analyse(c.id, bad); expect(refused.problems.join(' ')).toContain('ignorez');
    await expect(apply(c.id, refused, bad)).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('annulation, disparition et objet supprimé restent visibles sans destruction ni recréation', async () => {
    writeFileSync(file, calendar(event())); const c = await connect(); await apply(c.id, await analyse(c.id));
    const before = await items();
    for (const content of [calendar(event(undefined, 'STATUS:CANCELLED')), calendar()]) {
      writeFileSync(file, content); const a = await analyse(c.id);
      expect(a.counts).toMatchObject({ toProject: 0, toFile: 0, signals: 1 }); expect(a.nothingToDo).toBe(false);
      await apply(c.id, a); expect(await items()).toEqual(before); expect(readFileSync(file, 'utf8')).toBe(content);
    }
    await app.call('items.delete', { id: before[0]!.id, rev: before[0]!.rev });
    writeFileSync(file, calendar(event())); const a = await analyse(c.id);
    expect(a.rows[0]).toMatchObject({ kind: 'deleted_in_project', status: 'signal', allowed: ['keep'] });
    await apply(c.id, a); expect((await items())[0]!.deletedAt).not.toBeNull(); expect(await items()).toHaveLength(1);
    writeFileSync(file, calendar(event('new@example.invalid', 'STATUS:CANCELLED')));
    const cancelled = await analyse(c.id); expect(cancelled.rows.some((r) => r.warnings.join(' ').includes('annulé'))).toBe(true);
    await apply(c.id, cancelled); expect(await items()).toHaveLength(1);
  });

  it.each(['add', 'remove_row', 'restore_row', 'delete_item', 'unlink'] as const)('choix forgé %s refusé côté backend', async (decision) => {
    const c = await connect(); const choices: SyncChoices = { rows: { 'line:2': decision } };
    const a = await analyse(c.id, choices); expect(a.problems).not.toEqual([]);
    await expect(apply(c.id, a, choices)).rejects.toMatchObject({ code: 'VALIDATION' }); expect(await items()).toEqual([]);
  });

  it.each([
    ...(['RRULE:FREQ=DAILY', 'RDATE:20261022', 'EXRULE:FREQ=DAILY', 'EXDATE:20261022', 'RECURRENCE-ID:20261020'] as const).flatMap((property) => [
      [property, calendar(event(undefined, property))],
      [`${property} repli CRLF`, calendar(event(undefined, property.slice(0, 2) + '\r\n ' + property.slice(2)))],
      [`${property} repli LF`, calendar(event(undefined, property.slice(0, 2) + '\n\t' + property.slice(2))).replace(/\r\n/g, '\n')],
    ]),
    ['UID dupliqué', calendar(event(), event())], ['UID absent', calendar(event()).replace('UID:x@example.invalid', '')],
    ['date impossible', calendar(event()).replace('20261020', '20260230')], ['tronqué', calendar(event()).replace('END:VCALENDAR', '')],
  ])('%s : refus de tout le fichier, aucun import partiel', async (_name, content) => {
    writeFileSync(file, content!); const c = await connect(); const a = await analyse(c.id);
    expect(a.problems.length).toBeGreaterThan(0); expect(a.rows).toEqual([]);
    await expect(apply(c.id, a)).rejects.toMatchObject({ code: 'VALIDATION' }); expect(await items()).toEqual([]);
    expect(readFileSync(file, 'utf8')).toBe(content);
  });

  it('un événement illisible n’arrête pas les autres (D-1021) : il est nommé, et le sien n’est pas dit disparu', async () => {
    writeFileSync(file, calendar(event('a@example.invalid', '', 'Premier'), event('b@example.invalid', '', 'Second')));
    const c = await connect(); await apply(c.id, await analyse(c.id));
    const before = await items();
    // « Second » devient une série, que cette lecture ne reprend pas ; « Premier » change de titre ; un troisième n'a pas d'identifiant.
    const nameless = event('c@example.invalid', '', 'Sans identifiant').replace('UID:c@example.invalid\r\n', '');
    writeFileSync(file, calendar(event('a@example.invalid', '', 'Premier, modifié'), event('b@example.invalid', 'RRULE:FREQ=WEEKLY', 'Second'), nameless));
    const a = await analyse(c.id);
    expect(a.problems).toEqual([]);
    for (const said of ['2 événements laissés de côté, les autres sont lus.', '« Second » du 20/10/2026', '« Sans identifiant » du 20/10/2026']) expect(a.warnings.join(' ')).toContain(said);
    expect(a.counts).toMatchObject({ toProject: 1, errors: 0 });
    expect(a.rows.find((r) => r.kind === 'missing_in_file')!.warnings).toEqual([expect.stringContaining('est toujours dans l’agenda, mais il ne se lit pas')]);
    await apply(c.id, a);
    expect((await items()).map((i) => i.title).sort()).toEqual(['Premier, modifié', 'Second']);
    expect(await items()).toHaveLength(before.length);
  });

  it('fichier disparu, non UTF-8, binaire et borne dépassée sont refusés', async () => {
    const c = await connect(); unlinkSync(file);
    let a = await analyse(c.id); expect(a.problems.join(' ')).toContain('introuvable'); await expect(apply(c.id, a)).rejects.toMatchObject({ code: 'VALIDATION' });
    for (const bytes of [Buffer.from([0xff, 0xfe]), Buffer.from('BEGIN:VCALENDAR\0END:VCALENDAR'), Buffer.alloc(11 * 1024 * 1024)]) {
      writeFileSync(file, bytes); a = await analyse(c.id); expect(a.problems.length).toBeGreaterThan(0);
      await expect(apply(c.id, a)).rejects.toMatchObject({ code: 'VALIDATION' });
    }
    expect(await items()).toEqual([]);
  });

  it('aperçu périmé par fichier, objet ou liens : empreinte refusée', async () => {
    const c = await connect(); const a = await analyse(c.id); writeFileSync(file, FIXTURE.replace('Atelier fictif', 'Autre atelier'));
    await expect(apply(c.id, a)).rejects.toMatchObject({ code: 'CONFLICT' }); expect(await items()).toEqual([]);
    await apply(c.id, await analyse(c.id)); const b = await analyse(c.id); const i = (await items())[0]!;
    await app.call('items.update', { id: i.id, rev: i.rev, title: 'Modification locale' });
    await expect(apply(c.id, b)).rejects.toMatchObject({ code: 'CONFLICT' });
    const d = await analyse(c.id); ctx.requireSession().db.run("UPDATE connector_links SET base = '{}' WHERE connection_id = ?", c.id);
    await expect(apply(c.id, d)).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('sens/type persistants ; réseau et politique automatique refusés, projet clôturé bloqué', async () => {
    await expect(app.call('connectors.create', { projectId, kind: 'calendar', label: 'Réseau', remote: { kind: 'webdav', url: 'http://localhost/agenda.ics', auth: 'none' }, calendar: CONFIG })).rejects.toMatchObject({ code: 'VALIDATION' });
    const c = await connect(); await expect(app.call('connectors.setPolicy', { id: c.id, rev: c.rev, policy: { mode: 'policy', toProject: true, toFile: false, createItems: true } })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('connectors.run', { id: c.id })).toMatchObject({ applied: false, reasons: [expect.stringContaining('confirmation manuelle')] });
    expect(await items()).toEqual([]); await apply(c.id, await analyse(c.id));
    await expect(app.call('connectors.update', { id: c.id, rev: c.rev, calendar: { calendarName: 'Sortant', include: { actions: true, milestones: false, meetings: false } } })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('connectors.update', { id: c.id, rev: c.rev, calendar: { ...CONFIG, typeKey: 'decision' } })).rejects.toMatchObject({ code: 'VALIDATION' });
    const p = (await app.call('projects.get', { id: projectId })).project;
    await app.call('projects.close', { id: projectId, rev: p.rev, kind: 'approved', comment: 'Recette fictive de clôture.' });
    const closed = await analyse(c.id); expect(closed.problems.join(' ')).toContain('clôturé');
    await expect(apply(c.id, closed)).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

it('réglages abîmés (D-854) : jamais remplacés d’office, réglables de nouveau, sans changer de sens ni de type', async () => {
  const c = await connect();
  await apply(c.id, await analyse(c.id));
  const db = ctx.requireSession().db;
  const stored = () => db.get<{ config: string; rev: number }>('SELECT config, rev FROM connector_connections WHERE id = ?', c.id)!;
  for (const broken of [{ calendar: { ...CONFIG, fields: [] } }, { calendar: { direction: 'incoming', fields: CONFIG.fields } }]) {
    db.run('UPDATE connector_connections SET config = ? WHERE id = ?', JSON.stringify(broken), c.id);
    await expect(analyse(c.id)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('abîmés') });
    await expect(app.call('connectors.update', { id: c.id, rev: stored().rev, label: 'Autre nom' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(JSON.parse(stored().config)).toEqual(broken);
    expect((await app.call('connectors.get', { id: c.id })).calendar).toMatchObject({ direction: 'incoming' });
    await expect(app.call('connectors.update', { id: c.id, rev: stored().rev, calendar: { calendarName: 'A', include: { actions: true, milestones: true, meetings: true } } })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('connectors.update', { id: c.id, rev: stored().rev, calendar: CONFIG });
    expect(await analyse(c.id)).toMatchObject({ problems: [], nothingToDo: true });
  }
});

it('titre gardé avec un signe invisible par une version d’avant (D-851) : un seul côté changé reste une mise à jour', async () => {
  writeFileSync(file, calendar(event('a@example.invalid', '', 'Comité')));
  const c = await connect();
  await apply(c.id, await analyse(c.id));
  const db = ctx.requireSession().db;
  db.run("UPDATE items SET title = ? WHERE title = 'Comité'", 'Com\u200bité');
  db.run("UPDATE connector_links SET base = replace(base, 'Comité', ?)", 'Com\u200bité');
  expect(await analyse(c.id)).toMatchObject({ counts: { toProject: 0, conflicts: 0 } });
  writeFileSync(file, calendar(event('a@example.invalid', '', 'Comité élargi')));
  expect(await analyse(c.id)).toMatchObject({ counts: { toProject: 1, conflicts: 0 } });
});
