/**
 * Passage de la version principale à la version 2 sur un même poste, puis retour : ce que fera une personne qui installe la version 2
 * par-dessus la sienne. Joué par la recette Windows avec les deux installateurs (part `mise-a-jour`), et sur deux dossiers de sources
 * construites : POS_MAJ_AVANT=<sources de main> POS_MAJ_APRES=<ce dossier> node scripts/run-e2e.mjs tests/e2e/mise-a-jour-version.spec.ts
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AutomaticBackup } from '../../src/core/contracts/api/backup';
import type { HistoryEvent, Item } from '../../src/core/contracts/entities';
import { ensureTestVault, launch, reglagesDuPoste, sandbox } from './app';
import { choisirTheme, codePose, comparer, dire, empreintesDuDossier, INSTALLEE, peupler, poser, relever, lignesParTable, suivreOuverture, VERROU, type Ecart } from './helpers/mise-a-jour';
import { COMPLETEES } from './helpers/mise-a-jour-complements';
import { appelPont } from './helpers/pont';

const { POS_MAJ_AVANT: AVANT, POS_MAJ_APRES: APRES } = process.env;
const NOM = 'Projets de la direction';
const MOT_DE_PASSE = 'essai-chiffrement';
const MOT_DE_LA_SAUVEGARDE = 'essai-sauvegarde';
const TACHE = 'Écrite avec la version 2';
const MESSAGE_DE_LA_COPIE = /Mise à jour de l’Espace de travail[^]*Une copie de sécurité est d’abord faite, dans le dossier files\/backup\/auto/;
const MINUTE = 60_000;

/** Différence admise : sa raison, ce qu'elle reconnaît et, au besoin, combien de fois exactement. */
interface Difference {
  raison: string;
  est: (e: Ecart) => boolean;
  fois?: number;
}
const nomDuFichier = (chemin: unknown) => String(chemin).split(/[\\/]/).at(-1);

