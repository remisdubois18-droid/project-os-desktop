/**
 * Étude SD-REALIGNEMENT-REFUSE (zone synchronisation, passage CH-298 ; UC-42, UC-08) : un poste dont le réalignement est
 * refusé « version plus récente » garde la copie d'un projet retiré — ce qu'il sert pendant ce temps. Mesures seulement :
 * aucun code produit n'est changé, chaque attente **passe** et décrit l'état réel à la tête `e36436bbf` ; le commentaire de
 * chaque mesure dit si l'état est voulu.
 *
 * Montage : `sd-realign-refuse-monde.ts` (aides copiées de `equipe-droits-s0d6-monde.ts`, jamais importées). O est le poste
 * de Noor (rôle « Collaboration », attribué par projet), logiciel **d'avant** ; le point est mis à jour, puis les
 * attributions de Noor sur Beta et Gamma sont retirées. Beta (méthode `builtin.simple`) porte un élément, un document avec
 * un fichier joint et une réunion ; Gamma (méthode d'exemple à charge) porte un élément et une saisie de temps de O.
 *
 * Limite : le montage ne reproduit pas un vrai écart de version des droits (un poste d'avant décide avec les rôles
 * d'avant) ; les deux logiciels ne diffèrent que par la migration témoin `sdrr.0002_reglage`.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { newId } from '../../src/core/domain/ids';
import {
  aLaMigration2,
  appel,
  etat,
  LUNDI,
  MESSAGE_REFUS,
  monde,
  NOTE_TEMPS,
  OCTETS_JOINT,
  posteO,
  retirerBetaEtGamma,
  TITRE_DOCUMENT,
  TITRE_ELEMENT,
  TITRE_GAMMA,
  TITRE_REUNION,
  type Monde,
  type PosteO,
} from './sd-realign-refuse-monde';

let m: Monde;
let P: PosteO;
let o: BackendApp;
/** Bilan du cycle de O qui tire le retrait et tente le réalignement. */
let bilan: { ok: boolean; message: string; sent: number; refused: number; received: number; needsRealign?: boolean; realigned?: boolean };
/** Écriture de O sur Beta faite **avant** que son poste ne tire le retrait (travail hors ligne), encore « à envoyer ». */
const TITRE_NON_ENVOYE = 'Titre Zircon non envoyé';

beforeAll(async () => {
  m = await monde();
  P = await posteO(m);
  o = P.o;
  await retirerBetaEtGamma(m);
  await o.call('items.update', { id: P.element.id, rev: P.element.rev, title: TITRE_NON_ENVOYE });
  bilan = await o.call('sync.syncNow');
}, 120_000);
afterAll(async () => {
  await m?.fermer();
});

const titres = (b: BackendApp): string[] => b.requireSession().db.all<{ title: string }>('SELECT title FROM items').map((r) => r.title).sort();
const noms = (b: BackendApp): string[] => b.requireSession().db.all<{ name: string }>('SELECT name FROM projects ORDER BY name').map((r) => r.name);

