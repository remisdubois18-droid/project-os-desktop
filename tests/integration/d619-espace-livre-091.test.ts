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

/** Lignes que l'application tient elle-même à l'ouverture, dans la 0.9.1 aussi : exécution restée « en cours », close ; annonce d'effacement d'un projet qui n'est pas échu, retirée ; date du dernier passage de la règle de conservation. */
const REFAITES: Record<string, (l: Record<string, unknown>) => boolean> = {
  extension_runs: (l) => l.outcome === 'running',
  retention_announcements: () => true,
  retention_rule: () => true,
};
/** Comptées dans l'espace d'origine : la fin de la sauvegarde ajoute son événement au Journal ; un dossier de projet appartient au poste d'où il vient. */
const PROPRES_AU_POSTE = new Set(['events', 'event_chain', 'project_folders', 'project_folder_asides', 'project_folder_traces']);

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
  return app.call('projectfile.take', { filePath, expected: { bodySha256: vu.bodySha256, offerId: vu.relay.offer?.relayId ?? null, motiveRequired: vu.relay.motiveRequired, signerFingerprint: vu.signature.fingerprint! }, ...(vu.relay?.motiveRequired ? { motive: 'Reprise sur un autre poste' } : {}) });
}

describe('Espace de travail complet de la 0.9.1, ouvert par la version courante', () => {
  it('chaque ligne de chaque table à l’identique ; même contenu lu par l’API ; seconde ouverture et sauvegarde sans écart', { timeout: 120_000 }, async () => {
    const directory = join(env.root, 'espace-091');
    const mdp = description.motDePasseEspace;
    const premier = poste('un');
    await restaure(premier, directory);
    const avant = lireTout(directory, mdp);
    expect(Object.fromEntries(Object.entries(avant.lignes).map(([t, l]) => [t, l.length]).filter(([t, n]) => !PROPRES_AU_POSTE.has(t as string) && n !== description.tables[t as string]))).toEqual({});
    expect(avant.lignes._migrations!.map((m) => m.id)).toEqual(description.migrations);

    expect((await premier.call('workspace.open', { directory, password: mdp })).name).toBe(description.espace);
    for (const [code, { id, elements }] of Object.entries(description.vus)) {
      const lus = await premier.call('items.list', { projectId: id });
      expect(Object.fromEntries(lus.map((e) => [e.ref, { titre: e.title, etat: e.state, champs: e.fields }])), code).toEqual(elements);
    }
    expect((await premier.call('backup.auditIntegrity')).messages.join('\n')).toMatch(/Contenu vérifié : chaque ligne correspond à son empreinte/);
    premier.dispose();

    const apres = lireTout(directory, mdp);
    const ecarts: Record<string, unknown> = {};
    for (const [t, lignes] of Object.entries(avant.lignes)) {
      const colonnes = avant.colonnes[t]!;
      const retirees = apres.colonnes[t] ? colonnes.filter((c) => !apres.colonnes[t]!.includes(c)) : ['toute la table'];
      if (retirees.length > 0) {
        ecarts[t] = { retirees };
        continue;
      }
      const perdues = manquantes(projeter(lignes.filter((l) => !REFAITES[t]?.(l)), colonnes), projeter(apres.lignes[t]!, colonnes));
      const ajoutees = AJOUTS_ADMIS.has(t) || REFAITES[t] ? 0 : apres.lignes[t]!.length - lignes.length;
      if (perdues.length > 0 || ajoutees !== 0) ecarts[t] = { perdues, ajoutees };
    }
    expect(ecarts, 'lignes perdues, changées ou ajoutées par la mise à jour').toEqual({});

    const second = poste('un');
    await second.call('workspace.open', { directory, password: mdp });
    const copie = join(env.root, 'copie.posbackup');
    await second.call('backup.create', { destination: copie, password: 'essai-copie-courante' });
    second.dispose();
    const relu = lireTout(directory, mdp);
    const neuf = join(env.root, 'restaure');
    const autre = poste('deux');
    await autre.call('backup.restore', { path: copie, directory: neuf, password: 'essai-copie-courante' });
    // La fiche de la personne porte l'heure de sa dernière ouverture ; la règle de conservation, celle de son dernier passage.
    const comparees = Object.entries(apres.lignes).filter(([t]) => t !== 'actors' && !REFAITES[t]);
    for (const [nom, base] of [['seconde ouverture', relu], ['sauvegarde restaurée', lireTout(neuf, mdp)]] as const) {
      const perdues = comparees.map(([t, lignes]) => [t, manquantes(projeter(lignes, apres.colonnes[t]!), projeter(base.lignes[t]!, apres.colonnes[t]!))] as const).filter(([, l]) => l.length > 0);
      expect(Object.fromEntries(perdues), nom).toEqual({});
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