/** Phrases écrites par le logiciel, et ce qu'elles sont devenues en version 2. */
const PHRASES: Readonly<Record<string, string>> = {
  'Décisions attendues': 'Décisions à prendre',
  'Jalons d’étape dépassés': 'Jalons dépassés',
  'Projets actifs dont la date prévue du jalon de l’étape en cours est passée (jalon sans date non compté) ; même règle que le tableau de bord.':
    'Projets actifs dont un jalon non terminé, ou la fin prévue de l’étape en cours, a une date passée ; même règle que le tableau de bord.',
  'Dépendances (« dépend de ») dont l’élément amont est annulé, supprimé ou en retard, ou finit après le début ou l’échéance de l’élément aval ; comptées dans le projet de l’élément aval.':
    'Dépendances (« dépend de ») dont l’élément attendu est annulé, supprimé ou en retard, ou finit après le début ou l’échéance de l’élément qui attend ; comptées dans le projet de celui-ci, s’il est actif.',
  '« Non applicable » : la méthode du projet ne permet pas cet indicateur (ce n’est pas une valeur nulle) ; le projet est alors exclu de la synthèse correspondante.':
    '« Sans objet » : la méthode du projet ne permet pas cet indicateur, ou le projet est clôturé ou archivé. Ce n’est pas zéro : le projet est laissé hors de la synthèse.',
  'Ventilation par état': 'Ventilation par statut',
  'Réalisé valorisé': 'Coût des temps passés',
  'Réalisé valorisé non relié dans cette version.': 'Les temps passés ne sont pas comptés ici. Leur coût se lit dans « Valeur acquise », si la méthode la suit.',
  'Réalisé valorisé non relié dans cette version. Les temps passés ne sont pas encore valorisés au budget : aucun montant n’est montré.':
    'Les temps passés ne sont pas comptés ici. Leur coût se lit dans « Valeur acquise », si la méthode la suit.',
  'La méthode de ce projet ne configure pas la charge (partie « workload » du bloc « modules.finance » absente).':
    'La méthode de ce projet ne suit pas la charge. Elle se règle dans Méthodes, onglet « Modules ».',
  'Charge d’une ressource sur une semaine = somme des charges des éléments dont elle est la ressource, réparties au prorata des jours de travail de la ressource entre début et fin (journée entière 1, demi-journée 0,5, jour non travaillé 0 ; une seule date : charge entière dans sa période ; aucune date : « non planifiée »).':
    'Charge d’une ressource sur une semaine = somme des charges des éléments dont elle est la ressource. Chaque charge est répartie au prorata des jours de travail de la ressource, du début à la fin de l’élément. Une journée entière compte 1, une demi-journée 0,5, un jour non travaillé 0. Avec une seule date, la charge entière est dans sa période ; sans date, elle est « non planifiée ».',
  'Les jours de travail d’une ressource sont ceux de la personne de même nom, sinon ceux de l’équipe, sinon lundi à vendredi hors fériés, jours de départ ; les jours fermés de l’équipe et les jours fériés valent pour tous, sauf jour noté travaillé.':
    'Les jours de travail d’une ressource sont ceux de la personne de même nom, sinon ceux de l’équipe. Sans les uns ni les autres : lundi à vendredi hors fériés, jours de départ. Les jours fermés de l’équipe et les jours fériés valent pour tous, sauf jour noté travaillé.',
  'Surcharge = charge de ce projet sur la période supérieure à la capacité de la personne pour cette période : sa capacité (en j par semaine), réduite de ses jours non travaillés. La capacité est celle de la fiche de la personne : une seule, la même dans tous les projets et dans la charge partagée du portefeuille, qui additionne la charge de tous les projets.':
    'Surcharge = charge de ce projet sur la période supérieure à la capacité de la personne (en j par semaine). Cette capacité est réduite de ses jours non travaillés. La capacité est celle de la fiche de la personne : une seule, la même dans tous les projets. La charge partagée du portefeuille l’utilise aussi, et additionne la charge de tous les projets.',
  'Un taux n’est appliqué que s’il est saisi en € par j (devise du budget et unité de charge de la méthode du projet) : sinon il n’est ni appliqué ni converti. Deux taux pour une même personne après une fusion : aucun n’est appliqué tant qu’un seul n’est pas choisi.':
    'Un taux n’est appliqué que s’il est saisi en € par j : la devise du budget et l’unité de charge de la méthode. Sinon, il n’est ni appliqué ni converti. Deux taux pour une même personne après une fusion : aucun n’est appliqué tant qu’un seul n’est pas choisi.',
  'La charge sans taux appliqué (personne sans taux, hors de la liste des personnes, retirée de la liste, ou non attribuée) n’entre dans aucun coût : le coût affiché porte sur la seule charge qui a un taux.':
    'La charge sans taux appliqué n’entre dans aucun coût. C’est le cas d’une personne sans taux, hors de la liste des personnes ou retirée de la liste, et d’une charge non attribuée. Le coût affiché porte sur la seule charge qui a un taux.',
  'Coût total : éléments terminés compris ; coût restant : éléments non terminés seulement ; éléments annulés exclus des deux. Le taux est le taux actuel : il n’a pas de date d’effet.':
    'Coût total : éléments terminés compris ; coût restant : éléments non terminés seulement ; éléments annulés exclus des deux.',
};
/** La phrase de la charge à faire porte une date et un nombre d'éléments : seuls ces morceaux changent, la date et le nombre restent. */
const MORCEAUX: readonly (readonly [string, string])[] = [
  [' : éléments terminés et annulés exclus : l’onglet montre', '. Éléments terminés et annulés exclus : la rubrique montre'],
  ['a des temps passés ou un reste à faire réestimé (rubrique « Temps ») compte pour son reste à faire, réparti à partir du ', 'a des temps passés, un reste à faire réestimé ou un « % achevé » compte pour son reste à faire. Ce reste (rubrique « Temps ») est réparti à partir du '],
  [' inclus jusqu’à sa fin ; les autres éléments', ' inclus jusqu’à la fin de l’élément. Le « % achevé » retire la part déjà faite : 10 jours faits à 80 % comptent pour 2, sauf reste réestimé dans la rubrique « Temps ». Les autres éléments'],
];
/** La phrase d'un compte de risques porte son nombre : il doit rester le même. */
const redite = (phrase: string): string | undefined => {
  if (Object.hasOwn(PHRASES, phrase)) return PHRASES[phrase];
  if (phrase.includes(MORCEAUX[0]![0])) return MORCEAUX.reduce((dite, [avant, apres]) => dite.replace(avant, apres), phrase);
  if (phrase.startsWith('Sélection : ')) return phrase.replace('dans un état « à faire » ou « en cours » des statuts du type', 'dont le statut est « à faire » ou « en cours »');
  return undefined;
};

