// Contrôle du guide utilisateur (chantier S) : liens relatifs et images.
// Usage : node docs/guide/verifier-guide.mjs [--sans-images]
// L'option --sans-images ignore la comparaison avec test-results/screens (utile en intégration continue, où les captures
// ne sont pas produites) ; sans l'option, cette comparaison n'a lieu que si le dossier existe.
// - chaque lien ou image relatif d'un fichier .md de docs/guide ou de docs/guide/studio existe, et son ancre (#…) désigne un titre du fichier
//   visé (MC40-S-4) ;
// - chaque image de docs/guide/images est citée au moins une fois ;
// - chaque capture citée existe aussi dans test-results/screens (en .png) si ce dossier est présent (captures à jour) ;
// - le poids total des images reste sous 4 Mio, soit 4 × 1024 × 1024 octets (3 Mio jusqu'au 29/12/2026, relevé par D-1180 ;
//   unité confirmée par la coordination, MC25-S-2) ;
// - l'état de chaque UC recopié dans l'annexe technique etats.md est identique à celui de docs/STATUS.md (MC13-S-1),
//   et etats.md cite sa date de copie de STATUS.md ;
// - le guide utilisateur (tout ce que l'Aide montre, et README.md) ne garde aucune trace de la conception (choix du
//   propriétaire du 21/12/2026, audit NOV-15) : ni numéro de décision ou de cas d'usage, ni état de vérification, ni nom
//   d'essai, de chantier ou de mandat, ni renvoi à STATUS.md ; l'état des fonctions reste dans etats.md, pour l'équipe ;
// - quelques messages du produit cités par le guide sont retrouvés dans le chapitre et dans leur fichier source
//   (MC42-S-4).
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const guide = dirname(fileURLToPath(import.meta.url));
const racine = resolve(guide, '..', '..');
const sansImages = process.argv.includes('--sans-images');
const ecrans = join(racine, 'test-results', 'screens');
const erreurs = [];
const citees = new Set();

// Extraction Windows en CRLF (core.autocrlf=true) : les lignes lues sont normalisées, sinon les titres en fin de
// ligne `\r` ne sont pas reconnus comme ancres (reprise locale, 2026-10-07).
const lire = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

// Identifiants des titres d'un fichier .md, selon la règle de GitHub (minuscules ; ni ponctuation ni symboles ; espaces en
// tirets ; « -1 », « -2 » pour les doublons) : sert au contrôle des ancres des liens internes (MC40-S-4).
function ancres(fichier) {
  const vus = new Map();
  const ids = new Set();
  let code = false;
  for (const ligne of lire(fichier).split('\n')) {
    if (ligne.startsWith('```')) code = !code;
    const t = !code && /^#{1,6}\s+(.*)$/.exec(ligne);
    if (!t) continue;
    // Texte du titre tel que GitHub le rend : sans « # » fermants, liens réduits à leur texte, sans emphase (MC41-S-3).
    const rendu = t[1]
      .replace(/\s+#+\s*$/, '')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/(\*\*|__|\*|_|`)(.+?)\1/g, '$2');
    const base = rendu.trim().toLowerCase().replace(/[^\p{L}\p{N}\p{M} _-]/gu, '').replace(/ /g, '-');
    const n = vus.get(base) ?? 0;
    vus.set(base, n + 1);
    ids.add(n ? `${base}-${n}` : base);
  }
  return ids;
}

/** Pages du guide, celles du Studio comprises ; un lien ou une image est relatif au dossier de sa page. */
const pages = [guide, join(guide, 'studio')].flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.md')).map((f) => join(d, f)));
for (const page of pages) {
  const nom = relative(guide, page).replaceAll('\\', '/');
  const texte = lire(page);
  for (const m of texte.matchAll(/!?\[[^\]]*\]\(([^)\s]+)\)/g)) {
    const [cible, ancre] = m[1].split('#');
    if (/^[a-z]+:/i.test(m[1])) continue;
    const chemin = cible ? resolve(dirname(page), cible) : page;
    if (ancre !== undefined && existsSync(chemin) && chemin.endsWith('.md')) {
      let lue = null;
      try {
        lue = decodeURIComponent(ancre);
      } catch {
        erreurs.push(`${nom} : ancre mal encodée « ${m[1]} »`);
      }
      if (lue !== null && !ancres(chemin).has(lue)) erreurs.push(`${nom} : ancre introuvable « ${m[1]} »`);
    }
    if (!cible) continue;
    if (!existsSync(chemin)) erreurs.push(`${nom} : lien introuvable « ${m[1]} »`);
    if (dirname(chemin) === join(guide, 'images')) {
      citees.add(basename(chemin));
      if (!sansImages && existsSync(ecrans) && !existsSync(join(ecrans, basename(chemin).replace(/\.webp$/, '.png')))) {
        erreurs.push(`${nom} : « ${cible} » n'est plus produite par les e2e (absente de test-results/screens)`);
      }
    }
  }
}