describe('SD-REALIGNEMENT-REFUSE, point 1 : le montage reproduit le constat de départ', () => {
  it('le point tient les données de Beta et de Gamma créées par O ; les temps de O n’y sont pas (tables propres au poste)', () => {
    const pdb = m.point().requireSession().db;
    expect(titres(m.point())).toEqual([TITRE_GAMMA, TITRE_DOCUMENT, TITRE_ELEMENT, TITRE_REUNION].sort());
    expect(pdb.get<{ n: number }>('SELECT COUNT(*) AS n FROM timesheets_entries')!.n).toBe(0);
    // Le point est à jour, le poste O est d'avant.
    expect(aLaMigration2(m.point())).toBe(true);
    expect(aLaMigration2(o)).toBe(false);
  });

  it('le retrait est tiré et appliqué, le réalignement est refusé « version plus récente », la copie garde Beta et Gamma', () => {
    // Refus voulu (jamais une copie plus récente ouverte par un logiciel d'avant) ; la personne lit le motif dans le bilan.
    expect(bilan).toMatchObject({ ok: true, realigned: false, needsRealign: true, sent: 0, refused: 1, received: 2 });
    expect(bilan.message).toContain(MESSAGE_REFUS);
    expect(etat(o, 'needs_realign')).toBe('1');
    // État réel, objet de l'étude : la copie d'avant, gardée, tient encore les deux projets retirés.
    expect(noms(o)).toEqual(['Alpha', 'Beta', 'Gamma']);
    // Les attributions retirées ont bien été appliquées sur le poste : seule celle d'Alpha reste à Noor.
    expect(o.requireSession().db.all<{ n: number }>('SELECT COUNT(*) AS n FROM access_assignments WHERE account_id = ?', m.noor.id)[0]!.n).toBe(1);
    // Données du montage présentes sur le poste : élément (titre de l'écriture non envoyée), document, réunion, action de Gamma,
    // saisie de temps avec sa note, fichier joint et ses octets.
    const db = o.requireSession().db;
    expect(titres(o)).toEqual([TITRE_GAMMA, TITRE_DOCUMENT, TITRE_REUNION, TITRE_NON_ENVOYE].sort());
    expect(db.all<{ project_id: string; quantity: number; note: string }>('SELECT project_id, quantity, note FROM timesheets_entries')).toEqual([{ project_id: m.gamma, quantity: 2, note: NOTE_TEMPS }]);
    expect(existsSync(P.document.version)).toBe(true);
    expect(readFileSync(P.document.version, 'utf8')).toBe(OCTETS_JOINT);
    expect(P.document.size).toBe(Buffer.byteLength(OCTETS_JOINT));
  });

  it('le bilan complet du cycle, mot pour mot', () => {
    // Trois phrases s'ajoutent au constat de départ : l'écriture hors ligne refusée par le point, le fichier joint de Beta
    // que le poste tente de **redéposer** (il ne le voit plus au point : refus 403), et le rappel de la portée différente.
    expect(bilan.message).toBe(
      `0 opération envoyée, 1 refusée par le point, 2 reçues et appliquées, 1 fichier joint non déposé : le compte « Noor » n’écrit pas dans ce projet au point ; aucune écriture en attente ne les porte (nouvel essai de dépôt à chaque synchronisation), ${MESSAGE_REFUS}, portée de la copie différente de celle que le compte lit au point : réalignement de la copie requis.`,
    );
  });
});

/* ------------------------------------------------------------------------------------------------------------------ */
/* Point 2 : ce que le poste sert de Beta (et de Gamma) pendant la fenêtre — le compte de O n'a plus l'accès.           */
/* ------------------------------------------------------------------------------------------------------------------ */

/** Marques des projets retirés cherchées dans chaque réponse servie : noms, titres, note, octets, identifiants. */
const marques = (): string[] => ['Zircon', 'Beta', 'Gamma', 'SDRR-OCTETS', m.beta, m.gamma, P.element.id, P.document.id, P.reunion.id, P.action.id];
const marquesDans = (json: string): string[] => marques().filter((x) => json.includes(x));
const DEMANDE = 'Demandez-la à une personne qui gère les droits de l’espace.';
const refusProjet = (capacite: string): string =>
  `Opération refusée : le compte « Noor » n’a pas la permission « ${capacite} » sur le projet « (projet non visible) » — accordée seulement sur le projet « Alpha ». ${DEMANDE}`;
const refusEspace = (capacite: string): string => `Opération refusée : le compte « Noor » n’a pas la permission « ${capacite} » sur l’espace — accordée seulement sur le projet « Alpha ». ${DEMANDE}`;
const refusSansRole = (capacite: string): string => `Opération refusée : le compte « Noor » n’a pas la permission « ${capacite} » sur l’espace — aucun rôle attribué à ce compte ne l’accorde. ${DEMANDE}`;
const refusObjet = (capacite: string): string =>
  `Opération refusée : « ${capacite} » — élément introuvable, ou que le compte « Noor » ne lit pas. Demandez la lecture à une personne qui gère les droits de l’espace.`;