/**
 * Différences voulues entre la version principale et la version 2, chacune avec sa raison. Toute autre est un défaut : elle se corrige
 * dans le produit, ou s'écrit ici avec l'accord de qui décide.
 */
const VOULUES: Difference[] = [
  {
    raison: 'Titres et explications écrits par le logiciel, dits plus simplement en version 2 : chaque phrase est nommée dans `PHRASES`.',
    est: ({ ou, avant, apres }) => /^(portefeuille|.+ · (risques|budget|charge|ressources)) \/ /.test(ou) && /( label| rule| message| text|(rules|explanations)\[\d+\])$/.test(ou) && typeof avant === 'string' && typeof apres === 'string' && redite(avant) === apres,
  },
  {
    raison: 'La version 2 apporte des éditions plus récentes des méthodes livrées ; le Journal dit leur installation. Les projets gardent la leur.',
    est: ({ ou, avant, apres }) => ou.startsWith('journal[+') && avant === undefined && (apres as HistoryEvent).entityKind === 'method' && (apres as HistoryEvent).action === 'installed' && (apres as { data?: { origin?: string } }).data?.origin === 'builtin',
  },
  { raison: 'Phrases d’aide de l’écran des demandes, écrites par le logiciel : la version 2 en ajoute une, sur les réponses en retard.', est: ({ ou }) => ou.startsWith('demandes / rules[') },
  {
    raison: 'Les champs calculés sont recomptés une fois, au centime (D-876) : la base note la règle appliquée. Une valeur changée resterait un écart.',
    fois: 1,
    est: ({ ou, avant, apres }) => ou === 'export / tables / workspace_meta[+computed_fields_rule]' && avant === undefined && (apres as { key?: string }).key === 'computed_fields_rule',
  },
  { raison: 'Un taux peut changer à une date (D-1335) : une explication de plus sous le coût des personnes.', est: ({ ou, avant, apres }) => / · ressources \/ cost \/ explanations\[\d+\]$/.test(ou) && avant === undefined && String(apres).startsWith('Quand un taux change à une date, ') },
  { raison: 'Les arbitrages ont leur rubrique dans le menu (D-1287) : la décision y mène.', est: ({ ou, avant, apres }) => /^registre des décisions \/ entries\[arbitrage:[^\]]+\] \/ target \/ section$/.test(ou) && avant === 'portfolio' && apres === 'portfolio-arbitrations' },
  { raison: 'Premier repère de l’annuaire des fournisseurs, pour dire ensuite ce qu’un collègue y change (D-1207).', fois: 1, est: ({ ou, avant, apres }) => ou === 'export / tables / workspace_meta[+fournisseurs_vus]' && avant === undefined && (apres as { value?: string }).value === '{}' },
  { raison: 'Premier repère des jours de travail, pour dire ensuite qui les a changés (D-1482).', fois: 1, est: ({ ou, avant, apres }) => ou === 'export / tables / workspace_meta[+jours_vus]' && avant === undefined && (apres as { value?: string }).value === '{}' },
  { raison: 'La base inscrit chaque évolution de sa structure ; celles d’avant doivent rester inscrites à l’identique.', est: ({ ou, avant }) => ou.startsWith('export / tables / _migrations[+') && avant === undefined },
  { raison: 'Marque des calculs refaits une fois à l’ouverture (D-876) ; un champ calculé qui changerait serait un autre écart, lui signalé.', est: ({ ou, avant }) => ou === 'export / tables / workspace_meta[+computed_fields_rule]' && avant === undefined },
];
/** Une restauration refait l'emplacement de chaque fichier, dans le dossier de l'Espace restauré et sous le même nom ; le contenu est comparé par son empreinte. */
const EMPLACEMENT: Difference = {
  raison: 'Emplacement d’un fichier dans le dossier : une restauration le range autrement.',
  est: ({ ou, avant, apres }) => ou.endsWith(' / absolutePath') && [avant, apres].every((c) => /^<Espace>[\\/]files[\\/]/.test(String(c))) && nomDuFichier(avant) === nomDuFichier(apres),
};
/** Windows : le dossier neuf d'une restauration reçoit ses droits, et le Journal le dit. Un échec de ces droits (autre action) reste un écart. */
const DROITS: Difference = {
  raison: 'Windows : droits posés sur le dossier restauré.',
  est: ({ ou, avant, apres }) => process.platform === 'win32' && ou.startsWith('journal[+') && avant === undefined && (apres as HistoryEvent).action === 'security.acl.hardened',
};
/** « Comme copie », depuis la copie d'avant la mise à jour : faite après le relevé, elle contient tout le Journal. */
const COMME_COPIE: Difference[] = [
  { raison: 'Une copie a son propre identifiant et son nom, sur sa fiche et dans sa base.', fois: 4, est: ({ ou }) => /^(espace \/ (id|name)|export \/ tables \/ workspace_meta\[(id|name)\] \/ value)$/.test(ou) },
  { raison: 'Le Journal dit la restauration, une fois.', fois: 1, est: ({ ou, apres }) => ou.startsWith('journal[+') && (apres as HistoryEvent).action === 'backup.restored_as_copy' },
  EMPLACEMENT,
  DROITS,
];
/** « À l'identique », depuis la sauvegarde manuelle : même identifiant, même nom, rien d'ajouté au Journal. */
const A_L_IDENTIQUE: Difference[] = [
  { raison: 'La sauvegarde manuelle est faite avant que le Journal ne la dise.', fois: 1, est: ({ ou, avant, apres }) => ou.startsWith('journal[') && apres === undefined && (avant as HistoryEvent).action === 'backup.created' },
  EMPLACEMENT,
  DROITS,
];
/** Écarts qu'aucune différence voulue n'explique, et différences attendues un nombre de fois exact qui ne le sont pas. */
const imprevus = (ecarts: Ecart[], ...voulues: Difference[]): Ecart[] => [
  ...ecarts.filter((e) => !voulues.some((v) => v.est(e))),
  ...voulues.flatMap((v) => {
    const vues = ecarts.filter((e) => v.est(e)).length;
    return v.fois === undefined || vues === v.fois ? [] : [{ ou: v.raison, avant: `${v.fois} fois`, apres: `${vues} fois` }];
  }),
];
/**
 * Tables que `peupler` remplit, dont celles dont la version 2 change la structure (sauf `connector_mail_sends`, qui demande un vrai envoi) :
 * vides, leur comparaison ne prouverait rien. Les autres tables vides sont écrites au journal de l'essai. Pas joués ici : un projet prêté à
 * un collègue, un projet rangé dans son propre dossier, le dossier partagé des documents, les enregistrements et les modèles de document.
 */
