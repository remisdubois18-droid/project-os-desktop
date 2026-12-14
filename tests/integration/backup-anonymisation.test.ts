/**
 * EC-61 bis (UC-03, UC-37) : export JSON anonymisé d'un espace qui tient la copie des jours de travail portée par un
 * prêt (CAL-i, Demande I3) — chaque nom de la copie reçoit un pseudonyme. (Les essais de l'anonymisation des autres
 * comptes d'équipe ont été retirés avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { type TestEnv } from '../helpers/backend';
import { call, relayKit } from './f3-montage';
import { pathIn, setDay, takeAt } from './f3-retour-montage';

/** Mot de passe des exports chiffrés du test (SEC-01) ; le JSON n'est lisible qu'au déchiffrement. */
const PW = 'mot-de-passe-de-test';
const decryptedText = async (path: string) => (await decryptPayload(path, { password: PW })).plain.toString('utf8');

let env: TestEnv;
afterEach(() => env?.cleanup());

type Dump = { name: string; columns: string[]; rows: Record<string, unknown>[] };

// CAL-i, Demande I3 : la copie des jours portés par un prêt (`workcal_project_copies`) range un nom de personne par ligne.
describe('export anonymisé d’un espace qui tient la copie des jours portés par un prêt (CAL-i, Demande I3)', () => {
  it('chaque nom de la copie est remplacé, même quand aucune carte ne le nomme plus ; une variante de casse d’un nom connu reçoit son propre pseudonyme', async () => {
    const kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    env = kit.env;
    const projectId = kit.seed.projectId;
    const off = [{ from: '2026-08-10', to: '2026-08-14', part: 'day' as const }];
    // Chez Paul : deux personnes sans compte, avec des jours, nommées dans le projet. « paul » est une autre personne que le poste « Paul ».
    for (const name of ['Claire', 'paul']) await call(kit.paul.app, 'workcal.setPerson', { account: null, name, rhythms: [], off, worked: [] });
    // D-319 : « paul » ne diffère de la fiche « Paul » que par la casse : la personne l'inscrit d'abord comme une autre personne.
    await call(kit.paul.app, 'people.add', { name: 'paul' });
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
