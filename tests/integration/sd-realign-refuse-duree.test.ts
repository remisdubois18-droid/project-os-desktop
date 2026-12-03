/**
 * Étude SD-REALIGNEMENT-REFUSE, point 3 (zone synchronisation, passage CH-298 ; UC-42, UC-08) : **combien de temps** un
 * poste dont le réalignement est refusé « version plus récente » garde-t-il la copie des projets retirés, et que reste-t-il
 * après sa mise à jour ? Mesures seulement : aucun code produit n'est changé, chaque attente **passe** et décrit l'état
 * réel à la tête `e36436bbf` ; le commentaire de chaque mesure dit si l'état est voulu.
 *
 * Un seul monde, parcouru dans l'ordre : (a) deux cycles de plus ; (b) poste fermé puis rouvert, même logiciel d'avant ;
 * (c) poste mis à jour (rouvert avec la migration témoin), cycle suivant. Montage : `sd-realign-refuse-monde.ts`.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { aLaMigration2, appel, etat, LUNDI, MESSAGE_REFUS, monde, NOTE_TEMPS, posteO, retirerBetaEtGamma, type Monde, type PosteO } from './sd-realign-refuse-monde';

let m: Monde;
let P: PosteO;
let o: BackendApp;
const TITRE_NON_ENVOYE = 'Titre Zircon non envoyé';
/** Bilan d'un cycle de la fenêtre où rien n'est à envoyer ni à recevoir : mot pour mot, à chaque cycle. */
const BILAN_DE_LA_FENETRE = `0 opération envoyée, 0 refusée par le point, 0 reçue et appliquée, 1 fichier joint non déposé : le compte « Noor » n’écrit pas dans ce projet au point ; aucune écriture en attente ne les porte (nouvel essai de dépôt à chaque synchronisation), ${MESSAGE_REFUS}, portée de la copie différente de celle que le compte lit au point : réalignement de la copie requis.`;
const REFUS_REUNIONS =
  'Opération refusée : le compte « Noor » n’a pas la permission « Lister les réunions » sur le projet « (projet non visible) » — accordée seulement sur le projet « Alpha ». Demandez-la à une personne qui gère les droits de l’espace.';

beforeAll(async () => {
  m = await monde();
  P = await posteO(m);
  o = P.o;
  await retirerBetaEtGamma(m);
  await o.call('items.update', { id: P.element.id, rev: P.element.rev, title: TITRE_NON_ENVOYE });
  const premier = await o.call('sync.syncNow');
  if (premier.realigned !== false || !premier.message.includes(MESSAGE_REFUS)) throw new Error(`Montage : premier cycle inattendu (${premier.message})`);
}, 120_000);
afterAll(async () => {
  await m?.fermer();
});