const REMPLIES = [
  'analyses', 'automation_rules', 'board_columns', 'board_limits', 'board_placements', 'card_comments', 'card_files', 'checklist_items',
  'checklist_lists', 'communications', 'connector_mail_accounts', 'doc_review_circuits', 'doc_review_reviewers', 'document_details',
  'document_versions', 'label_assignments', 'labels', 'mailsend_phrases', 'meeting_agenda', 'meeting_details', 'meeting_minutes',
  'meeting_participants', 'milestone_decisions', 'people', 'people_aliases', 'portfolio_arbitrations', 'portfolio_criteria',
  'portfolio_programs', 'portfolio_project_class', 'portfolio_request_decisions', 'portfolio_requests', 'portfolio_scores',
  'progress_reports', 'project_baselines', 'project_phases', 'resources_assignments', 'resources_capacities', 'resources_rates',
  'survey_defs', 'survey_responses', 'timesheets_entries', 'timesheets_remaining', 'timesheets_visas', 'ui_preferences',
  'workcal_team_days',
];

const nomOuvert = (page: Page) => page.locator('.sidebar-ws-name');
const recent = (page: Page, dossier: string) => page.locator('.recent-open').filter({ has: page.locator('.recent-path').getByText(dossier, { exact: true }) });
const copiesAvantMiseAJour = (espace: string) => {
  const dossier = join(espace, 'files', 'backup', 'auto');
  return existsSync(dossier) ? readdirSync(dossier).filter((f) => /^avant-migration-.+\.posbackup$/.test(f)).map((f) => join(dossier, f)) : [];
};

/**
 * L'Espace de travail retenu s'ouvre au lancement, sans son mot de passe. Sans trousseau du système (essais sous Linux), la mise à jour
 * demande d'abord le coffre du poste : il est déverrouillé, puis l'Espace de travail est choisi dans la liste de l'accueil.
 */
