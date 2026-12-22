/** L'application entière (partie locale) sur un vrai partage : dossier des documents, sauvegarde, Espace de travail sur le partage. */
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { attendre, dire, dossierEssai, dossierLocal, noter, Poste, relais, retablir } from './montage';

const PW = 'essai-chiffrement';
const PWS = 'mot-de-passe-de-test';
const Mo = 1024 * 1024;
const PLAFOND = 240_000;
let local: ReturnType<typeof dossierLocal>;
let postes: Poste[];

beforeEach(async () => {
  await retablir();
  local = dossierLocal();
  postes = [];
});
afterEach(async () => {
  for (const p of postes) p.arreter();
  await relais('ouvert');
  await attendre(500);
  local.retirer();
});

async function appli(nom: string): Promise<Poste> {
  const p = await Poste.ouvrir();
  postes.push(p);
  await p.faire('lancerAppli', { nom, reglages: join(local.chemin, `reglages-${nom}`), espaces: join(local.chemin, 'espaces') });
  return p;
}

async function preparerDocuments(p: Poste, directory: string): Promise<{ projectId: string; templateId: string }> {
  await p.appeler('workspace.create', { directory, name: 'Essai', password: PW, rememberOnStation: true });
  await p.appeler('methods.importDefinition', { definition: noteMethod() });
  const projectId = (await p.appeler('projects.create', { name: 'P', code: 'P', methodKey: NOTE_METHOD_KEY })).id;
  const t = await p.appeler('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await p.appeler('documents.setBindings', { versionId: t.versions[0].id, bindings: NOTE_BINDINGS });
  await p.appeler('documents.publishTemplateVersion', { versionId: t.versions[0].id });
  return { projectId, templateId: t.id };
}

describe('dossier des documents sur le partage (D-33)', () => {
  it.each([['franche', 'ferme'], ['muette', 'muet']] as const)('réglage, document, coupure %s, retour', async (nom, commande) => {
    const p = await appli('paul');
    const { projectId, templateId } = await preparerDocuments(p, join(local.chemin, 'ws'));
    const d = dossierEssai('documents');
    const regle = await p.demander('appeler', { methode: 'documents.setFolder', params: { folderPath: d.relaye } });
    const doc = await p.demander('appeler', { methode: 'documents.generate', params: { projectId, templateId, title: 'Avant' } });
    noter('Dossier des documents réglé sur le partage, document généré', 'réussi', `réglage : ${dire(regle)} ; document : ${dire(doc)}`, regle.ok && doc.ok);
    expect(doc.ok).toBe(true);

    await relais(commande);
    const pendant = p.demander('appeler', { methode: 'documents.generate', params: { projectId, templateId, title: 'Pendant' } }, PLAFOND);
    await attendre(50);
    // Un geste sans rapport avec le partage, demandé juste après : il attend tant que l'application est bloquée.
    const autre = await p.demander('appeler', { methode: 'projects.list' }, PLAFOND);
    const refus = await pendant;
    noter(`Coupure ${nom} : générer un document`, 'refusé en disant « injoignable »', dire(refus), !refus.ok && /injoignable/.test(refus.message ?? ''));
    noter(`Coupure ${nom} : lire la liste des projets en même temps`, 'immédiat (moins de 1 s)', `${autre.fin - (refus.fin - refus.ms)} ms d’attente`, autre.ok && autre.fin - (refus.fin - refus.ms) < 1000);
    await retablir();
    await attendre(11_000); // un refus récent est gardé 10 s en mémoire par le produit
    const apres = await p.demander('appeler', { methode: 'documents.generate', params: { projectId, templateId, title: 'Après' } }, PLAFOND);
    noter(`Partage rétabli après une coupure ${nom} : générer un document`, 'réussi sans relancer l’application', dire(apres), apres.ok);
    if (apres.ok) expect((await p.appeler('documents.get', { documentId: doc.valeur.document.item.id })).versions[0].intact).toBe(true);
  });
});

describe('sauvegarde vers le partage', () => {
  it('sauvegarde, contrôle, restauration ; puis coupure pendant une sauvegarde', async () => {
    const p = await appli('paul');
    const ws = join(local.chemin, 'ws');
    await p.appeler('workspace.create', { directory: ws, name: 'Essai', password: PW, rememberOnStation: true });
    await p.appeler('projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    mkdirSync(join(ws, 'files', 'demo'), { recursive: true });
    for (let i = 0; i < 20; i++) writeFileSync(join(ws, 'files', 'demo', `piece-${i}.bin`), randomBytes(8 * Mo));
    const d = dossierEssai('sauvegarde');
    const destination = join(d.relaye, 'espace.posbackup');
    const cree = await p.demander('appeler', { methode: 'backup.create', params: { destination, password: PWS } });
    const relu = await p.demander('appeler', { methode: 'backup.inspect', params: { path: destination, password: PWS } });
    const rendu = await p.demander('appeler', { methode: 'backup.restore', params: { path: destination, password: PWS, directory: join(local.chemin, 'rendu') } });
    noter('Sauvegarde de 160 Mo sur le partage, relue puis restaurée', 'réussi', `créée : ${dire(cree)} ; contrôlée : ${dire(relu)} ; restaurée : ${dire(rendu)}`, cree.ok && relu.ok && rendu.ok);
    expect(cree.ok && relu.ok && rendu.ok).toBe(true);

    const avant = readdirSync(d.serveur);
    const seconde = p.demander('appeler', { methode: 'backup.create', params: { destination: join(d.relaye, 'seconde.posbackup'), password: PWS } }, PLAFOND);
    const fin = Date.now() + 60_000;
    while (readdirSync(d.serveur).length === avant.length && Date.now() < fin) await attendre(2);
    await attendre(100);
    await relais('ferme');
    const r = await seconde;
    noter('Coupure franche pendant une sauvegarde', 'échec dit, aucun fichier sous le nom final', `${dire(r)} ; dossier : ${readdirSync(d.serveur).join(', ')}`, !r.ok && !readdirSync(d.serveur).includes('seconde.posbackup'));
    expect(readdirSync(d.serveur)).not.toContain('seconde.posbackup');
    await retablir();
    const intacte = await p.demander('appeler', { methode: 'backup.inspect', params: { path: destination, password: PWS } });
    const refaite = await p.demander('appeler', { methode: 'backup.create', params: { destination: join(d.relaye, 'seconde.posbackup'), password: PWS } });
    noter('Partage rétabli : première sauvegarde, puis nouvelle sauvegarde', 'intacte ; réussie, sans reste', `première : ${dire(intacte)} ; nouvelle : ${dire(refaite)} ; dossier : ${readdirSync(d.serveur).join(', ')}`, intacte.ok && refaite.ok && readdirSync(d.serveur).length === 2);
    expect(intacte.ok).toBe(true);
    p.arreter();
    const q = await appli('paul');
    const rouvert = await q.demander('appeler', { methode: 'workspace.open', params: { directory: ws, password: PW } });
    const troisieme = await q.demander('appeler', { methode: 'backup.create', params: { destination: join(d.relaye, 'troisieme.posbackup'), password: PWS } });
    noter('Sauvegarder encore, application relancée', 'réussi, le reste de la coupure est retiré', `ouvert : ${dire(rouvert)} ; ${dire(troisieme)} ; dossier : ${readdirSync(d.serveur).join(', ')}`, troisieme.ok && readdirSync(d.serveur).length === 3);
  });
});

describe('Espace de travail posé sur le partage (signalé, jamais conseillé)', () => {
  it('création, signalement, second poste, coupure pendant la saisie', async () => {
    const p = await appli('paul');
    const d = dossierEssai('espace');
    const directory = join(d.relaye, 'ws');
    const cree = await p.demander('appeler', { methode: 'workspace.create', params: { directory, name: 'Réseau', password: PW, rememberOnStation: true } });
    noter('Créer l’Espace de travail sur le partage', 'réussi, « dossier réseau » signalé', `${dire(cree)} ; signalé : ${cree.valeur?.networkShare}`, cree.ok && cree.valeur?.networkShare === true);
    expect(cree.ok).toBe(true);
    for (const [adresse, dossier] of [['adresse réseau', d.a], ['lecteur associé', d.relaye]] as const) {
      const vu = await p.faire('reseau', { dossier });
      noter(`Reconnaître un dossier réseau (${adresse})`, 'reconnu', String(vu), vu === true);
    }
    const marie = await appli('marie');
    const second = await marie.demander('appeler', { methode: 'workspace.open', params: { directory: join(d.b, 'ws'), password: PW } });
    noter('L’ouvrir depuis un second poste pendant que le premier l’utilise', 'refusé', dire(second), !second.ok && second.code === 'WORKSPACE_LOCKED');
    expect(second.ok).toBe(false);

    const projet = await p.appeler('projects.create', { name: 'Intranet', methodKey: 'builtin.simple' });
    const saisie = p.demander('saisirSansArret', { projectId: projet.id, duree: 20_000 }, PLAFOND);
    await attendre(5000);
    await relais('ferme');
    const r = await saisie;
    noter('Coupure franche pendant la saisie', 'une erreur dite, aucune fausse réussite', r.ok ? `${r.valeur.dits} éléments dits enregistrés, puis ${r.valeur.erreur}` : dire(r), r.ok && r.valeur.erreur !== null);
    p.arreter();
    await retablir();
    const q = await appli('paul');
    let ouvert = await q.demander('appeler', { methode: 'workspace.open', params: { directory, password: PW } });
    if (ouvert.code === 'WORKSPACE_LOCKED') ouvert = await q.demander('appeler', { methode: 'workspace.open', params: { directory, password: PW, takeOverLock: { host: ouvert.details.host, since: ouvert.details.since } } });
    const presents = ouvert.ok ? ((await q.appeler('items.list', { projectId: projet.id })) as unknown[]).length : -1;
    noter('Rouvrir l’Espace de travail après la coupure', 'ouvert, tout ce qui était dit enregistré est là', `${dire(ouvert)} ; ${presents} éléments pour ${r.valeur?.dits} dits enregistrés`, ouvert.ok && presents >= (r.valeur?.dits ?? 0));
    expect(ouvert.ok).toBe(true);
    expect(presents).toBeGreaterThanOrEqual(r.valeur.dits);
  });
});
