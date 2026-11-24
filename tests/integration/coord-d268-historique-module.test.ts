/**
 * COORD-FUITES-D268, fuite 5 (UC-08 ; relecture, m4 ; bornée par R4) contre le vrai serveur — essai d'observation, puis de correction :
 * un lecteur de tout le projet qui n'a pas la lecture d'un module (table de la fuite 1) voit-il les événements de ce module dans
 * l'historique du projet ? Attendu : non (l'événement est retiré) ; avec la lecture du module : oui ; un événement du noyau (élément,
 * fiche du projet) reste visible dans les deux cas. Relance 1 (Q1) : un événement d'enregistrement rattaché à une réunion n'est rendu
 * qu'avec « Lire les enregistrements d'une réunion » sur cette réunion. Attendus écrits en dur.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ACCESS_RULES } from '../../src/backend/modules/access/service';
import { ACCESS_GROUPS } from '../../src/core/access/catalog';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const WS = { kind: 'workspace' } as const;
const groupReads = (group: string): AccessPermission => ({ grant: { kind: 'group', group, nature: 'read' }, scope: WS });
const capability = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
/** Toutes les lectures, sauf celles des méthodes de ce préfixe (les autres lectures de son groupe sont données une à une). */
function readsWithout(prefix: string): AccessPermission[] {
  const groups = new Set([...ACCESS_RULES.values()].filter((r) => r.method.startsWith(`${prefix}.`)).map((r) => r.group));
  const others = ACCESS_GROUPS.map((g) => g.key).filter((g) => !groups.has(g)).map(groupReads);
  const sameGroup = [...ACCESS_RULES.values()].filter((r) => groups.has(r.group) && r.status === 'precise' && r.nature === 'read' && !r.method.startsWith(`${prefix}.`)).map((r) => capability(r.method));
  return [...others, ...sameGroup];
}

/** Module de la table de la fuite 1 → préfixe de ses méthodes et genre de son événement dans l'historique. */
const MODULES = [
  { name: 'analyses', prefix: 'analysis', kind: 'analysis' },
  { name: 'connecteurs', prefix: 'connectors', kind: 'connector' },
] as const;

async function world() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const action = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Visible' });
  mkdirSync(join(env.root, 'sources'), { recursive: true });
  await a.call('analysis.create', { projectId: alpha.id, kind: 'swot', title: 'Forces et faiblesses', data: { strengths: ['Équipe stable'], weaknesses: [], opportunities: [], threats: [] } });
  const csv = join(env.root, 'sources', 'suivi.csv');
  writeFileSync(csv, CSV_BOM + csvLines([['Référence', 'Titre'], ['A-1', 'Visible']], ';'));
  await a.call('connectors.create', { projectId: alpha.id, kind: 'spreadsheet', label: 'Suivi', filePath: csv, spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] } });
  const meeting = (await a.call('meetings.schedule', { projectId: alpha.id, title: 'Comité', date: '2026-10-01' })).meeting;
  const audio = join(env.root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  await a.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await a.call('recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
  await a.call('recordings.importAudio', { meetingId: meeting.id, sourcePath: audio });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
  /** Compte attribué au projet Alpha (lecteur de tout le projet : fiche, éléments, historique), puis choisi sur le poste. */
  const member = async (name: string, permissions: AccessPermission[]) => {
    await a.call('access.selectAccount', { accountId: admin.id });
    const acc = await a.call('access.createAccount', { name });
    const r = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: r.id, scope: { kind: 'project', projectId: alpha.id } });
    await a.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  const kinds = async () => {
    const events = await a.call('history.list', { projectId: alpha.id, limit: 500 });
    const count: Record<string, number> = {};
    for (const e of events) count[e.entityKind] = (count[e.entityKind] ?? 0) + 1;
    return count;
  };
  const as = (accountId: string) => a.call('access.selectAccount', { accountId });
  return { a, alpha, action, meeting, admin, member, kinds, as };
}

describe('COORD-FUITES-D268, fuite 5 — événements d’un module non lu dans l’historique du projet', () => {
  it('l’administrateur voit les événements des modules et ceux du noyau (relevé de référence)', async () => {
    const w = await world();
    const all = await w.kinds();
    for (const m of MODULES) expect(all[m.kind], m.name).toBeGreaterThan(0);
    expect(all.recording).toBeGreaterThan(0);
    expect(all.item).toBeGreaterThan(0);
    expect(all.project).toBeGreaterThan(0);
  }, 60_000);

  it.each(MODULES)('lecteur de tout le projet sans la lecture du module « $name » : ses événements sont retirés, ceux des autres modules et du noyau restent', async (m) => {
    const w = await world();
    const hugo = await w.member('Hugo', readsWithout(m.prefix));
    // Relevé de référence pris par l'administrateur après la création du compte (son attribution au projet y figure).
    await w.as(w.admin.id);
    const all = await w.kinds();
    await w.as(hugo.id);
    const seen = await w.kinds();
    expect(seen[m.kind] ?? 0, m.name).toBe(0);
    // Tout le reste est inchangé : autres modules, noyau (élément, fiche du projet, réunion).
    const expected = { ...all };
    delete expected[m.kind];
    for (const k of Object.keys(expected)) if (k.startsWith(`${m.kind}_`)) delete expected[k];
    for (const k of Object.keys(seen)) if (k.startsWith(`${m.kind}_`)) delete seen[k];
    // Événements hors projet et refus : hors du relevé (l'administrateur seul les voit).
    expect(seen).toEqual(expected);
    expect(seen.item).toBeGreaterThan(0);
    expect(seen.project).toBeGreaterThan(0);
  }, 60_000);

  it('relance 1 (Q1) : un événement d’enregistrement rattaché à une réunion lue est retiré sans « Lire les enregistrements d’une réunion » — le reste est inchangé', async () => {
    // Avant la relance 1, cet essai était le témoin de la règle `uc08-HIST` (l'événement suivait la seule lecture de la réunion) ;
    // choix de la coordination (Q1, règle D-267) : il faut `recordings.meeting` sur la réunion. Détail : `coord-d268-relance1-historique`.
    const w = await world();
    const hugo = await w.member('Hugo', readsWithout('recordings'));
    await w.as(w.admin.id);
    const all = await w.kinds();
    await w.as(hugo.id);
    const expected = { ...all };
    for (const k of Object.keys(expected)) if (k.startsWith('recording')) delete expected[k];
    expect(Object.keys(all).filter((k) => k.startsWith('recording')).sort()).toEqual(['recording', 'recording_consent']);
    expect(await w.kinds()).toEqual(expected);
  }, 60_000);

  it('lecteur de tout le projet avec toutes les lectures : il voit les événements des modules, comme l’administrateur', async () => {
    const w = await world();
    const paul = await w.member('Paul', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }]);
    await w.as(w.admin.id);
    const all = await w.kinds();
    await w.as(paul.id);
    expect(await w.kinds()).toEqual(all);
  }, 60_000);
});
