/**
 * EC-61 bis (UC-03, UC-37) : export JSON avec anonymisation des données personnelles des autres
 * comptes — pseudonymes stables « Personne N » par identifiant, appliqués aux sections structurées
 * et aux tables ligne à ligne ; le compte exportateur garde son nom ; l'espace n'est pas modifié ;
 * l'export sans l'option reste complet et inchangé.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { testEnv, type TestEnv } from '../helpers/backend';
import { call, relayKit } from './f3-montage';
import { pathIn, setDay, takeAt } from './f3-retour-montage';

/** Mot de passe des exports chiffrés du test (SEC-01) ; le JSON n'est lisible qu'au déchiffrement. */
const PW = 'mot-de-passe-de-test';
const decryptedText = async (path: string) => (await decryptPayload(path, { password: PW })).plain.toString('utf8');

let env: TestEnv;
afterEach(() => env?.cleanup());

type Dump = { name: string; columns: string[]; rows: Record<string, unknown>[] };

/** Espace d'équipe à deux comptes : « Testeur » (exportateur) et « Bernard », plus un nom hors compte. */
async function populate() {
  env = testEnv();
  const app = env.makeApp();
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Espace RGPD' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  // Objet de l'exportateur : responsable « Alex », personne hors de tout compte (nom libre).
  const own = await app.call('items.create', {
    projectId: alpha.id,
    typeKey: 'action',
    title: 'Relire le compte rendu de Bernard',
    fields: { responsable: 'Alex' },
  });
  // Passage en équipe : « Testeur » devient le premier compte administrateur.
  const status = await app.call('access.enableTeam', { confirm: true });
  const exporterAccount = status.currentAccount!;
  const bernard = await app.call('access.createAccount', { name: 'Bernard' });
  const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
  await app.call('access.assign', { accountId: bernard.id, roleId: admin.id, scope: { kind: 'workspace' } });
  // « Bernard » écrit à son nom : objet avec champ personne, proposition, historique.
  await app.call('access.selectAccount', { accountId: bernard.id });
  const byBernard = await app.call('items.create', {
    projectId: alpha.id,
    typeKey: 'action',
    title: 'Action préparée par Bernard',
    fields: { responsable: 'Bernard' },
  });
  await app.call('proposals.create', {
    projectId: alpha.id,
    sourceKind: 'meeting',
    sourceExcerpt: 'Alex validera avec Bernard',
    targetTypeKey: 'action',
    payload: { title: 'Valider la note' },
  });
  // Retour au compte exportateur.
  await app.call('access.selectAccount', { accountId: exporterAccount.id });
  const sorties = join(env.root, 'sorties');
  mkdirSync(sorties, { recursive: true });
  return { app, dir, alpha, own, byBernard, exporterAccount, bernard, sorties };
}

describe('export anonymisé des autres comptes (EC-61 bis)', () => {
  it('pseudonymes stables, nom de l’exportateur conservé, espace inchangé', async () => {
    const { app, byBernard, bernard, sorties } = await populate();
    const dest = join(sorties, 'export.json');
    const res = await app.call('backup.exportData', { destination: dest, password: PW, privacy: { anonymizeOthers: true } });
    expect(res.anonymized).toBe(true);

    const raw = await decryptedText(dest);
    // Recherche en texte brut : aucun nom ni identifiant des autres comptes ne subsiste.
    expect(raw).not.toContain('Bernard');
    expect(raw).not.toContain('Alex');
    expect(raw).not.toContain(bernard.id);
    // Le compte exportateur garde son identité.
    expect(raw).toContain('Testeur');
    expect(raw).toContain('Personne 1');
    expect(raw).toContain('Personne 2');

    const doc = JSON.parse(raw);
    // Le fichier déclare lui-même l'anonymisation.
    expect(doc.anonymized).toBe(true);
    expect(doc.documentation.anonymization).toContain('Personne');
    expect(doc.exportedBy.name).toBe('Testeur');

    // Pseudonyme de « Bernard » : identique partout — événement, objet, proposition, tables.
    const itemEvent = doc.events.find((e: { entityId: string; action: string }) => e.entityId === byBernard.id && e.action === 'created')!;
    expect(itemEvent.actorName).toMatch(/^Personne \d+$/);
    expect(itemEvent.actorId).toBe(itemEvent.actorName);
    const pseudo = itemEvent.actorName as string;
    const item = doc.items.find((i: { id: string }) => i.id === byBernard.id)!;
    expect(item.createdBy).toBe(pseudo);
    expect(item.title).toBe('Action préparée par Personne 1');
    expect(item.fields.responsable).toBe(pseudo);
    expect(doc.proposals[0].createdBy).toBe(pseudo);
    expect(doc.proposals[0].sourceExcerpt).toBe('Personne 2 validera avec Personne 1');
    const table = (name: string) => (doc.tables as Dump[]).find((t) => t.name === name)!;
    const bernardAccount = table('access_accounts').rows.find((r) => r.id === pseudo)!;
    expect(bernardAccount.name).toBe(pseudo);
    // Son identifiant de compte est remplacé aussi dans les autres tables (attributions, choix local).
    const assignment = table('access_assignments').rows.find((r) => r.account_id === pseudo)!;
    expect(assignment.created_by).toBe('Testeur');
    // Nom « orphelin » (aucun compte) : pseudonymisé comme les comptes, stable entre sections.
    const ownItem = doc.items.find((i: { title: string }) => i.title === 'Relire le compte rendu de Personne 1')!;
    expect(ownItem.fields.responsable).toBe('Personne 2');
    expect(ownItem.createdBy).toBe('Testeur');

    // Jamais d'écriture dans l'espace : la base garde les vrais noms.
    const after = await app.call('items.list', { projectId: byBernard.projectId });
    expect(after.find((i) => i.id === byBernard.id)).toMatchObject({ createdBy: 'Bernard', title: 'Action préparée par Bernard' });
    expect((await app.call('access.accounts')).map((a) => a.name)).toContain('Bernard');
    const events = await app.call('history.list', { entityId: byBernard.id });
    expect(events[0]!.actorName).toBe('Bernard');
  });

  it('sans l’option, l’export reste complet et inchangé', async () => {
    const { app, bernard, sorties } = await populate();
    const dest = join(sorties, 'export-complet.json');
    const res = await app.call('backup.exportData', { destination: dest, password: PW });
    expect(res.anonymized).toBe(false);
    const raw = await decryptedText(dest);
    expect(raw).toContain('Bernard');
    expect(raw).toContain('Alex');
    expect(raw).toContain(bernard.id);
    const doc = JSON.parse(raw);
    expect(doc.anonymized).toBeUndefined();
    expect(doc.documentation.anonymization).toBeUndefined();
    expect(doc.exportedBy.name).toBe('Testeur');
    expect(doc.items.some((i: { createdBy: string }) => i.createdBy === 'Bernard')).toBe(true);
  });
});