const images = existsSync(join(guide, 'images')) ? readdirSync(join(guide, 'images')) : [];
for (const image of images) {
  if (!citees.has(image)) erreurs.push(`images/${image} : image jamais citée`);
}

const poids = images.reduce((t, f) => t + statSync(join(guide, 'images', f)).size, 0);
if (poids > 4 * 1024 * 1024) erreurs.push(`images : ${(poids / 1024 / 1024).toFixed(2)} Mio, au-delà de 4 Mio`);

// Tableau des UC : celui dont l'en-tête commence par `entete` ; colonne repérée par le titre `colonne` (MC14-S-1).
const cellules = (ligne) => ligne.replace(/\\\|/g, '\u0000').split('|').slice(1, -1).map((c) => c.trim().replace(/\u0000/g, '|'));
function etatsUc(fichier, entete, colonne, texte = lire(fichier)) {
  const lignes = texte.split('\n');
  const debut = lignes.findIndex((l) => l.startsWith(entete));
  if (debut < 0) {
    erreurs.push(`${fichier} : tableau « ${entete} » introuvable`);
    return new Map();
  }
  const titres = cellules(lignes[debut]);
  const rang = titres.indexOf(colonne);
  if (rang < 0) erreurs.push(`${fichier} : colonne « ${colonne} » introuvable dans « ${entete} »`);
  const etats = new Map();
  for (const ligne of lignes.slice(debut + 2)) {
    if (!ligne.startsWith('|')) break;
    const c = cellules(ligne);
    if (c.length !== titres.length) erreurs.push(`${fichier} : ligne « ${c[0]} » de ${c.length} colonnes au lieu de ${titres.length}`);
    if (etats.has(c[0])) erreurs.push(`${fichier} : ${c[0]} en double`);
    etats.set(c[0], c[rang]);
  }
  return etats;
}
const statut = etatsUc(join(racine, 'docs', 'STATUS.md'), '| UC | Intitulé |', 'État');
const recopie = etatsUc(join(guide, 'etats.md'), '| UC | Intitulé |', 'État dans `STATUS.md`');
if (statut.size === 0) erreurs.push('STATUS.md : aucune ligne de cas d’usage reconnue');
// Identifiants attendus : ceux cités en première colonne d'une ligne de STATUS.md (MC16-S-1, ensembles et non nombre
// de lignes) ; un UC cité ailleurs mais absent du tableau des cas d'usage (tableau coupé, en-tête changé) est signalé.
const cites = new Set(lire(join(racine, 'docs', 'STATUS.md')).split('\n')
  .map((l) => /^\|\s*\**(UC-\d+)\**\s*\|/.exec(l)?.[1]).filter(Boolean));
for (const uc of cites) if (!statut.has(uc)) erreurs.push(`STATUS.md : ${uc} cité hors du tableau des cas d’usage`);
if (statut.size < 42) erreurs.push(`STATUS.md : ${statut.size} cas d’usage dans le tableau, moins que le périmètre UC-01 à UC-42`);
if (recopie.size !== statut.size) erreurs.push(`etats.md : ${recopie.size} lignes au lieu de ${statut.size} (STATUS.md)`);
for (const [uc, etat] of statut) {
  if (!recopie.has(uc)) erreurs.push(`etats.md : ${uc} absent`);
  else if (recopie.get(uc) !== etat) erreurs.push(`etats.md : ${uc} « ${recopie.get(uc)} » ≠ STATUS.md « ${etat} » (recopier : node docs/guide/recopier-etats.mjs)`);
}
for (const uc of recopie.keys()) if (!statut.has(uc)) erreurs.push(`etats.md : ${uc} absent de STATUS.md`);