const REFUS_TEMPS = 'Projet introuvable, ou que vous ne lisez pas.';
const REFUS_ECRITURE_OBJET = 'Modification refusée : le compte « Noor » ne peut pas lire cet élément ; pour modifier, il faut voir. Demandez la lecture à une personne qui gère les droits de l’espace.';

/** Une lecture **refusée**, avec son code et son message exacts. */
async function refuse(method: string, params: unknown, code: string, message: string): Promise<void> {
  expect(await appel(o, method, params), method).toEqual({ servi: false, code, message });
}
/** Une lecture **servie** dont la réponse ne porte aucune marque des projets retirés ; rend le résultat. */
async function serviSansMarque(method: string, params?: unknown): Promise<unknown> {
  const r = await appel(o, method, params);
  if (!r.servi) throw new Error(`${method} : refus inattendu (${r.code} — ${r.message})`);
  expect(marquesDans(r.json), method).toEqual([]);
  return r.resultat;
}

describe('SD-REALIGNEMENT-REFUSE, point 2 (a) : balayage des capacités de O sur le projet retiré', () => {
  it('`access.myPermissions` sur Beta et sur Gamma : aucune capacité « accordée » ; « partielle » veut dire « accordée sur Alpha seulement »', async () => {
    for (const projectId of [m.beta, m.gamma]) {
      const p = await o.call('access.myPermissions', { projectId });
      // Le projet retiré n'est plus nommé à O. État voulu.
      expect(p.target).toEqual({ kind: 'project', projectId, projectName: '(projet non visible)' });
      expect(p.account).toMatchObject({ id: m.noor.id, name: 'Noor', active: true });
      // Aucune capacité accordée pour la cible. État voulu.
      expect(p.counts.granted).toBe(0);
      expect(p.capabilities.filter((c) => c.decision === 'granted')).toEqual([]);
      // Écart avec l'attente de la consigne (« ni partielle ») : des capacités sont « partielles », ce qui veut dire
      // « accordée ailleurs seulement » — ici sur Alpha, que Noor garde. Aucune n'ouvre Beta : la même phrase pour toutes.
      expect(p.counts.partial).toBeGreaterThan(0);
      expect([...new Set(p.capabilities.filter((c) => c.decision === 'partial').map((c) => c.explanation))]).toEqual(['Accordée seulement pour le projet « Alpha » (rôle « Collaboration »).']);
      // Ce que le poste recevra : Alpha seul. Beta et Gamma n'y figurent plus.
      expect(p.reach).toEqual([{ projectId: m.alpha, projectName: 'Alpha', reach: 'entire' }]);
      expect(marquesDans(JSON.stringify(p)).filter((x) => x !== projectId)).toEqual([]);
    }
  });

  it('un appel réel par forme de cible, visant Beta : projet, objet et chemin de fichier refusés ; entité servie vide', async () => {
    // Projet. Refus voulu.
    await refuse('meetings.list', { projectId: m.beta }, 'FORBIDDEN', refusProjet('Lister les réunions'));
    await refuse('documents.list', { projectId: m.beta }, 'FORBIDDEN', refusProjet('Lister les documents'));
    await refuse('projects.get', { id: m.beta }, 'FORBIDDEN', refusProjet('Lire un projet'));
    // Objet. Refus voulu, sans signe d'existence (même phrase qu'un identifiant inconnu).
    await refuse('meetings.get', { meetingId: P.reunion.id }, 'FORBIDDEN', refusObjet('Lire une réunion'));
    await refuse('items.get', { id: P.element.id }, 'FORBIDDEN', refusObjet('Lire un objet'));
    await refuse('documents.get', { documentId: P.document.id }, 'FORBIDDEN', refusObjet('Lire un document'));
    await refuse('meetings.get', { meetingId: newId() }, 'FORBIDDEN', refusObjet('Lire une réunion'));
    // Entité (`history.list` avec `entityId`) : l'appel est **servi**, la liste est vide — le service filtre les événements
    // des projets lus. Aucune donnée ; état voulu (une entité que le compte ne lit pas se confond avec une entité sans histoire).
    for (const entityId of [P.element.id, P.document.id, P.reunion.id, m.beta]) expect(await serviSansMarque('history.list', { entityId })).toEqual([]);
    await refuse('history.list', { projectId: m.beta }, 'FORBIDDEN', refusProjet('Lire l’historique'));
    await refuse('history.list', {}, 'FORBIDDEN', refusEspace('Lire l’historique'));
    // Chemin de fichier : la copie de travail et la version rangée du fichier joint, toujours sur le disque. Refus voulu.
    for (const path of [P.document.copieDeTravail, P.document.version]) {
      await refuse('shell.openPath', { path }, 'FORBIDDEN', refusObjet('Ouvrir un fichier de l’espace'));
      await refuse('shell.showItemInFolder', { path }, 'FORBIDDEN', refusObjet('Montrer un fichier de l’espace'));
      await refuse('documents.inspectFile', { sourcePath: path }, 'FORBIDDEN', refusObjet('Examiner un fichier de document'));
    }
  });
});