// CAL-i, Demande I3 : la copie des jours portés par un prêt (`workcal_project_copies`) range un nom de personne par ligne.
describe('export anonymisé d’un espace qui tient la copie des jours portés par un prêt (CAL-i, Demande I3)', () => {
  it('chaque nom de la copie est remplacé, même quand aucune carte ne le nomme plus ; une variante de casse d’un nom connu reçoit son propre pseudonyme', async () => {
    const kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    env = kit.env;
    const projectId = kit.seed.projectId;
    const off = [{ from: '2026-08-10', to: '2026-08-14', part: 'day' as const }];
    // Chez Paul : deux personnes sans compte, avec des jours, nommées dans le projet. « paul » est une autre personne que le poste « Paul ».
    for (const name of ['Claire', 'paul']) await call(kit.paul.app, 'workcal.setPerson', { account: null, name, rhythms: [], off, worked: [] });
    const claire = await call(kit.paul.app, 'items.create', { projectId, typeKey: 'action', title: 'Commander les licences', fields: { responsable: 'Claire' } });
    await call(kit.paul.app, 'items.create', { projectId, typeKey: 'action', title: 'Câbler la salle', fields: { responsable: 'paul' } });
    const gift = await call(kit.paul.app, 'projectfile.give', { projectId, plain: true, to: 'Marie', until: '2026-11-20' });
    setDay(kit, '2026-08-02');
    await takeAt(pathIn(kit, gift), kit.marie);
    // Marie reprend la carte de Claire : plus aucune carte ne nomme « Claire » (son nom reste dans la copie, instantané du jour du prêt, et dans l’historique).
    const cur = await call(kit.marie.app, 'items.get', { id: claire.id });
    await call(kit.marie.app, 'items.update', { id: claire.id, rev: cur.rev, fields: { responsable: 'Marie' } });
    const held = kit.marie.app.requireSession().db.all<{ name: string }>("SELECT name FROM workcal_project_copies WHERE kind = 'person' ORDER BY name");
    expect(held.map((r) => r.name), 'Marie tient la copie').toEqual(['Claire', 'paul']);

    const dest = join(kit.env.root, 'export-copie.json');
    const res = await kit.marie.app.call('backup.exportData', { destination: dest, password: PW, privacy: { anonymizeOthers: true } });
    expect(res.anonymized).toBe(true);
    const raw = await decryptedText(dest);
    const doc = JSON.parse(raw);
    const copies = (doc.tables as Dump[]).find((t) => t.name === 'workcal_project_copies')!;
    const names = copies.rows.filter((r) => r.kind === 'person').map((r) => String(r.name));
    expect(names).toHaveLength(2);
    for (const n of names) expect(n, 'nom de la copie en clair').toMatch(/^Personne \d+$/);
    expect(new Set(names).size).toBe(2);
    expect(raw).not.toContain('Claire');
    // « paul » : son propre pseudonyme, le même dans la copie et sur sa carte, jamais celui du poste « Paul ».
    const responsable = (title: string) => doc.items.find((i: { title: string }) => i.title === title)!.fields.responsable as string;
    expect(names).toContain(responsable('Câbler la salle'));
    expect(responsable('Réserver le camion')).toMatch(/^Personne \d+$/);
    expect(responsable('Câbler la salle')).not.toBe(responsable('Réserver le camion'));
    expect(responsable('Commander les licences')).toBe('Marie');
    // Jamais d'écriture dans l'espace : la copie garde les vrais noms.
    expect(kit.marie.app.requireSession().db.all<{ name: string }>("SELECT name FROM workcal_project_copies WHERE kind = 'person' ORDER BY name")).toEqual(held);
  }, 120_000);
});