// Apostrophes, gras et blancs normalisés avant les comparaisons de citations.
const norme = (t) => t.replace(/[’']/g, "'").replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();

// Guide utilisateur sans trace de la conception (NOV-15, choix du propriétaire du 21/12/2026). Un libellé d'écran qui contient
// « vérifié » (« Sauvegarde créée et vérifiée ») reste permis : seules les mentions d'état de vérification sont refusées.
// « Journal de chantier » est le nom d'une rubrique (D-1340), seul emploi permis du mot.
const TRACES = [
  [/\bD-\d+/, 'numéro de décision'],
  [/\bUC-\d+/, 'numéro de cas d’usage'],
  [/\be2e\b|\.spec\.ts\b|essais? unitaires?|parcours automatiques?/i, 'nom ou mention d’essai'],
  [/STATUS\.md|copie du \d{4}-\d{2}-\d{2}/, 'renvoi à STATUS.md'],
  [/vérifiée? sous (Linux|Windows)|(Windows|Linux) non vérifié|non vérifiée? de bout en bout|simulé seulement|Intégré, non vérifié/i, 'état de vérification'],
  [/Paragraphe du (chantier|mandat)|(?<![Jj]ournal de )\bchantiers?\b|\bmandats?\b|\btranches? [A-Za-z0-9]|\bORCH\b/, 'note de conception'],
  [/\(ancien écran|image à refaire|capture à refaire/i, 'note sur une capture'],
];
const pagesGuide = [
  ...readdirSync(guide).filter((f) => /^(\d\d-.*|README|LEXIQUE|SERVEUR-EQUIPE|MODELES-RGPD)\.md$/.test(f)),
  ...(existsSync(join(guide, 'studio')) ? readdirSync(join(guide, 'studio')).filter((f) => f.endsWith('.md')).map((f) => `studio/${f}`) : []),
  // Fiches à remettre au service informatique, lues aussi dans l'Aide.
  '../exploitation/microsoft-365-dsi.md',
  '../exploitation/google-administrateur.md',
];
for (const nom of pagesGuide) {
  lire(join(guide, nom))
    .split('\n')
    .forEach((ligne, i) => {
      for (const [motif, quoi] of TRACES) {
        const m = motif.exec(ligne);
        if (m) erreurs.push(`${nom}:${i + 1} : ${quoi} dans le guide utilisateur (« ${m[0]} »)`);
      }
    });
}

// Citations de messages du produit (MC42-S-4) : chaque extrait doit figurer dans le chapitre et dans le fichier source
// (blancs et apostrophes normalisés). Une citation modifiée d'un côté ou de l'autre fait échouer le contrôle.
const citationsCode = [
  // [chapitre, fichier source, extrait, repère facultatif : l'extrait est cherché dans la seule déclaration qui suit
  // ce repère, jusqu'à la fin de l'instruction (MC43-S-2)]
  ['08-documents-modeles.md', 'src/renderer/features/documents/TemplatesPage.tsx', 'Partir d’un exemple fourni'],
  ['08-documents-modeles.md', 'src/renderer/features/documents/TemplatesPage.tsx', 'Ajouter à mes modèles'],
  ['08-documents-modeles.md', 'src/renderer/features/documents/TemplatesPage.tsx', '<option value="library">Bibliothèque générique de l’Espace de travail', null, '**Afficher** de la liste, à « Bibliothèque générique de l’Espace de travail »'],
  ['08-documents-modeles.md', 'src/renderer/features/documents/TemplatesPage.tsx', '<option value="all">Tous les modèles', null, 'Tous les modèles'],
  ['08-documents-modeles.md', 'src/renderer/features/documents/TemplatesPage.tsx', '<option value="none">Sans méthode', null, 'Sans méthode'],
  ['08-documents-modeles.md', 'src/renderer/features/documents/TemplatesPage.tsx', '<FormField label="Afficher" htmlFor="documents-filter"', null, 'Afficher'],
  // Destination « Bibliothèque générique de l’Espace de travail » du dialogue Copier… (MC46-S-1, extrait retiré à tort par 2f2650b).
  ['08-documents-modeles.md', 'src/renderer/features/documents/TemplateView.tsx', "setTarget('library')} /> Bibliothèque générique de l’Espace de travail", null, '**Copier…** propose aussi la destination « Bibliothèque générique de l’Espace de travail »'],
  // Bouton du pied de l'aperçu d'un modèle fourni.
  ['08-documents-modeles.md', 'src/renderer/features/documents/TemplatesPage.tsx', 'onClick={() => void add(open.key)}> Ajouter à mes modèles', null, 'Ajouter à mes modèles'],
  // Lot U1 du chantier U (MC71) : libellés visibles décrits par le guide.
  ['01-installer-demarrer.md', 'src/renderer/features/projects/GettingStarted.tsx', '<h2 id="cockpit-start-h">Commencez par</h2>', null, '**Commencez par**'],
  ['01-installer-demarrer.md', 'src/renderer/components/toast.tsx', 'onClick={clearAll}> Tout fermer', null, '**Tout fermer**'],
  ['01-installer-demarrer.md', 'src/renderer/features/projects/NewProjectWizard.tsx', '<FormField label="Description" htmlFor="np-desc"', null, '**Description**'],
  ['04-projets-vues.md', 'src/renderer/features/projects/ProjectPage.tsx', 'label={<>Autre élément…<span className="sr-only">', null, '**Autre élément…**'],
  // Fiche qui s'enregistre seule (ERG-07) : la phrase du bas et le bouton de retour en arrière.
  ['04-projets-vues.md', 'src/renderer/features/projects/item-save-text.ts', 'Enregistré à'],
  ['04-projets-vues.md', 'src/renderer/features/projects/item-save-text.ts', "UNDO_LABEL = 'Annuler la dernière modification'", null, '**Annuler la dernière modification**'],
  ['04-projets-vues.md', 'src/renderer/components/overdue.tsx', 'undefined}>En retard</span>', null, '**En retard**'],
  ['07-portefeuille.md', 'src/renderer/features/portfolio/IndicatorsPanel.tsx', '<summary>Comment est-ce calculé ?</summary>', null, 'Comment est-ce calculé ?'],
  ['09-reunions-enregistrements.md', 'src/renderer/features/meetings/MeetingView.tsx', 'Marquer la réunion comme tenue'],
  ['09-reunions-enregistrements.md', 'src/renderer/features/meetings/MeetingView.tsx', 'Changer le statut dans « Fiche et statut »'],
  // Accueil d'un poste neuf (NOV-15 : noms d'écran cités par le chapitre 1, audit du 21/12/2026).
  ['01-installer-demarrer.md', 'src/renderer/shell/Welcome.tsx', "'Créer mon Espace de travail'", null, '**Créer mon Espace de travail**'],
  ['01-installer-demarrer.md', 'src/renderer/shell/Welcome.tsx', "'J’ai déjà un Espace de travail'", null, '**J’ai déjà un Espace de travail**'],
  ['01-installer-demarrer.md', 'src/renderer/shell/Welcome.tsx', "'Ouvrir un autre Espace de travail ou en créer un'", null, '**Ouvrir un autre Espace de travail ou en créer un**'],
  ['01-installer-demarrer.md', 'src/renderer/shell/Welcome.tsx', 'Changer l’emplacement</summary>', null, '**Changer l’emplacement**'],
  ['01-installer-demarrer.md', 'src/renderer/shell/Welcome.tsx', 'label="Votre nom"', null, '**Votre nom**'],
  ['01-installer-demarrer.md', 'src/renderer/shell/Welcome.tsx', 'Mot de passe oublié ?</summary>', null, '**Mot de passe oublié ?**'],
];
/** Texte où chercher : tout le fichier, ou la déclaration qui suit `repere` (jusqu'à la première fin d'instruction). */
function portee(texte, repere) {
  if (!repere) return texte;
  const i = texte.indexOf(repere);
  if (i < 0) return '';
  const fin = texte.slice(i).search(/;\s*\n|\n\}/);
  return fin < 0 ? texte.slice(i) : texte.slice(i, i + fin + 1);
}
// Cinquième élément facultatif : texte cherché dans le chapitre quand l'extrait du code est plus précis (balise d'une
// option, d'un champ : MC45-S-3), pour ne pas valider un libellé présent ailleurs dans le même fichier ; il porte aussi
// le contexte de la phrase du guide quand deux phrases citent le même libellé (MC47-S-1).
for (const [chapitre, source, extrait, repere, texteGuide] of citationsCode) {
  const dans = (fichier, rep, cherche) => existsSync(fichier) && norme(portee(lire(fichier).replace(/^>\s?/gm, ''), rep)).includes(norme(cherche));
  if (!dans(join(guide, chapitre), null, texteGuide ?? extrait)) erreurs.push(`${chapitre} : citation du produit absente : « ${texteGuide ?? extrait} »`);
  if (!dans(join(racine, source), repere, extrait)) {
    erreurs.push(`${source}${repere ? ` (${repere})` : ''} : citation du guide (${chapitre}) absente du produit : « ${extrait} »`);
  }
}

// Date de la copie de STATUS.md : une citation attendue par fichier, une seule date dans tout le guide.
const formes = [[/^etats\.md$/, /Source : `docs\/STATUS\.md`, copie du (\d{4}-\d{2}-\d{2})/g]];
const dates = new Map();
for (const nom of readdirSync(guide).filter((f) => f.endsWith('.md'))) {
  const forme = formes.find(([fichier]) => fichier.test(nom));
  if (!forme) continue;
  const trouvees = [...lire(join(guide, nom)).matchAll(forme[1])].map((m) => m[1]);
  if (trouvees.length === 0) erreurs.push(`${nom} : date de copie de STATUS.md absente`);
  for (const d of trouvees) dates.set(d, [...(dates.get(d) ?? []), nom]);
}
if (dates.size > 1) {
  erreurs.push(`dates de copie de STATUS.md différentes : ${[...dates].map(([d, f]) => `${d} (${f.join(', ')})`).join(' ; ')}`);
}

if (erreurs.length) {
  console.error(erreurs.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Guide : liens et images valides (${citees.size} images citées, ${(poids / 1024 / 1024).toFixed(2)} Mio ; ${statut.size} états identiques à STATUS.md dans etats.md ; ${pagesGuide.length} pages sans trace de conception ; ${citationsCode.length} extraits du produit retrouvés ; copie du ${[...dates.keys()][0]}${sansImages ? ' ; sans comparaison aux captures' : ''}).`);
}