describe('SD-REALIGNEMENT-REFUSE, point 2 (b) : lectures où le service décide seul', () => {
  it('listes de l’espace : Beta et Gamma n’y paraissent pas (nom, titres, octets)', async () => {
    // Liste des projets : Alpha seul, corbeille comprise. État voulu.
    expect(((await serviSansMarque('projects.list')) as { name: string }[]).map((x) => x.name)).toEqual(['Alpha']);
    expect(((await serviSansMarque('projects.list', { deleted: 'include' })) as { name: string }[]).map((x) => x.name)).toEqual(['Alpha']);
    // Recherche : le mot des titres de Beta, le nom du projet, corbeille et archives comprises, puis limitée à Beta. Rien.
    const vide = { hits: [], total: 0, more: false, capped: false };
    expect(await serviSansMarque('search.run', { query: 'Zircon' })).toEqual(vide);
    expect(await serviSansMarque('search.run', { query: 'Beta', includeArchived: true, includeTrash: true })).toEqual(vide);
    expect(await serviSansMarque('search.run', { query: 'Zircon', projectId: m.beta })).toEqual(vide);
    // Météo des projets : une demande qui nomme Beta et Gamma rend une liste vide (aucun rapport dans ce montage : la
    // mesure dit seulement qu'aucun signe de Beta n'est rendu).
    expect(await serviSansMarque('report.latestByProject', { projectIds: [m.alpha, m.beta, m.gamma] })).toEqual([]);
    // Fiche de la ressource « Noor » : aucune affectation de projet rendue. Liste des personnes : propre au poste.
    expect(await serviSansMarque('resources.person', { personId: P.personne })).toMatchObject({ person: { name: 'Noor' }, projects: [] });
    expect(((await serviSansMarque('people.list')) as { people: { name: string }[] }).people.map((x) => x.name)).toEqual(['Noor']);
    // Bibliothèque de modèles : modèles génériques livrés, rien d'un projet.
    await serviSansMarque('documents.library');
  });

  it('temps de O sur Gamma (tables propres au poste) et sur Beta : refusés comme un projet inconnu', async () => {
    // Les trois lectures « toujours permises » des temps : le service refuse un projet non lu sans signe d'existence. État
    // voulu ; conséquence : O ne lit plus **sa propre** saisie de temps de Gamma, qui reste dans la base (mesure (c)).
    for (const projectId of [m.gamma, m.beta]) {
      await refuse('timesheets.week', { projectId, weekOf: LUNDI }, 'NOT_FOUND', REFUS_TEMPS);
      await refuse('timesheets.summary', { projectId }, 'NOT_FOUND', REFUS_TEMPS);
      await refuse('timesheets.reviewSettings', { projectId }, 'NOT_FOUND', REFUS_TEMPS);
    }
    await refuse('timesheets.week', { projectId: newId(), weekOf: LUNDI }, 'NOT_FOUND', REFUS_TEMPS);
  });

  it('journal, conflits et dossier de récupération de O : ses propres écritures, sans titre ni contenu', async () => {
    // Journal (filtré par compte, pas par projet) : l'écriture hors ligne de O sur Beta y est, « refusée par le point », avec
    // la méthode et le message du refus ; ni le titre saisi, ni le projet, ni l'objet. Limite écrite (catalogue l. 862-866).
    const journal = (await serviSansMarque('sync.journal')) as { counts: Record<string, number>; entries: { method: string; state: string; error: { code: string; message: string } | null }[] };
    expect(journal.counts).toMatchObject({ applied: 4, refused: 1, local: 2, pending: 0 });
    expect(journal.entries.map((e) => [e.method, e.state])).toEqual([
      ['items.update', 'refused'],
      ['timesheets.set', 'local'],
      ['people.add', 'local'],
    ]);
    expect(journal.entries[0]!.error).toEqual({ code: 'FORBIDDEN', message: REFUS_ECRITURE_OBJET });
    // Conflits (ceux du compte) : un conflit « droit retiré pendant le travail hors ligne ». Il rend **l'identifiant du projet
    // Beta et celui de l'élément** (valeurs déjà sur ce poste, écrites par O), sans nom, sans titre, sans valeur. Limite écrite
    // (catalogue l. 879-883 : « valeurs déjà présentes sur ce poste seulement ») ; seule réponse de l'API qui porte un
    // identifiant de Beta sans que l'appel l'ait fourni.
    const conflits = await appel(o, 'sync.conflicts');
    if (!conflits.servi) throw new Error('sync.conflicts refusé');
    expect(conflits.resultat).toMatchObject([{ kind: 'right-removed', kindLabel: 'droit retiré pendant le travail hors ligne', message: REFUS_ECRITURE_OBJET, entityKind: 'items', entityId: P.element.id, projectId: m.beta, fields: [], state: 'open' }]);
    expect(marquesDans(conflits.json).sort()).toEqual([m.beta, P.element.id].sort());
    // Dossier de récupération : vide pendant la fenêtre (il n'est rempli que par un réalignement **effectué** : point 3 (c)).
    expect(await serviSansMarque('sync.recoveryList')).toEqual({ items: [], totalBytes: 0 });
    await refuse('sync.recoveryOpen', { id: P.element.id }, 'NOT_FOUND', 'Entrée introuvable dans le dossier de récupération du compte choisi sur ce poste.');
    // État des opérations de ce poste par identifiant créé : état seulement, aucun contenu (la réponse ne répète que les
    // identifiants que l'appel a fournis).
    const etats = await appel(o, 'sync.operationStates', { createdIds: [P.element.id, P.document.id, P.reunion.id, P.action.id] });
    if (!etats.servi) throw new Error('sync.operationStates refusé');
    expect(Object.values((etats.resultat as { byCreatedId: Record<string, { state: string; refusal: unknown }> }).byCreatedId).map((x) => [x.state, x.refusal])).toEqual(Array(4).fill(['applied', null]));
    expect(marquesDans(etats.json).some((x) => ['Zircon', 'Beta', 'Gamma', 'SDRR-OCTETS'].includes(x))).toBe(false);
    expect(await serviSansMarque('sync.operationState', { createdId: P.element.id })).toMatchObject({ state: 'applied', refusal: null });
  });

  it('lectures auprès du point visant Beta : le point ne sert rien ; un contenu déjà au magasin du poste est dit « présent » sans question au point', async () => {
    // Historique du point : le point filtre pour le compte du jeton. Rien. État voulu.
    const avant = m.requetes().length;
    expect(await serviSansMarque('sync.remoteHistory', { projectId: m.beta })).toMatchObject({ source: 'point', events: [] });
    expect(await serviSansMarque('sync.remoteHistory', { projectId: m.beta, entityId: P.element.id })).toMatchObject({ source: 'point', events: [] });
    expect(m.requetes().slice(avant).map((r) => [r.method, r.status])).toEqual([['GET', 200], ['GET', 200]]);
    // Contenu par empreinte : celui du fichier joint de Beta est **déjà** au magasin du poste ; la méthode répond « présent »
    // **sans rien demander au point** (aucune requête), donc sans décision d'accès. Aucun octet n'est rendu : c'est un signe
    // d'existence, pour qui connaît déjà l'empreinte et la taille. Non voulu par une décision (le catalogue, l. 904-908, écrit
    // « le point ne sert que si le compte du jeton lit un projet qui le désigne ») ; décrit au journal, proposition (e).
    const avantContenu = m.requetes().length;
    expect(await appel(o, 'sync.fetchContent', { sha256: P.document.sha256, size: P.document.size })).toMatchObject({ servi: true, resultat: { state: 'present' } });
    expect(m.requetes().length).toBe(avantContenu);
    // Témoin : une empreinte inconnue est demandée au point, qui répond « absent ».
    await refuse('sync.fetchContent', { sha256: 'a'.repeat(64), size: 3 }, 'NOT_FOUND', 'Contenu absent du point (jamais déposé, ou retiré).');
    expect(m.requetes().length).toBe(avantContenu + 1);
  });

  it('copies de réunion invitée, réponses de l’assistant, aperçu d’une demande à l’assistant', async () => {
    // Noor n'est invitée à aucune réunion : aucune copie. La réunion de Beta n'est pas une copie remise.
    expect(await serviSansMarque('meetings.listInvited', {})).toEqual([]);
    await refuse('meetings.getGuestCopy', { meetingId: P.reunion.id }, 'NOT_FOUND', 'Aucune copie de cette réunion n’est remise à ce poste.');
    await refuse('sync.fetchCopyAttachment', { copyKind: 'meeting', copyId: P.reunion.id, attachmentId: P.reunion.id }, 'NOT_FOUND', 'Aucune copie de cette réunion n’est remise à ce poste.');
    // Réponses gardées de l'assistant : aucune dans ce montage (aucun modèle IA appelé) ; la mesure est vide, pas probante.
    expect(await serviSansMarque('providers.answers')).toEqual([]);
    expect(await serviSansMarque('providers.answers', { projectId: m.beta })).toEqual([]);
    // Aperçu d'une demande sur Beta : refusé par la garde du projet, avant tout assemblage de contexte. Refus voulu.
    await refuse(
      'providers.askPreview',
      { configId: newId(), assistant: 'project', task: 'project.question', projectId: m.beta, perimeter: { typeKeys: ['action'] }, question: 'Que contient Beta ?' },
      'FORBIDDEN',
      refusProjet('Préparer une question à un assistant (Projet, Administration, Réunion — résumé)'),
    );
  });

  it('export d’un projet, portefeuille, sauvegarde : refus de la garde', async () => {
    // Refus voulus (administration ou portée espace). Aucun fichier n'est écrit.
    const fichier = join(m.root, 'beta.posproject');
    await refuse('projectfile.build', { projectId: m.beta, filePath: fichier }, 'FORBIDDEN', refusSansRole('Fabriquer le fichier d’un projet'));
    expect(existsSync(fichier)).toBe(false);
    await refuse('portfolio.overview', { today: '2026-12-02' }, 'FORBIDDEN', refusEspace('Lire le portefeuille'));
    const archive = join(m.root, 'sauvegarde-de-o.posbackup');
    await refuse('backup.create', { destination: archive }, 'FORBIDDEN', refusSansRole('Créer une sauvegarde de l’espace'));
    expect(existsSync(archive)).toBe(false);
    await refuse('backup.listAutomatic', undefined, 'FORBIDDEN', refusEspace('Lister les sauvegardes automatiques'));
  });

  it('autres lectures « toujours permises », `anyScope` ou `anyAccount` appelables sans cible : aucune marque de Beta ni de Gamma', async () => {
    const appels: [string, unknown?][] = [
      ['methods.list'],
      ['methods.get', { key: 'exemple.simple_pilotage', version: '1.0.0' }],
      ['methods.archivedDrafts'],
      ['packs.list'],
      ['meetings.examples'],
      ['documents.sources', { methodKey: 'builtin.simple', typeKey: 'document' }],
      ['documents.listTemplates'],
      ['documents.getFolder', {}],
      ['documents.checkFolder', {}],
      ['workcal.get'],
      ['workcal.leaves'],
      ['extensions.origins'],
      ['connectors.catalog'],
      ['providers.catalog'],
      ['providers.list'],
      ['assistantSettings.dataClasses'],
      ['recordingShares.autoRetention'],
      ['recordingShares.authorization'],
      ['recordingShares.grants'],
      ['recordingShares.list'],
      ['recordingShares.received'],
      ['sync.status'],
      ['sync.node'],
      ['hosting.localStatus'],
      ['ui.getPreferences'],
      ['ui.listTemplates'],
      ['activity.seen'],
      ['boardmodel.list', {}],
      ['access.status'],
      ['workspace.current'],
      ['workspace.mounts'],
      ['app.startup'],
    ];
    for (const [method, params] of appels) await serviSansMarque(method, params);
    // Avec Beta pour cible, les deux listes de partages sont refusées par la garde du projet.
    await refuse('recordingShares.list', { projectId: m.beta }, 'FORBIDDEN', refusProjet('Lister les partages (transcriptions et audio)'));
    await refuse('recordingShares.received', { projectId: m.beta }, 'FORBIDDEN', refusProjet('Lister les copies reçues'));
    // `sync.status` dit que la copie attend son réalignement (`needsRealign`), ce qu'aucun écran ne lit (point 3 (d)).
    expect(await o.call('sync.status')).toMatchObject({ needsRealign: true, token: 'ok' });
  });
});