async function attendreOuverture(page: Page, dossier: string, nom: string): Promise<void> {
  const coffre = page.getByRole('alert').filter({ hasText: 'Le coffre applicatif est verrouillé' });
  await expect(nomOuvert(page).or(coffre).first()).toBeVisible({ timeout: 3 * MINUTE });
  if (await coffre.isVisible()) {
    expect(INSTALLEE, 'sous Windows, le trousseau du système suffit : rien n’est à déverrouiller').toBe(false);
    await ensureTestVault(page);
    await recent(page, dossier).click();
  }
  await expect(nomOuvert(page)).toHaveText(nom, { timeout: 3 * MINUTE });
  await expect(page.locator('[data-workspace-key-prompt]')).toHaveCount(0);
}

/** Restaure une sauvegarde par l'écran de l'accueil dans un nouveau dossier, puis ouvre l'Espace de travail restauré. */
async function restaurer(page: Page, sauvegarde: { fichier: string; motDePasse?: string }, dossier: string, copie: boolean): Promise<void> {
  await page.getByRole('button', { name: 'Restaurer une sauvegarde…' }).first().click();
  const fenetre = page.getByRole('dialog', { name: 'Restaurer une sauvegarde' });
  await fenetre.getByLabel('Fichier de sauvegarde').fill(sauvegarde.fichier);
  await fenetre.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
  if (sauvegarde.motDePasse) {
    await fenetre.getByLabel('Mot de passe de la sauvegarde').fill(sauvegarde.motDePasse);
    await fenetre.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
  }
  await expect(fenetre.getByText('Sauvegarde valide.')).toBeVisible({ timeout: MINUTE });
  await expect(fenetre.getByRole('radio', { name: 'Comme copie' })).toBeChecked();
  if (!copie) await fenetre.getByRole('radio', { name: 'À l’identique' }).check();
  await fenetre.getByLabel('Dossier du nouvel Espace de travail').fill(dossier);
  await fenetre.getByRole('button', { name: 'Restaurer', exact: true }).click();
  const faite = page.getByRole('dialog', { name: 'Espace de travail restauré' });
  await expect(faite).toBeVisible({ timeout: 2 * MINUTE });
  await faite.getByRole('button', { name: 'Ouvrir l’Espace de travail restauré' }).click();
  const motDePasse = faite.getByLabel('Mot de passe de l’Espace de travail');
  await expect(motDePasse.or(nomOuvert(page)).first()).toBeVisible({ timeout: MINUTE });
  await expect(motDePasse, 'ce poste a gardé la clé : le mot de passe n’est pas redemandé').toHaveCount(0);
  await expect(nomOuvert(page)).toHaveText(copie ? `${NOM} (copie)` : NOM, { timeout: MINUTE });
}
const changerDEspace = async (page: Page) => {
  await page.getByTitle('Changer d’Espace de travail').click();
  await expect(page.locator('.recent-open').first()).toBeVisible({ timeout: MINUTE });
};

