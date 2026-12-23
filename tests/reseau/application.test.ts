/**
 * L'application servie comme en vrai (file des opérations, fichiers choisis, programme des dossiers partagés à part) sur un partage qui se
 * coupe : `docs/conception/DOSSIER_PARTAGE_ACCES.md`. Pendant chaque coupure, un autre écran est demandé sans arrêt : il ne doit pas attendre.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { attendre, dire, dossierEssai, dossierLocal, LIEUX, noter, Poste, programmePartage, relais, retablir, WINDOWS, type Reponse } from './montage';

const NOTE = join(CORPUS_DIR, 'texte', 'note.odt');
const PLAFOND = 120_000;
const COUPURES = [['franche', 'ferme'], ['muette', 'muet']] as const;
let programme: string;
let local: ReturnType<typeof dossierLocal>;
let p: Poste;
beforeAll(() => void (programme = programmePartage()));
beforeEach(async () => {
  await retablir();
  local = dossierLocal();
  p = await Poste.ouvrir();
});
afterEach(async () => {
  p.arreter();
  await relais('ouvert');
  await attendre(500);
  local.retirer();
});

const ecran = (methode: string, params?: Record<string, unknown>): Promise<any> => p.faire('ecran', { methode, params });
const demander = (methode: string, params?: Record<string, unknown>) => p.demander('ecran', { methode, params }, PLAFOND);

/** Un projet, un modèle publié, et l'accès aux dossiers du partage. */
async function preparer(): Promise<{ projectId: string; templateId: string; versionId: string; itemId: string }> {
  const { racine } = await p.faire('servir', { programme, choisis: [LIEUX.relaye, local.chemin, CORPUS_DIR] });
  expect(racine).toBeTruthy();
  await ecran('methods.importDefinition', { definition: noteMethod() });
  const projectId = (await ecran('projects.create', { name: 'École', code: 'ECO', methodKey: NOTE_METHOD_KEY })).id;
  const t = await ecran('documents.importTemplate', { sourcePath: NOTE, name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await ecran('documents.setBindings', { versionId: t.versions[0].id, bindings: NOTE_BINDINGS });
  await ecran('documents.publishTemplateVersion', { versionId: t.versions[0].id });
  const itemId = (await ecran('items.create', { projectId, typeKey: 'action', title: 'Choisir le lieu' })).id;
  return { projectId, templateId: t.id, versionId: t.versions[0].id, itemId };
}

/** Mène `geste` partage coupé, et demande la liste des projets toutes les 200 ms pendant ce temps : la plus longue attente. */
async function pendantLaCoupure(commande: 'ferme' | 'muet', geste: () => Promise<Reponse>): Promise<{ reponse: Reponse; attente: number }> {
  await relais(commande);
  let fini = false;
  const encours = geste().finally(() => (fini = true));
  let attente = 0;
  do {
    attente = Math.max(attente, (await demander('projects.list')).ms);
    await attendre(200);
  } while (!fini);
  return { reponse: await encours, attente };
}
/** Partage rétabli, et plus dit « injoignable » : ce constat est gardé quelques secondes. */
async function revenu(): Promise<void> {
  await retablir();
  await attendre(6_000);
}
const fichiers = (dossier: string) => readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(dossier, join(e.parentPath, e.name))).sort();

/** Au retour du partage, le règlement du carnet est automatique : attend que le dossier et la base disent la même chose. */
async function remisEnOrdre(serveur: string, attendus: () => Promise<string[]>): Promise<string[]> {
  for (let essai = 0; ; essai++) {
    const connus = await attendus();
    const trop = fichiers(serveur).filter((f) => !connus.some((c) => f.endsWith(c)));
    if (trop.length === 0 || essai === 40) return trop;
    await attendre(1_000);
  }
}

it('ce qui fait reconnaître un dossier : stable après des écritures et une coupure', async () => {
  const d = dossierEssai('repere');
  const lieux = [['partage', d.relaye], ...(process.env.POS_RESEAU_SANS_DATE ? [['Samba sans « store dos attributes »', join(process.env.POS_RESEAU_SANS_DATE, relative(LIEUX.serveur, d.serveur))]] : [])] as [string, string][];
  for (const [nom, dossier] of lieux) {
    const avant = await p.faire('repere', { dossier });
    for (let i = 0; i < 3; i++) {
      await attendre(1_200);
      writeFileSync(join(d.serveur, `ajout-${nom.length}-${i}.txt`), 'x');
      await p.demander('ecrire', { cible: join(dossier, `depuis-${nom.length}-${i}.bin`), lettre: 'A', taille: 1000 });
    }
    if (dossier === d.relaye) {
      await relais('ferme');
      await attendre(3_000);
      await retablir();
    }
    // Windows garde un relevé quelques secondes.
    await attendre(11_000);
    const neuf = await Poste.ouvrir();
    const apres = await neuf.faire('repere', { dossier });
    neuf.arreter();
    const bouge = (k: string) => (avant[k] === apres[k] ? 'pareil' : `${avant[k]} puis ${apres[k]}`);
    noter(`Repère d’un dossier (${nom}) après des écritures`, 'numéros du disque et du dossier pareils', `disque : ${bouge('dev')} ; dossier : ${bouge('ino')} ; date de création : ${bouge('birthtimeNs')} ; relevé : ${avant.dev}/${avant.ino}`, avant.ino === apres.ino && avant.ino !== '0' && (!WINDOWS || (avant.dev === apres.dev && avant.dev !== '0')));
  }
});

describe('dossier des documents sur le partage', () => {
  it.each(COUPURES)('coupure %s : produire, importer et exporter, puis retour', async (nom, commande) => {
    const d = dossierEssai('documents');
    const { projectId, templateId, versionId } = await preparer();
    await ecran('documents.setFolder', { folderPath: d.relaye });
    const avant = (await ecran('documents.generate', { projectId, templateId, title: 'Avant' })).document;
    const choisi = join(d.relaye, 'recu.odt');
    writeFileSync(join(d.serveur, 'recu.odt'), readFileSync(NOTE));
    const gestes: [string, () => Promise<Reponse>][] = [
      ['produire un document', () => demander('documents.generate', { projectId, templateId, title: 'Pendant' })],
      ['enregistrer une version', () => demander('documents.importVersion', { documentId: avant.item.id, sourcePath: NOTE, note: 'V2' })],
      ['importer un fichier choisi là', () => demander('documents.importFile', { projectId, typeKey: 'note', title: 'Reçu', sourcePath: choisi })],
      ['exporter là', () => demander('documents.exportTemplateFile', { versionId, targetPath: join(d.relaye, 'export.odt') })],
    ];
    for (const [quoi, geste] of gestes) {
      const { reponse, attente } = await pendantLaCoupure(commande, geste);
      noter(`Coupure ${nom} : ${quoi}`, 'refusé et dit', dire(reponse), !reponse.ok && reponse.code !== 'SANS_REPONSE');
      noter(`Coupure ${nom} : un autre écran pendant « ${quoi} »`, 'moins de 1 s', `${attente} ms au plus`, attente < 1000);
      await revenu();
    }
    const connus = async () => {
      const noms = ['recu.odt', '.odt.txt'];
      for (const doc of (await ecran('documents.list', { projectId })) as { item: { id: string } }[]) {
        const detail = await ecran('documents.get', { documentId: doc.item.id });
        noms.push(...detail.versions.map((v: { absolutePath: string }) => relative(d.relaye, v.absolutePath)), ...(detail.workingPath ? [relative(d.relaye, detail.workingPath)] : []));
      }
      return noms;
    };
    const trop = (await remisEnOrdre(d.serveur, connus)).filter((f) => !f.startsWith('modeles'));
    const versions = (await ecran('documents.get', { documentId: avant.item.id })) as { versions: { intact: boolean }[]; workingCopy: string };
    noter(`Partage rétabli après une coupure ${nom} : le dossier et l’application`, 'disent la même chose', `fichiers en trop : ${trop.join(', ') || 'aucun'} ; copie de travail : ${versions.workingCopy}`, trop.length === 0 && versions.workingCopy === 'unchanged');
    expect(versions.versions.every((v) => v.intact)).toBe(true);
    const apres = await demander('documents.generate', { projectId, templateId, title: 'Après' });
    noter(`Partage rétabli après une coupure ${nom} : produire un document`, 'réussi sans relancer', dire(apres), apres.ok);
    expect(apres.ok).toBe(true);
  });

  // La coupure tombe pendant l'enregistrement lui-même, à un moment différent à chaque fois.
  it.each([15, 45, 75, 120])('coupure muette %i ms après le début d’un enregistrement', async (delai) => {
    const d = dossierEssai('serie');
    const { projectId, templateId } = await preparer();
    await ecran('documents.setFolder', { folderPath: d.relaye });
    for (let i = 1; i <= 3; i++) await ecran('documents.generate', { projectId, templateId, title: `Série ${i}` });
    const coupe = demander('documents.generate', { projectId, templateId, title: 'Coupé' });
    await attendre(delai);
    await relais('muet');
    const fin = await coupe;
    const dits = fin.ok ? 4 : 3;
    await revenu();
    const connus = async () => ((await ecran('documents.list', { projectId })) as { item: { ref: string } }[]).map((doc) => doc.item.ref);
    const refs = await connus();
    const jusquA = Date.now() + 40_000;
    const dansDossier = () => readdirSync(d.serveur, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== 'modeles').length;
    while (dansDossier() !== dits && Date.now() < jusquA) await attendre(1_000);
    const restes = fichiers(d.serveur).filter((f) => f.endsWith('.project-os-tmp'));
    noter(`Coupure muette ${delai} ms après le début d’un enregistrement`, 'le dossier et l’application disent la même chose', `${dire(fin)} ; ${refs.length} documents dans l’application, ${dansDossier()} dans le dossier ; restes : ${restes.join(', ') || 'aucun'}`, refs.length === dits && dansDossier() === dits && restes.length === 0);
    expect(refs.length).toBe(dits);
    const apres = await demander('documents.generate', { projectId, templateId, title: 'Après' });
    expect(apres.ok, dire(apres)).toBe(true);
  });
});

describe('projet rangé dans son dossier, sur le partage', () => {
  it('documents, pièce jointe, copie complète, coupure muette, sauvegarde de l’ensemble', async () => {
    const d = dossierEssai('projet');
    const { projectId, templateId, itemId } = await preparer();
    const range = await demander('projectfolder.move', { projectId, folderPath: d.relaye });
    noter('Ranger un projet dans son dossier', 'réussi', dire(range), range.ok);
    expect(range.ok).toBe(true);
    await ecran('documents.generate', { projectId, templateId, title: 'Avant' });
    const recu = join(local.chemin, 'devis.pdf');
    writeFileSync(recu, '%PDF-1.4\n%%EOF');
    const piece = (await ecran('cardfile.add', { itemId, sourcePath: recu })).files.at(-1);
    const ouvre = await demander('documents.prepareFileOpen', { path: piece.absolutePath });
    noter('Ouvrir une pièce reçue : marque « venu d’Internet »', WINDOWS ? 'posée' : 'sans objet hors Windows', `${dire(ouvre)} ; ${JSON.stringify(ouvre.valeur ?? null)}`, WINDOWS ? ouvre.ok && ouvre.valeur.protectedView === true : 'mesure');
    const copie = await demander('projectcopy.update', { projectId });
    noter('Copie complète du projet dans son dossier', 'déposée et relue', `${dire(copie)} ; ${copie.valeur?.status}`, copie.ok && copie.valeur.status === 'upToDate');
    expect(copie.ok && copie.valeur.status === 'upToDate').toBe(true);

    await ecran('items.create', { projectId, typeKey: 'action', title: 'Nouvelle action' });
    const coupee = await pendantLaCoupure('muet', () => demander('projectcopy.update', { projectId }));
    noter('Coupure muette : mettre à jour la copie', 'jamais dite à jour', `${dire(coupee.reponse)} ; ${coupee.reponse.valeur?.status} ; ${coupee.reponse.valeur?.waiting?.message ?? ''}`, !coupee.reponse.ok || coupee.reponse.valeur.status !== 'upToDate');
    noter('Coupure muette : un autre écran pendant la copie', 'moins de 1 s', `${coupee.attente} ms au plus`, coupee.attente < 1000);
    await revenu();
    const jointe = await pendantLaCoupure('muet', () => demander('cardfile.add', { itemId, sourcePath: recu }));
    noter('Coupure muette : ajouter une pièce jointe', 'refusé et dit', dire(jointe.reponse), !jointe.reponse.ok && jointe.reponse.code !== 'SANS_REPONSE');
    noter('Coupure muette : un autre écran pendant l’ajout', 'moins de 1 s', `${jointe.attente} ms au plus`, jointe.attente < 1000);
    await revenu();
    let refaite = await demander('projectcopy.update', { projectId });
    for (let i = 0; i < 20 && !(refaite.ok && refaite.valeur.status === 'upToDate'); i++) {
      await attendre(2_000);
      refaite = await demander('projectcopy.update', { projectId });
    }
    const restes = fichiers(d.serveur).filter((f) => f.endsWith('.project-os-tmp'));
    noter('Partage rétabli : la copie du projet', 'à jour, sans reste', `${dire(refaite)} ; ${refaite.valeur?.status} ; restes : ${restes.join(', ') || 'aucun'}`, refaite.ok && refaite.valeur.status === 'upToDate' && restes.length === 0);
    expect(refaite.ok && refaite.valeur.status === 'upToDate').toBe(true);

    const secret = `essai-${crypto.randomUUID()}`;
    const destination = join(d.relaye, '..', `${relative(LIEUX.serveur, d.serveur)}.posbackup`);
    // Le premier lancement du programme, puis un second : l'écran des sauvegardes ne doit pas le prendre pour un silence.
    const lancements = [await p.demander('lancement', { nom: 'essai 1' }), await p.demander('lancement', { nom: 'essai 2' })];
    noter('Lancer le programme des dossiers partagés', 'moins de 3 s', lancements.map(dire).join(' ; '), lancements.every((r) => r.ok && r.ms < 3_000));
    // Où passe le temps de la première sauvegarde.
    const etapes = new Map<string, number>();
    let enCours = true;
    const suivi = (async () => {
      while (enCours) {
        const phase = (await demander('backup.progress')).valeur?.phase ?? 'avant ou après';
        etapes.set(phase, (etapes.get(phase) ?? 0) + 100);
        await attendre(100);
      }
    })();
    const sauvee = await demander('backup.create', { destination, password: secret });
    enCours = false;
    await suivi;
    noter('Étapes de cette première sauvegarde', 'mesure', [...etapes].map(([e, ms]) => `${e} : ${ms} ms environ`).join(' ; '), 'mesure');
    const relue = await demander('backup.inspect', { path: destination, password: secret });
    noter('Sauvegarde de l’ensemble sur le partage, projet rangé dans son dossier', 'réussie et relue', `créée : ${dire(sauvee)} ; relue : ${dire(relue)}`, sauvee.ok && relue.ok);
    expect(sauvee.ok && relue.ok).toBe(true);
    // Partage muet dès le début, puis pendant l'envoi : la sauvegarde précédente, sous le même nom, reste celle qu'on relit.
    const surLeServeur = join(LIEUX.serveur, relative(join(d.relaye, '..'), destination));
    const empreinte = () => createHash('sha256').update(readFileSync(surLeServeur)).digest('hex');
    const avant = empreinte();
    const gestes: [string, () => Promise<Reponse>][] = [
      ['sauvegarder vers le partage', () => demander('backup.create', { destination, password: secret })],
      ['contrôler une sauvegarde du partage', () => demander('backup.inspect', { path: destination, password: secret })],
      ['restaurer depuis le partage', () => demander('backup.restore', { path: destination, password: secret, directory: join(local.chemin, `restaure-${crypto.randomUUID()}`) })],
    ];
    // Contrôlée il y a moins de dix minutes, elle serait relue depuis le poste : sa date change, elle est donc à relire sur le partage.
    for (const [i, [quoi, geste]] of gestes.entries()) {
      utimesSync(surLeServeur, new Date(), new Date(Date.now() - (i + 1) * 60_000));
      // Choisi dans une fenêtre pendant que le partage répondait.
      await p.faire('choisir', { path: destination, access: quoi.startsWith('sauvegarder') ? 'write' : 'read' });
      const { reponse, attente } = await pendantLaCoupure('muet', geste);
      noter(`Coupure muette : ${quoi}`, 'refusé, et le silence est dit', dire(reponse), !reponse.ok && (reponse.message ?? '').includes('ne répond plus'));
      noter(`Coupure muette : un autre écran pendant « ${quoi} »`, 'moins de 1 s', `${attente} ms au plus`, attente < 1000);
      await revenu();
      expect(empreinte(), quoi).toBe(avant);
    }
    const envoi = demander('backup.create', { destination, password: secret });
    const jusquA = Date.now() + 60_000;
    let commence = false;
    let fini = false;
    void envoi.finally(() => (fini = true));
    while (!commence && !fini && Date.now() < jusquA) {
      commence = fichiers(join(surLeServeur, '..')).some((f) => f.endsWith('.project-os-tmp'));
      await attendre(2);
    }
    await relais('muet');
    const coupeEnvoi = await envoi;
    await revenu();
    const encore = await demander('backup.inspect', { path: destination, password: secret });
    noter('Coupure muette pendant l’envoi d’une sauvegarde', 'la précédente ou la nouvelle, entière', `envoi ${commence ? 'commencé' : 'non vu'} : ${dire(coupeEnvoi)} ; ${empreinte() === avant ? 'précédente' : 'nouvelle'} relue : ${dire(encore)}`, encore.ok);
    expect(encore.ok, dire(encore)).toBe(true);
    const nouvelle = await demander('backup.create', { destination, password: secret });
    const nouvelleRelue = await demander('backup.inspect', { path: destination, password: secret });
    const restesSauvegarde = () => fichiers(join(surLeServeur, '..')).filter((f) => f.endsWith('.project-os-tmp'));
    for (let i = 0; i < 20 && restesSauvegarde().length > 0; i++) await attendre(1_000);
    noter('Partage rétabli : sauvegarder de nouveau', 'réussi et relu, sans reste', `${dire(nouvelle)} ; relue : ${dire(nouvelleRelue)} ; restes : ${restesSauvegarde().join(', ') || 'aucun'}`, nouvelle.ok && nouvelleRelue.ok && restesSauvegarde().length === 0);
    expect(nouvelle.ok && nouvelleRelue.ok).toBe(true);
    const ramene = await demander('projectfolder.bringBack', { projectId });
    noter('Ramener le projet dans l’Espace de travail', 'réussi', dire(ramene), ramene.ok);
    expect(ramene.ok).toBe(true);
    expect(existsSync(join(d.serveur, 'projet-project-os.json'))).toBe(false);
  });
});
