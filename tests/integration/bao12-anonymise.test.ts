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
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { testEnv, type TestEnv } from '../helpers/backend';
import { RACI_KINDS } from '../../src/core/stakeholders';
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

  it('espace d’équipe : le Journal, qui porte des titres de parties prenantes, ne garde aucun nom en clair', async () => {
    const { app, projectId, exporter } = await espace();
    await app.call('access.enableTeam', { confirm: true, accountName: 'Testeur' });
    // Écritures faites EN ÉQUIPE : création, modification, lettre RACI, suppression — chacune inscrite au Journal.
    const claire = await app.call('items.create', {
      projectId,
      typeKey: 'partie_prenante',
      title: NOMS.claire,
      fields: { personne: NOMS.claire, influence: 'forte', interet: 'faible', attentes: `${NOMS.claire} veut valider chaque jalon` },
    });
    const ines = await app.call('items.create', { projectId, typeKey: 'partie_prenante', title: `${NOMS.ines} (riveraine)`, fields: { personne: NOMS.ines, influence: 'faible', interet: 'fort' } });
    const action = await app.call('items.create', { projectId, typeKey: 'action', title: `Préparer le point avec ${NOMS.claire}`, fields: {} });
    await app.call('items.update', { id: claire.id, rev: claire.rev, fields: { interet: 'fort' } });
    await app.call('links.create', { projectId, fromId: claire.id, toId: action.id, kind: RACI_KINDS.A });
    await app.call('items.delete', { id: ines.id, rev: ines.rev });

    // Témoins : le Journal existe et le fichier complet porte bien les noms (titres compris).
    const journal = JSON.stringify((await app.call('backup.auditQuery', { limit: 200 })).events);
    expect(journal).toContain(NOMS.claire);
    expect(journal).toContain(NOMS.ines);
    const complet = await exporter('complet.json', false);
    expect(complet.raw).toContain(NOMS.claire);
    expect(complet.raw).toContain(NOMS.ines);

    const { res, raw } = await exporter('anonyme.json', true);
    expect(res.anonymized).toBe(true);
    for (const secret of [NOMS.claire, 'Vasselin', NOMS.ines, 'Rochebrune']) expect(raw, secret).not.toContain(secret);
  });
});
