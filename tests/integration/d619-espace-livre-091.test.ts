/**
 * D-619 (RCD-08) : l'Espace de travail complet de la version 0.9.1 s'ouvre avec le code du dépôt sans rien perdre. L'archive et ses fichiers de
 * projet ont été faits par la 0.9.1 (`fabriquer-0.9.1-complet.ts.txt`, `0.9.1-complet.json`) : presque chaque table y a au moins une ligne.
 *
 * Une évolution nouvelle de la base qui retire une table ou une colonne, ou qui change une ligne existante, fait échouer cet essai. Si c'est
 * voulu, l'écrire dans les listes ci-dessous avec sa raison.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lireTout, manquantes, projeter } from '../helpers/espace-livre';

const DOSSIER = join(__dirname, '..', 'fixtures', 'espaces-livres');
const fichier = (suite: string) => join(DOSSIER, `0.9.1-complet${suite}`);
interface Vu { id: string; elements: Record<string, { titre: string; etat: string | null; champs: Record<string, unknown> }> }
interface Description { espace: string; motDePasseEspace: string; motDePasseSauvegarde: string; pretEnCours: string; pretRendu: string; projetDonne: string; migrations: string[]; tables: Record<string, number>; vus: Record<string, Vu> }
const description = JSON.parse(readFileSync(fichier('.json'), 'utf8')) as Description;

/** L'ouverture y ajoute des lignes : évolutions appliquées, Journal, poste qui ouvre, méthodes fournies parues depuis, clés de l'espace. */
const AJOUTS_ADMIS = new Set(['_migrations', 'events', 'event_chain', 'actors', 'method_versions', 'workspace_meta']);

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

const poste = (nom: string, personne = 'Camille Martin') => env.makeApp({ settingsDir: join(env.root, `poste-${nom}`), defaultWorkspacesDir: join(env.root, nom), defaultUserName: personne });
async function restaure(app: BackendApp, directory: string): Promise<void> {
  await app.call('backup.restore', { path: fichier('.posbackup'), directory, password: description.motDePasseSauvegarde });
}
async function prendre(app: BackendApp, filePath: string) {
  const vu = await app.call('projectfile.inspect', { filePath });
  return app.call('projectfile.take', { filePath, expected: { bodySha256: vu.bodySha256, offerId: vu.relay.offer?.relayId ?? null, motiveRequired: vu.relay.motiveRequired, signerFingerprint: vu.signature.fingerprint! } });
}

describe('Espace de travail complet de la 0.9.1, ouvert par la version courante', () => {
  it('chaque ligne de chaque table à l’identique ; même contenu lu par l’API ; seconde ouverture et sauvegarde sans écart', { timeout: 120_000 }, async () => {
    const directory = join(env.root, 'espace-091');
    const mdp = description.motDePasseEspace;
    const premier = poste('un');
    await restaure(premier, directory);
    const avant = lireTout(directory, mdp);
    expect(Object.fromEntries(Object.entries(avant.lignes).map(([t, l]) => [t, l.length]).filter(([t, n]) => n !== description.tables[t as string]))).toEqual({});
    expect(avant.lignes._migrations!.map((m) => m.id)).toEqual(description.migrations);

    expect((await premier.call('workspace.open', { directory, password: mdp })).name).toBe(description.espace);
    for (const [code, { id, elements }] of Object.entries(description.vus)) {
      const lus = await premier.call('items.list', { projectId: id });
      expect(Object.fromEntries(lus.map((e) => [e.ref, { titre: e.title, etat: e.state, champs: e.fields }])), code).toEqual(elements);
    }
    expect(await premier.call('history.verifyChain')).toMatchObject({ ok: true });
    premier.dispose();

    const apres = lireTout(directory, mdp);
    for (const [t, lignes] of Object.entries(avant.lignes)) {
      expect(apres.colonnes[t], `la table ${t} a disparu`).toEqual(expect.arrayContaining(avant.colonnes[t]!));
      expect(manquantes(projeter(lignes, avant.colonnes[t]!), projeter(apres.lignes[t]!, avant.colonnes[t]!)), `lignes de ${t} perdues ou changées`).toEqual([]);
      if (!AJOUTS_ADMIS.has(t)) expect(apres.lignes[t]!.length, `lignes ajoutées dans ${t}`).toBe(lignes.length);
    }

    const second = poste('un');
    await second.call('workspace.open', { directory, password: mdp });
    const copie = join(env.root, 'copie.posbackup');
    await second.call('backup.create', { destination: copie, password: 'essai-copie-courante' });
    second.dispose();
    const relu = lireTout(directory, mdp);
    const neuf = join(env.root, 'restaure');
    const autre = poste('deux');
    await autre.call('backup.restore', { path: copie, directory: neuf, password: 'essai-copie-courante' });
    for (const [nom, base] of [['seconde ouverture', relu], ['sauvegarde restaurée', lireTout(neuf, mdp)]] as const) {
      for (const [t, lignes] of Object.entries(apres.lignes)) expect(manquantes(projeter(lignes, apres.colonnes[t]!), projeter(base.lignes[t]!, apres.colonnes[t]!)), `${nom} : ${t}`).toEqual([]);
    }
  });

  it('projet donné et projet prêté par la 0.9.1 : repris ici, puis le prêt rendu et repris chez son propriétaire', { timeout: 120_000 }, async () => {
    const camille = poste('camille');
    const directory = join(env.root, 'espace-091');
    await restaure(camille, directory);
    await camille.call('workspace.open', { directory, password: description.motDePasseEspace });
    const partage = (nom: string) => {
      mkdirSync(join(env.root, 'entreprise', nom), { recursive: true });
      return join(env.root, 'entreprise', nom);
    };
    await camille.call('documents.setFolder', { folderPath: partage('camille') });
    const marie = poste('marie', 'Marie Petit');
    await marie.call('workspace.create', { directory: join(env.root, 'marie'), name: 'Marie' });
    await marie.call('documents.setFolder', { folderPath: partage('marie') });
    await marie.call('projectfile.createSigner', {});
    for (const f of ['-pret.posprojet', '-projet.posprojet']) {
      await marie.call('projectfile.recognize', { filePath: fichier(f), name: 'Camille Martin' });
      await prendre(marie, fichier(f));
    }
    const lus = (id: string) => marie.call('items.list', { projectId: id });
    expect((await lus(description.projetDonne)).map((e) => e.ref).sort()).toEqual(Object.keys(Object.values(description.vus).find((v) => v.id === description.projetDonne)!.elements).sort());
    await marie.call('items.create', { projectId: description.pretEnCours, typeKey: 'action', title: 'Faite pendant le prêt' });
    const rendu = await marie.call('projectfile.handBack', { projectId: description.pretEnCours, plain: true });
    const filePath = join(rendu.folderPath, rendu.fileName);
    await camille.call('projectfile.recognize', { filePath, name: 'Marie Petit (nouveau poste)' });
    await prendre(camille, filePath);
    expect((await camille.call('items.list', { projectId: description.pretEnCours })).map((e) => e.title)).toContain('Faite pendant le prêt');
  });
});