test('la version 2 installée par-dessus la version principale garde ce qui y a été saisi, et le retour en arrière est possible', async () => {
  test.skip(!AVANT || !APRES, 'POS_MAJ_AVANT et POS_MAJ_APRES (deux installateurs sous Windows, deux dossiers de sources construites ailleurs) ne sont pas donnés');
  test.setTimeout((INSTALLEE ? 45 : 8) * MINUTE);
  const s = sandbox();
  const espace = join(s.workspaces, NOM);
  // Rangée hors de l'Espace de travail, comme le guide le conseille.
  mkdirSync(join(s.root, 'sauvegardes'));
  const sauvegarde = join(s.root, 'sauvegardes', 'avant la version 2.posbackup');
  let app: ElectronApplication | undefined;
  let page!: Page;
  let principal: string | undefined;
  const lancer = async () => {
    ({ app, page } = await launch(s, principal ? { principal } : {}));
    page.setDefaultTimeout(20_000);
  };
  const fermer = async () => {
    await app?.close();
    app = undefined;
  };

  try {
    let codeAvant = '';
    let codeApres = '';
    let reperes!: Awaited<ReturnType<typeof peupler>>;
    let avant!: Awaited<ReturnType<typeof relever>>;
    let enVersion2!: Awaited<ReturnType<typeof relever>>;

    await test.step('a. version principale : un Espace de travail protégé, peuplé, relevé et sauvegardé', async () => {
      principal = await poser(AVANT!);
      codeAvant = codePose(principal);
      await lancer();
      await page.getByLabel('Nom de l’Espace de travail').fill(NOM);
      await page.getByLabel('Dossier de l’Espace de travail').fill(espace);
      await page.locator('#ws-password').fill(MOT_DE_PASSE);
      await page.locator('#ws-password2').fill(MOT_DE_PASSE);
      await page.locator('#ws-remember').check();
      await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
      await expect(nomOuvert(page)).toHaveText(NOM, { timeout: MINUTE });
      await ensureTestVault(page);
      reperes = await peupler(page, join(s.root, 'fichiers'));
      await choisirTheme(page, 'sombre');
      await appelPont(page, 'backup.create', { destination: sauvegarde, password: MOT_DE_LA_SAUVEGARDE });
      avant = await relever(page);
      // Le relevé voit bien ce qui a été saisi : sans cela, deux relevés vides seraient égaux.
      expect((avant['PORTAIL · fiches'] as Item[]).length).toBeGreaterThan(7);
      expect((avant['journal'] as HistoryEvent[]).length).toBeGreaterThan(60);
      expect(avant['scellement']).toMatchObject({ ok: true, missing: 0, altered: 0, unchained: 0 });
      const lignes = lignesParTable(avant);
      expect([...REMPLIES, ...('flows' in lignes ? COMPLETEES : [])].filter((t) => !lignes[t]), 'tables que l’essai dit comparer, et qui sont vides').toEqual([]);
      const vides = Object.keys(lignes).filter((t) => lignes[t] === 0);
      console.log(`[mise-a-jour] ${vides.length} tables vides sur ${Object.keys(lignes).length}, non éprouvées par ce parcours : ${vides.join(', ')}`);
      expect(Object.values(avant)).toEqual(expect.arrayContaining([reperes.piece, ...reperes.versions, 'sombre']));
      await fermer();
    });

    await test.step('b. version 2 posée pendant que la version principale est ouverte', async () => {
      await lancer();
      await expect(nomOuvert(page)).toHaveText(NOM, { timeout: MINUTE });
      expect.soft(dire(comparer(avant, await relever(page), true)), 'rouvrir la version principale ne change rien').toEqual([]);
      if (INSTALLEE) {
        // La clé du poste n'est rangée sur le disque que quelques secondes après le premier lancement (voir `arretBrutal`).
        const cle = join(reglagesDuPoste(s), 'Local State');
        await expect.poll(() => existsSync(cle) && readFileSync(cle, 'utf8').includes('encrypted_key'), { timeout: MINUTE }).toBe(true);
        // L'installateur arrête lui-même l'application ouverte.
        [principal] = await Promise.all([poser(APRES!), app!.waitForEvent('close', { timeout: 10 * MINUTE })]);
        app = undefined;
      } else {
        await fermer();
        principal = await poser(APRES!);
      }
      codeApres = codePose(principal);
      expect(codeApres, 'le programme a été remplacé').not.toBe(codeAvant);
    });

    await test.step('c. version 2 : la saisie est là, une copie d’avant est gardée, et une tâche s’écrit', async () => {
      expect(copiesAvantMiseAJour(espace)).toEqual([]);
      await lancer();
      const phases = await suivreOuverture(page);
      await attendreOuverture(page, espace, NOM);
      // Ouvert tout seul au lancement, l'écran de la mise à jour peut être passé avant que l'essai ne regarde : vérifié à l'étape f.
      if (!INSTALLEE) expect((await phases()).join('\n')).toMatch(MESSAGE_DE_LA_COPIE);
      const copies = copiesAvantMiseAJour(espace);
      expect(copies).toHaveLength(1);
      const listees = await appelPont<AutomaticBackup[]>(page, 'backup.listAutomatic');
      expect(listees.map(({ reason, valid, error }) => ({ reason, valid, error })), 'Paramètres la montre').toEqual([{ reason: 'update', valid: true, error: null }]);
      const apres = await relever(page);
      expect.soft(dire(imprevus(comparer(avant, apres), ...VOULUES)), 'ce qui a été saisi en version principale est resté le même').toEqual([]);
      await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toContainText('Refonte du portail');

      const tache = await appelPont<Item>(page, 'items.create', { projectId: reperes.portail, typeKey: 'action', title: TACHE, fields: { responsable: 'Léa Dubois', echeance: '2026-12-18' } });
      enVersion2 = await relever(page);
      await fermer();
      await lancer();
      await attendreOuverture(page, espace, NOM);
      expect.soft(dire(comparer(enVersion2, await relever(page), true)), 'rouvrir la version 2 ne refait rien').toEqual([]);
      expect((await appelPont<Item>(page, 'items.get', { id: tache.id })).title).toBe(TACHE);
      expect(copiesAvantMiseAJour(espace)).toEqual(copies);
      await fermer();
    });

    const misAJour = empreintesDuDossier(espace);
    await test.step('d. version principale reposée : elle refuse l’Espace de travail plus récent et n’y change rien', async () => {
      principal = await poser(AVANT!);
      expect(codePose(principal)).toBe(codeAvant);
      await lancer();
      const refus = page.getByRole('alert').filter({ hasText: 'créé ou modifié par une version plus récente du logiciel' });
      await expect(refus.filter({ hasText: 'Le dernier Espace de travail utilisé n’a pas pu être rouvert.' })).toBeVisible({ timeout: MINUTE });
      await ensureTestVault(page);
      await recent(page, espace).click();
      await expect(refus.filter({ hasNotText: 'n’a pas pu être rouvert' })).toBeVisible({ timeout: MINUTE });
      await expect.poll(() => existsSync(join(espace, VERROU)), { message: 'le refus rend le verrou' }).toBe(false);
      await expect(nomOuvert(page)).toHaveCount(0);
      expect(empreintesDuDossier(espace)).toEqual(misAJour);
    });

    await test.step('e. version principale : la copie d’avant la mise à jour, puis la sauvegarde manuelle, se restaurent', async () => {
      await restaurer(page, { fichier: copiesAvantMiseAJour(espace)[0]! }, join(s.workspaces, 'Copie d’avant'), true);
      expect.soft(dire(imprevus(comparer(avant, await relever(page), true), ...COMME_COPIE)), 'copie d’avant la mise à jour').toEqual([]);
      await changerDEspace(page);
      await restaurer(page, { fichier: sauvegarde, motDePasse: MOT_DE_LA_SAUVEGARDE }, join(s.workspaces, 'Sauvegarde reprise'), false);
      expect.soft(dire(imprevus(comparer(avant, await relever(page), true), ...A_L_IDENTIQUE)), 'sauvegarde manuelle').toEqual([]);
      await fermer();
      expect(empreintesDuDossier(espace)).toEqual(misAJour);
    });

    await test.step('f. version 2 reposée : l’Espace de travail mis à jour s’ouvre toujours, avec la tâche', async () => {
      principal = await poser(APRES!);
      expect(codePose(principal)).toBe(codeApres);
      await lancer();
      // La version 2 rouvre le dernier Espace de travail, celui que la version principale vient de restaurer, et le met à jour lui aussi.
      await attendreOuverture(page, join(s.workspaces, 'Sauvegarde reprise'), NOM);
      expect.soft(dire(imprevus(comparer(avant, await relever(page)), ...VOULUES, ...A_L_IDENTIQUE)), 'sauvegarde reprise, mise à jour').toEqual([]);
      // Mise à jour déclenchée d'ici, sur l'application installée aussi : le message qui explique la copie de sécurité se voit à coup sûr.
      await changerDEspace(page);
      const phases = await suivreOuverture(page);
      await recent(page, join(s.workspaces, 'Copie d’avant')).click();
      await expect(nomOuvert(page)).toHaveText(`${NOM} (copie)`, { timeout: MINUTE });
      expect((await phases()).join('\n')).toMatch(MESSAGE_DE_LA_COPIE);
      expect.soft(dire(imprevus(comparer(avant, await relever(page)), ...VOULUES, ...COMME_COPIE)), 'copie d’avant, mise à jour').toEqual([]);
      await changerDEspace(page);
      await recent(page, espace).click();
      await expect(nomOuvert(page)).toHaveText(NOM, { timeout: MINUTE });
      expect.soft(dire(comparer(enVersion2, await relever(page), true)), 'Espace de travail mis à jour').toEqual([]);
      expect(copiesAvantMiseAJour(espace)).toHaveLength(1);
    });
  } finally {
    await app?.close().catch(() => undefined);
  }
});