const noms = (b: BackendApp): string[] => b.requireSession().db.all<{ name: string }>('SELECT name FROM projects ORDER BY name').map((r) => r.name);
const interrompus = (b: BackendApp): number => b.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE method = 'sync.syncNow' AND state = 'interrupted' AND reason = 'stopped'`)!.n;
function fichiersDe(racine: string, dossier = racine, out: { rel: string; octets: number }[] = []): { rel: string; octets: number }[] {
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    const s = statSync(chemin);
    if (s.isDirectory()) fichiersDe(racine, chemin, out);
    else out.push({ rel: chemin.slice(racine.length + 1).split('\\').join('/'), octets: s.size });
  }
  return out.sort((a, b) => (a.rel < b.rel ? -1 : 1));
}
/** Fichiers de l'espace hors base, verrou et fiche de l'espace. */
const fichiersGeres = (): string[] => fichiersDe(P.dir).map((f) => f.rel).filter((rel) => rel.startsWith('files/'));

describe('SD-REALIGNEMENT-REFUSE, point 3 (a) : deux cycles de plus', () => {
  it('chaque cycle retente, retélécharge la copie réduite entière, ferme puis rouvre l’espace, et rend le même message', async () => {
    const tailles: number[] = [];
    for (let cycle = 0; cycle < 2; cycle++) {
      const depart = m.requetes().length;
      const avant = interrompus(o);
      // Pendant le cycle, un autre appel de l'API de O (liste des projets), répété : que devient-il quand l'espace est fermé ?
      const vus = new Set<string>();
      let fini = false;
      const enCours = o.call('sync.syncNow').finally(() => {
        fini = true;
      });
      while (!fini) {
        const r = await appel(o, 'projects.list');
        vus.add(r.servi ? `servi : ${(r.resultat as { name: string }[]).map((x) => x.name).join(', ')}` : `refusé : ${r.code} — ${r.message}`);
        await new Promise((suite) => setImmediate(suite));
      }
      const bilan = await enCours;
      // Même bilan, mot pour mot, à chaque cycle : le refus est durable (jusqu'à la mise à jour du logiciel du poste).
      expect(bilan).toMatchObject({ ok: true, realigned: false, needsRealign: true, sent: 0, refused: 0, received: 0 });
      expect(bilan.message).toBe(BILAN_DE_LA_FENETRE);
      expect(etat(o, 'needs_realign')).toBe('1');
      expect(noms(o)).toEqual(['Alpha', 'Beta', 'Gamma']);
      // Requêtes du cycle au point : la copie réduite est **retéléchargée entière** à chaque tentative (aucun contrôle de
      // version avant le téléchargement), et le fichier joint de Beta est de nouveau proposé au point, qui le refuse.
      const requetes = m.requetes().slice(depart);
      expect(requetes.map((r) => `${r.method} ${r.url.split('?')[0]!.replace(P.document.sha256, '<empreinte>')} ${r.status}`)).toEqual([
        'GET /v1/health 200',
        'HEAD /v1/contents/<empreinte> 404',
        'PUT /v1/contents/<empreinte> 403',
        'GET /v1/ops 200',
        'GET /v1/snapshot 200',
      ]);
      tailles.push(requetes.at(-1)!.octets);
      // Pendant la tentative l'espace est **fermé** : l'appel concurrent est refusé « Aucun espace de travail n'est ouvert. »,
      // puis servi de nouveau (Alpha seul) une fois l'espace rouvert. État réel, non voulu par une décision : un écran ouvert
      // sur l'espace reçoit ce refus à chaque clic sur « Synchroniser » tant que le poste n'est pas à jour.
      expect([...vus].sort()).toEqual(['refusé : WORKSPACE_NOT_OPEN — Aucun espace de travail n’est ouvert.', 'servi : Alpha']);
      // Chaque tentative laisse au journal du poste un appel `sync.syncNow` « interrompu » (l'espace a été fermé sous lui).
      expect(interrompus(o)).toBe(avant + 1);
    }
    // Taille mesurée de la copie réduite servie (Alpha seul, sans fichier) : quelques dizaines de kilooctets ici ; le
    // plafond du produit est d'un gibioctet (`sync/service.ts` l. 4334). Mesure relevée au journal.
    for (const t of tailles) {
      expect(t).toBeGreaterThan(20_000);
      expect(t).toBeLessThan(500_000);
    }
    // Le compte choisi reste Noor après chaque réouverture ; Beta reste refusé.
    expect(await appel(o, 'meetings.list', { projectId: m.beta })).toEqual({ servi: false, code: 'FORBIDDEN', message: REFUS_REUNIONS });
    // Le disque n'a pas bougé : fichier joint de Beta toujours là, aucune préparation laissée, aucune sauvegarde automatique.
    expect(fichiersGeres()).toEqual([`files/.contents/${P.document.sha256}`, `files/documents/${P.document.id}/DOC-1 Document Zircon de Beta.txt`, `files/documents/${P.document.id}/versions/v1-DOC-1 Document Zircon de Beta.txt`]);
    expect(readdirSync(join(P.dir, '..')).sort()).toEqual(['A', 'O']);
  }, 120_000);
});

describe('SD-REALIGNEMENT-REFUSE, point 3 (b) : poste fermé puis rouvert, même logiciel d’avant', () => {
  it('`needs_realign` gardé, Beta toujours refusé, même message au premier cycle', async () => {
    await o.call('workspace.close');
    o = await m.rouvrir('O', 'avant', P.dir);
    // Le compte choisi est retrouvé à la réouverture (réglage du poste) ; le signal est dans la base, il survit.
    expect((await o.call('access.status')).currentAccount).toMatchObject({ id: m.noor.id, name: 'Noor' });
    expect(etat(o, 'needs_realign')).toBe('1');
    expect(aLaMigration2(o)).toBe(false);
    expect(noms(o)).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(await appel(o, 'meetings.list', { projectId: m.beta })).toEqual({ servi: false, code: 'FORBIDDEN', message: REFUS_REUNIONS });
    expect(((await o.call('projects.list')) as { name: string }[]).map((x) => x.name)).toEqual(['Alpha']);
    // Rien ne se passe à l'ouverture : aucun cycle n'est automatique. Le premier cycle demandé rend le même bilan.
    const bilan = await o.call('sync.syncNow');
    expect(bilan).toMatchObject({ ok: true, realigned: false, needsRealign: true });
    expect(bilan.message).toBe(BILAN_DE_LA_FENETRE);
    // Un logiciel d'avant n'a aucune migration en attente : aucune sauvegarde automatique d'avant migration n'est écrite.
    expect(existsSync(join(P.dir, 'files', 'backup'))).toBe(false);
  }, 120_000);
});

describe('SD-REALIGNEMENT-REFUSE, point 3 (c) : poste mis à jour', () => {
  let sauvegarde = '';

  it('à l’ouverture par le logiciel à jour : la migration passe, une sauvegarde automatique est écrite, la copie garde encore Beta', async () => {
    await o.call('workspace.close');
    o = await m.rouvrir('O', 'a-jour', P.dir);
    expect(aLaMigration2(o)).toBe(true);
    // La mise à jour seule ne réaligne rien : il faut encore un cycle (un clic). La fenêtre dure donc jusqu'au **premier cycle
    // après** la mise à jour, pas jusqu'à la mise à jour.
    expect(etat(o, 'needs_realign')).toBe('1');
    expect(noms(o)).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(await appel(o, 'meetings.list', { projectId: m.beta })).toEqual({ servi: false, code: 'FORBIDDEN', message: REFUS_REUNIONS });
    // Sauvegarde automatique d'avant migration (`backup/index.ts` l. 126-180) : une archive de **toute** la copie, donc de
    // Beta et de Gamma, écrite dans `files/backup/auto/`.
    const auto = fichiersGeres().filter((rel) => rel.startsWith('files/backup/auto/'));
    expect(auto).toHaveLength(1);
    expect(auto[0]).toMatch(/^files\/backup\/auto\/avant-migration-.*\.posbackup$/);
    sauvegarde = join(P.dir, auto[0]!);
  }, 120_000);

  it('le cycle suivant réaligne : Beta et Gamma disparaissent de la base et du disque', async () => {
    const depart = m.requetes().length;
    const bilan = await o.call('sync.syncNow');
    expect(bilan).toMatchObject({ ok: true, realigned: true, recovered: 1 });
    expect(bilan.needsRealign).toBeUndefined();
    // Le bilan dit ce qui a été retiré et gardé ; il ne dit rien des saisies de temps retirées (mesure suivante).
    expect(bilan.message).toContain('réalignement effectué : copie remise à l’état du point n°6 (2 projets retirés, 0 ajouté)');
    expect(bilan.message).toContain('1 contenu du magasin non reporté (projet retiré de votre portée, ou portée non prouvée)');
    expect(bilan.message).toContain('1 élément de votre travail non retenu, gardé dans le dossier de récupération (accès au projet retiré ou écriture non acceptée)');
    expect(bilan.message).toContain('1 élément des sauvegardes automatiques du poste gardé');
    expect(bilan.message).not.toMatch(/temps/i);
    // Dernière tentative de dépôt du fichier joint (elle précède le réalignement dans le cycle).
    expect(m.requetes().slice(depart).map((r) => `${r.method} ${r.status}`)).toEqual(['GET 200', 'HEAD 404', 'PUT 403', 'GET 200', 'GET 200']);
    expect(etat(o, 'needs_realign')).toBeNull();
    // Base : plus aucune ligne de Beta ni de Gamma. État voulu.
    const db = o.requireSession().db;
    expect(noms(o)).toEqual(['Alpha']);
    expect(db.all('SELECT id FROM items')).toEqual([]);
    expect(db.all('SELECT document_id FROM document_versions')).toEqual([]);
    expect(db.all('SELECT meeting_id FROM meeting_details')).toEqual([]);
    // Disque : copie de travail, version rangée et contenu du magasin retirés ; il ne reste que la sauvegarde automatique.
    expect(existsSync(P.document.copieDeTravail)).toBe(false);
    expect(existsSync(P.document.version)).toBe(false);
    expect(existsSync(join(P.dir, 'files', '.contents', P.document.sha256))).toBe(false);
    expect(fichiersGeres()).toEqual([sauvegarde.slice(P.dir.length + 1).split('\\').join('/')]);
    // Aucune ancienne copie laissée à côté de l'espace.
    expect(readdirSync(join(P.dir, '..')).sort()).toEqual(['A', 'O']);
    // Le cycle d'après est propre : plus de dépôt tenté, plus de signal.
    const suivant = await o.call('sync.syncNow');
    expect(suivant.message).toBe('0 opération envoyée, 0 refusée par le point, 0 reçue et appliquée.');
    expect(suivant.realigned).toBeUndefined();
  }, 120_000);

  it('reste 1 — la sauvegarde automatique d’avant migration : gardée, chiffrée, elle contient Beta et Gamma (limite écrite Q-16)', async () => {
    // Reportée par le réalignement (`realign.ts` l. 734-750, « aucune purge automatique », R-14). Chiffrée par la clé d'espace
    // du coffre du poste : aucun texte de Beta en clair dans le fichier.
    expect(existsSync(sauvegarde)).toBe(true);
    const octets = readFileSync(sauvegarde);
    const entete = JSON.parse(octets.subarray(0, octets.indexOf(0x0a)).toString('utf8')) as { format: string; kind: string };
    expect(entete).toMatchObject({ format: 'project-os/encrypted', kind: 'posbackup' });
    // Contenu, lu par l'inspection de l'archive sous le compte **administrateur** (Camille, que le harnais laisse choisir sans
    // code sur ce poste : instrument de mesure, pas un geste de Noor) : les 3 projets, les 4 éléments et les 3 fichiers.
    await o.call('access.selectAccount', { accountId: m.camille.id });
    expect(await o.call('backup.inspect', { path: sauvegarde })).toMatchObject({ encrypted: true, reason: 'before-migration', valid: true, pendingMigrations: ['sdrr.0002_reglage'], summary: { projects: 3, items: 4, files: 3 } });
    expect(await o.call('backup.listAutomatic')).toMatchObject([{ encrypted: true, valid: true, pendingMigrations: ['sdrr.0002_reglage'] }]);
    await o.call('access.selectAccount', { accountId: m.noor.id });
    // Noor ne la liste pas (refus de la garde) et ne peut pas la restaurer (administration).
    expect(await appel(o, 'backup.listAutomatic')).toMatchObject({ servi: false, code: 'FORBIDDEN' });
    expect(await appel(o, 'backup.inspect', { path: sauvegarde })).toMatchObject({ servi: false, code: 'FORBIDDEN' });
  });

  it('reste 2 — les saisies de temps de O sur Gamma (tables propres au poste) : retirées sans copie ni phrase au bilan', async () => {
    const db = o.requireSession().db;
    // Fait nouveau : la saisie de O (2 j, une note), jamais envoyée au point, est **supprimée** par le réalignement (règle du
    // code : « lignes sans `project_id` ou des projets encore en portée », `realign.ts` l. 15 et 1088). Elle n'est pas versée
    // au dossier de récupération et le bilan n'en dit rien ; il n'en reste que la sauvegarde automatique chiffrée.
    expect(db.all('SELECT * FROM timesheets_entries')).toEqual([]);
    expect(await appel(o, 'timesheets.week', { projectId: m.gamma, weekOf: LUNDI })).toEqual({ servi: false, code: 'NOT_FOUND', message: 'Projet introuvable, ou que vous ne lisez pas.' });
    // La personne de la liste (sans projet) est reportée.
    expect(db.all<{ name: string }>('SELECT name FROM people').map((r) => r.name)).toEqual(['Noor']);
    // Il reste la ligne d'historique propre au poste de cette saisie : identifiant de Gamma, résumé fixe, ni jour ni quantité
    // ni note ; `history.list` ne la rend pas à Noor.
    const evenements = db.all<{ project_id: string; action: string; changes: string; data: string }>(`SELECT project_id, action, changes, data FROM events WHERE entity_kind = 'timesheet'`);
    expect(evenements).toEqual([{ project_id: m.gamma, action: 'timesheets.entries_set', changes: '[]', data: '{"summary":"Temps passés saisis (ses propres temps)"}' }]);
    expect(JSON.stringify(db.all('SELECT * FROM events'))).not.toContain(NOTE_TEMPS);
    expect(await appel(o, 'history.list', { projectId: m.gamma })).toMatchObject({ servi: false, code: 'FORBIDDEN' });
  });

  it('reste 3 — le dossier de récupération : le travail de O non accepté sur Beta, rendu à O seul (limite écrite D-SD-9 A)', async () => {
    const liste = await o.call('sync.recoveryList');
    // L'écriture hors ligne refusée par le point y est versée ; la liste ne nomme ni le projet ni l'objet (ils ne sont plus
    // dans la copie) mais porte leurs identifiants.
    expect(liste.items).toMatchObject([{ kind: 'operation', method: 'items.update', label: 'Modifier un objet', reason: 'refused', entityKind: 'item', entityId: P.element.id, originProjectId: m.beta, projectName: null, objectTitle: null, hasFile: false }]);
    // L'entrée ouverte rend le titre que O avait saisi : son propre travail, limite écrite (catalogue l. 139-142 et 892-895).
    const ouverte = await appel(o, 'sync.recoveryOpen', { id: liste.items[0]!.id });
    if (!ouverte.servi) throw new Error(`sync.recoveryOpen refusé (${ouverte.code})`);
    expect(ouverte.json).toContain(TITRE_NON_ENVOYE);
    expect(ouverte.json).not.toContain('Élément Zircon de Beta');
    // Le conflit ouvert pendant la fenêtre est retiré par le réalignement (« 1 conflit ou divergence de projet perdu retiré ») ;
    // le journal garde l'écriture refusée (méthode et message seulement).
    expect(await o.call('sync.conflicts')).toEqual([]);
    const journal = await o.call('sync.journal');
    expect(journal.entries.map((e) => [e.method, e.state])).toEqual([
      ['items.update', 'refused'],
      ['timesheets.set', 'local'],
      ['people.add', 'local'],
    ]);
    expect(JSON.stringify(journal)).not.toContain('Zircon');
  });
});