describe('SD-REALIGNEMENT-REFUSE, point 2 (c) : sur le disque', () => {
  it('les lignes de Beta et de Gamma sont dans la base, le fichier joint dans le dossier de l’espace — comme sur un poste hors ligne', () => {
    // Même état que celui d'un poste hors ligne qui n'a pas encore tiré le retrait, à ceci près que le retrait, lui, est
    // appliqué : le contrôle d'accès local refuse, les données restent au repos. Limite écrite du contrôle local (« il ne
    // protège pas contre une personne qui accède directement aux fichiers de l'espace », `access.status`).
    const db = o.requireSession().db;
    const n = (sql: string, ...args: unknown[]): number => db.get<{ n: number }>(sql, ...args)!.n;
    expect(n('SELECT COUNT(*) AS n FROM projects WHERE id IN (?, ?)', m.beta, m.gamma)).toBe(2);
    expect(n('SELECT COUNT(*) AS n FROM items WHERE project_id = ?', m.beta)).toBe(3);
    expect(n('SELECT COUNT(*) AS n FROM items WHERE project_id = ?', m.gamma)).toBe(1);
    expect(n('SELECT COUNT(*) AS n FROM document_versions WHERE document_id = ?', P.document.id)).toBe(1);
    expect(n('SELECT COUNT(*) AS n FROM meeting_details WHERE meeting_id = ?', P.reunion.id)).toBe(1);
    expect(n('SELECT COUNT(*) AS n FROM timesheets_entries WHERE project_id = ?', m.gamma)).toBe(1);
    // Fichier joint : trois exemplaires des mêmes 55 octets (copie de travail, version rangée, magasin des contenus).
    const fichiers = fichiersDe(P.dir).filter((f) => f.octets === P.document.size && readFileSync(join(P.dir, f.rel), 'utf8') === OCTETS_JOINT).map((f) => f.rel);
    expect(fichiers).toEqual([`files/.contents/${P.document.sha256}`, `files/documents/${P.document.id}/DOC-1 ${TITRE_DOCUMENT}.txt`, `files/documents/${P.document.id}/versions/v1-DOC-1 ${TITRE_DOCUMENT}.txt`]);
    // Aucune sauvegarde automatique à ce stade (elle n'est écrite qu'à l'ouverture par un logiciel à jour : point 3 (c)).
    expect(existsSync(join(P.dir, 'files', 'backup'))).toBe(false);
  });
});

