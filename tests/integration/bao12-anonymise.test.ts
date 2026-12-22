/**
 * BAO-12, étape 1 — export anonymisé (`backup.exportData`, `privacy.anonymizeOthers`) d'un espace avec des parties prenantes
 * nommées : aucun de ces noms ne reste en clair, **balayage du fichier entier** (déchiffré). Aucune table nouvelle : les
 * parties prenantes sont des éléments, leur champ « personne » est relevé par l'anonymisation existante puis remplacé partout,
 * titre compris. `anonymize.ts` appartient à SAV-ANON-COURRIELS : ce chantier n'y écrit pas (demande D2 de la fiche pour le cas
 * d'une partie prenante nommée seulement par son titre : servie à l'intégration D-260, l'essai « titre seul » est ordinaire).
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { newId } from '../../src/core/domain/ids';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { testEnv, type TestEnv } from '../helpers/backend';
import { NOMS, methodeEssai } from '../fixtures/bao12/methode';

const PW = 'mot-de-passe-de-test';
let env: TestEnv;
afterEach(() => env?.cleanup());

async function espace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await app.call('methods.importDefinition', { definition: methodeEssai() });
  const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'test.parties' })).id;
  const sorties = join(env.root, 'sorties');
  mkdirSync(sorties, { recursive: true });
  const exporter = async (nom: string, anonymise: boolean) => {
    const dest = join(sorties, nom);
    const res = await app.call('backup.exportData', { destination: dest, password: PW, ...(anonymise ? { privacy: { anonymizeOthers: true } } : {}) });
    return { res, raw: (await decryptPayload(dest, { password: PW })).plain.toString('utf8') };
  };
  return { app, projectId, exporter };
}

describe('export anonymisé et parties prenantes', () => {
  it('personne choisie : ni le champ, ni le titre, ni les textes qui la nomment ne restent en clair', async () => {
    const { app, projectId, exporter } = await espace();
    const claire = await app.call('items.create', {
      projectId,
      typeKey: 'partie_prenante',
      title: NOMS.claire,
      fields: { personne: NOMS.claire, influence: 'forte', interet: 'faible', attentes: `${NOMS.claire} veut valider chaque jalon` },
    });
    await app.call('items.create', { projectId, typeKey: 'partie_prenante', title: `${NOMS.ines} (riveraine)`, fields: { personne: NOMS.ines, influence: 'faible', interet: 'fort' } });
    await app.call('items.create', { projectId, typeKey: 'action', title: `Préparer le point avec ${NOMS.claire}`, fields: {} });
    await app.call('items.update', { id: claire.id, rev: claire.rev, fields: { interet: 'fort' } });

    // Témoin : sans l'option, les noms sont bien dans le fichier (l'essai ne prouve pas une absence par un fichier vide).
    const complet = await exporter('complet.json', false);
    expect(complet.raw).toContain(NOMS.claire);
    expect(complet.raw).toContain(NOMS.ines);

    const { res, raw } = await exporter('anonyme.json', true);
    expect(res.anonymized).toBe(true);
    for (const secret of [NOMS.claire, 'Vasselin', NOMS.ines, 'Rochebrune']) expect(raw, secret).not.toContain(secret);
    // Les appréciations restent, rattachées à un pseudonyme ; l'exportateur garde son nom.
    expect(raw).toMatch(/Personne \d+ veut valider chaque jalon/);
    expect(raw).toMatch(/Préparer le point avec Personne \d+/);
    expect(raw).toContain('Testeur');
  });

  it('personne aussi inscrite dans la liste des personnes : la table de la liste ne garde pas son nom en clair', async () => {
    const { app, projectId, exporter } = await espace();
    await app.call('people.add', { name: NOMS.claire });
    await app.call('items.create', { projectId, typeKey: 'partie_prenante', title: NOMS.claire, fields: { personne: NOMS.claire } });
    const { raw } = await exporter('anonyme.json', true);
    expect(raw).not.toContain(NOMS.claire);
    expect(raw).not.toContain('Vasselin');
  });

  // Demande D2 servie par SAV-ANON-COURRIELS (intégration D-260) : `anonymize.ts` relève le titre des éléments des types du bloc
  // `modules.stakeholders` ; nommée seulement par son titre, sans personne choisie, la partie prenante reçoit un pseudonyme.
  it('titre seul, sans personne choisie : le nom ne reste pas en clair', async () => {
    const { app, projectId, exporter } = await espace();
    const octave = await app.call('items.create', { projectId, typeKey: 'partie_prenante', title: NOMS.octave, fields: { influence: 'forte', interet: 'fort', attentes: `${NOMS.octave} attend un point mensuel` } });
    await app.call('items.create', { projectId, typeKey: 'action', title: `Appeler ${NOMS.octave}`, fields: {} });
    // Renommée ensuite : l'ancien titre, gardé par l'historique, est un nom lui aussi.
    await app.call('items.update', { id: octave.id, rev: octave.rev, title: 'Directeur des services' });
    expect((await exporter('complet.json', false)).raw).toContain(NOMS.octave);
    const { raw } = await exporter('anonyme.json', true);
    expect(raw).not.toContain(NOMS.octave);
    expect(raw).not.toContain('Lemarchand');
    expect(raw).toMatch(/Personne \d+ attend un point mensuel/);
    expect(raw).toMatch(/Appeler Personne \d+/);
  });

  it('identifiant d’un ancien profil gardé par une automatisation ou des jours de travail : remplacé partout, la même personne partout', async () => {
    const { app, projectId, exporter } = await espace();
    const ancien = newId();
    const { db } = app.requireSession();
    const at = '2026-11-02T08:00:00.000Z';
    db.run(
      `INSERT INTO automation_runs (id, project_id, source_kind, source_id, status, started_at, started_by, started_account, started_station)
       VALUES (?, ?, 'button', 'b', 'done', ?, 'Ancien Profil', ?, 'poste')`,
      newId(), projectId, at, ancien,
    );
    db.run(
      'INSERT INTO automation_due_occurrences (id, project_id, series, card, next_card, due_on, undone, created_at, created_by, account) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)',
      newId(), projectId, 's', 'c', 'n', '2026-11-02', at, 'Ancien Profil', ancien,
    );
    db.run('INSERT INTO workcal_people (id, name, account, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)', `a:${ancien}`, 'Ancien Profil', ancien, at, 'Ancien Profil');
    expect((await exporter('complet.json', false)).raw).toContain(ancien);
    const { raw } = await exporter('anonyme.json', true);
    expect(raw).not.toContain(ancien);
    expect(raw).not.toContain('Ancien Profil');
    const tables = (JSON.parse(raw) as { tables: { name: string; rows: Record<string, unknown>[] }[] }).tables;
    const lu = (table: string, colonne: string) => tables.find((t) => t.name === table)!.rows[0]![colonne];
    const personnes = [lu('automation_runs', 'started_account'), lu('automation_due_occurrences', 'account'), lu('workcal_people', 'account')];
    expect(personnes[0]).toMatch(/^Personne \d+$/);
    expect(new Set(personnes).size).toBe(1);
    // Le nom et l'identifiant d'une même ligne sont la même personne.
    expect(lu('automation_runs', 'started_by')).toBe(personnes[0]);
  });

  it('nom écrit à un seul endroit (prêt d’un projet, case cochée, modèle relié, geste annulé, méthode retirée) : remplacé', async () => {
    const { app, projectId, exporter } = await espace();
    const { db } = app.requireSession();
    const at = '2026-11-02T08:00:00.000Z';
    const [preteur, auteur] = [newId(), newId()];
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Préparer', fields: {} });
    const noms = ['Odile Prêt', 'Basile Case', 'Lucien Modèle', 'Renée Annule', 'Gaston Retire'];
    db.run(
      `INSERT INTO project_relays (id, project_id, role, kind, state, closed_reason, offer_id, counterpart_id, counterpart_name, opened_at, closed_at)
       VALUES (?, ?, 'gave', 'lend', 'closed', 'returned', 'o', ?, ?, ?, ?)`,
      newId(), projectId, preteur, noms[0], at, at,
    );
    db.run(
      `INSERT INTO checklist_items (id, item_id, project_id, position, text, done, done_at, done_by, created_at, created_by, updated_at, updated_by)
       VALUES (?, ?, ?, 0, 'Case', 1, ?, ?, ?, 'Testeur', ?, 'Testeur')`,
      newId(), a.id, projectId, at, noms[1], at, at,
    );
    db.run(
      `INSERT INTO card_comments (id, item_id, project_id, author_id, text, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, 'Vu', ?, 'Testeur bis', ?, 'Testeur bis')`,
      newId(), a.id, projectId, auteur, at, at,
    );
    db.exec('PRAGMA foreign_keys = OFF'); // seul le nom compte ici : aucun modèle à créer
    db.run('INSERT INTO document_template_links (method_key, deliverable_id, template_id, linked_at, linked_by) VALUES (?, ?, ?, ?, ?)', 'test.parties', 'd', 'modele', at, noms[2]);
    db.exec('PRAGMA foreign_keys = ON');
    db.run(
      `INSERT INTO automation_runs (id, project_id, source_kind, source_id, status, started_at, started_by, started_account, started_station, undone_at, undone_by)
       VALUES (?, ?, 'button', 'b', 'done', ?, 'Testeur', ?, 'poste', ?, ?)`,
      newId(), projectId, at, app.requireSession().actor.id, at, noms[3],
    );
    db.run("UPDATE method_versions SET status = 'deprecated', deprecated_at = ?, deprecated_by = ? WHERE method_key = 'test.parties'", at, noms[4]);
    const attendus = [...noms, preteur, auteur];
    const complet = (await exporter('complet.json', false)).raw;
    expect(attendus.filter((v) => !complet.includes(v))).toEqual([]);
    const { raw } = await exporter('anonyme.json', true);
    expect(attendus.filter((v) => raw.includes(v))).toEqual([]);
  });
});