describe('SD-REALIGNEMENT-REFUSE, point 2 (d) : écritures de O sur les projets retirés', () => {
  it('après le retrait : refusées localement, rien ne part au point', async () => {
    const ops = (): number => o.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sync_ops WHERE state = 'pending'`)!.n;
    // Refus voulus : l'écriture ne passe pas localement, donc rien n'est mis « à envoyer ».
    await refuse('items.update', { id: P.element.id, rev: P.element.rev + 1, title: 'Titre Zircon après retrait' }, 'FORBIDDEN', REFUS_ECRITURE_OBJET);
    await refuse('items.create', { projectId: m.beta, typeKey: 'action', title: 'Créé après retrait' }, 'FORBIDDEN', refusProjet('Créer un objet'));
    await refuse('meetings.schedule', { projectId: m.beta, title: 'Réunion après retrait' }, 'FORBIDDEN', refusProjet('Planifier une réunion'));
    await refuse('timesheets.set', { projectId: m.gamma, entries: [{ itemId: P.action.id, day: LUNDI, quantity: 3 }] }, 'FORBIDDEN', refusProjet('Saisir ses propres temps passés'));
    expect(ops()).toBe(0);
    expect(o.requireSession().db.all<{ quantity: number }>('SELECT quantity FROM timesheets_entries')).toEqual([{ quantity: 2 }]);
  });

  it('avant que le poste ne tire le retrait (travail hors ligne) : l’écriture passe localement, le point la refuse, le poste la garde « refusée »', () => {
    // L'écriture du montage (titre modifié avant le cycle) : passée localement, partie au point, refusée par le point
    // (« il faut voir »), gardée au journal du poste, un conflit « droit retiré » ouvert. États voulus (C4, D-SD-9).
    const db = o.requireSession().db;
    const op = db.get<{ id: string; state: string; error: string }>(`SELECT id, state, error FROM sync_ops WHERE method = 'items.update'`)!;
    expect(op.state).toBe('refused');
    expect(JSON.parse(op.error)).toEqual({ code: 'FORBIDDEN', message: REFUS_ECRITURE_OBJET });
    // Au point : le refus est au journal du point, le titre n'a pas changé.
    const pdb = m.point().requireSession().db;
    expect(pdb.all<{ status: string; code: string }>('SELECT status, code FROM sync_authority_log WHERE id = ?', op.id)).toEqual([{ status: 'refused', code: 'FORBIDDEN' }]);
    expect(pdb.get<{ title: string }>('SELECT title FROM items WHERE id = ?', P.element.id)!.title).toBe(TITRE_ELEMENT);
    // Sur le poste : le titre local reste celui de l'écriture refusée (la copie n'est pas réalignée).
    expect(db.get<{ title: string }>('SELECT title FROM items WHERE id = ?', P.element.id)!.title).toBe(TITRE_NON_ENVOYE);
  });
});

/** Fichiers d'un dossier, chemins relatifs avec « / », triés. */
function fichiersDe(racine: string, dossier = racine, out: { rel: string; octets: number }[] = []): { rel: string; octets: number }[] {
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    const s = statSync(chemin);
    if (s.isDirectory()) fichiersDe(racine, chemin, out);
    else out.push({ rel: chemin.slice(racine.length + 1).split('\\').join('/'), octets: s.size });
  }
  return out.sort((a, b) => (a.rel < b.rel ? -1 : 1));
}
