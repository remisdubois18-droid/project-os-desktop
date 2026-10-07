// Contrôle du guide utilisateur (chantier S) : liens relatifs et images.
// Usage : node docs/guide/verifier-guide.mjs
// - chaque lien ou image relatif d'un fichier .md de docs/guide existe, et son ancre (#…) désigne un titre du fichier
//   visé (MC40-S-4) ;
// - chaque image de docs/guide/images est citée au moins une fois ;
// - chaque capture citée existe aussi dans test-results/screens (en .png) si ce dossier est présent (captures à jour) ;
// - le poids total des images reste sous 3 Mio, soit 3 × 1024 × 1024 octets (condition d'intégration MC10-S-3 ; unité
//   confirmée par la coordination, MC25-S-2) ;
// - l'état de chaque UC recopié dans etats.md est identique à celui de docs/STATUS.md (MC13-S-1 : guide aligné) ;
// - chaque chapitre, README.md et etats.md citent le même commit de référence de STATUS.md, connu de git, dont le
//   tableau des états est identique à celui de docs/STATUS.md (MC27-S-2) ; les citations secondaires d'etats.md
//   donnent la même valeur et la date de la copie écrite dans README.md est celle du commit, en UTC (MC28-S-1, S-2) ;
// - dans un chapitre, chaque citation « … » d'un bloc (ligne de tableau ou paragraphe) qui nomme `STATUS.md` se
//   retrouve dans la ligne de STATUS.md du dernier UC cité avant elle dans le bloc (le premier du bloc sinon ; tout
//   STATUS.md si aucun) ; une citation de deux mots au plus est cherchée dans la seule colonne « État » de cet UC, et
//   refusée si le bloc ne cite aucun UC ;
//   « … » dans la citation sépare des morceaux à retrouver dans l'ordre ; une citation ouverte et non fermée est
//   signalée (MC33-S-4, MC34-S-1, MC35-S-1) ;
// - quelques messages du produit cités par le guide sont retrouvés dans le chapitre et dans leur fichier source
//   (MC42-S-4).
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const guide = dirname(fileURLToPath(import.meta.url));
const racine = resolve(guide, '..', '..');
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

for (const nom of readdirSync(guide).filter((f) => f.endsWith('.md'))) {
  const texte = lire(join(guide, nom));
  for (const m of texte.matchAll(/!?\[[^\]]*\]\(([^)\s]+)\)/g)) {
    const [cible, ancre] = m[1].split('#');
    if (/^[a-z]+:/i.test(m[1])) continue;
    const chemin = cible ? resolve(guide, cible) : join(guide, nom);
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
    if (cible.startsWith('images/') && !cible.endsWith('/')) {
      citees.add(cible.slice('images/'.length));
      if (existsSync(ecrans) && !existsSync(join(ecrans, cible.slice('images/'.length).replace(/\.webp$/, '.png')))) {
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
if (poids > 3 * 1024 * 1024) erreurs.push(`images : ${(poids / 1024 / 1024).toFixed(2)} Mio, au-delà de 3 Mio`);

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
const statut = etatsUc(join(racine, 'docs', 'STATUS.md'), '| UC | Intitulé court |', 'État');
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
  else if (recopie.get(uc) !== etat) erreurs.push(`etats.md : ${uc} « ${recopie.get(uc)} » ≠ STATUS.md « ${etat} »`);
}
for (const uc of recopie.keys()) if (!statut.has(uc)) erreurs.push(`etats.md : ${uc} absent de STATUS.md`);

// Citations de STATUS.md dans les chapitres (MC33-S-4). Apostrophes, gras et blancs normalisés avant la comparaison.
const norme = (t) => t.replace(/[’']/g, "'").replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
const texteStatut = lire(join(racine, 'docs', 'STATUS.md'));
const lignesUc = new Map(texteStatut.split('\n').map((l) => [/^\|\s*\**(UC-\d+)\**\s*\|/.exec(l)?.[1], norme(l)]).filter(([uc]) => uc));
/** Position de `morceau` dans `source` à partir de `depuis`, sans lettre collée avant ni après (« X4 fait » ≠ « X4 faite »). */
function trouve(source, morceau, depuis) {
  const lettre = /[\p{L}\p{N}]/u;
  for (let k = source.indexOf(morceau, depuis); k >= 0; k = source.indexOf(morceau, k + 1)) {
    const avant = source[k - 1] ?? ' ';
    const apres = source[k + morceau.length] ?? ' ';
    if (!(lettre.test(morceau[0]) && lettre.test(avant)) && !(lettre.test(morceau.at(-1)) && lettre.test(apres))) return k;
  }
  return -1;
}
/** Citations de premier niveau entre guillemets français d'un bloc (imbrications comprises), avec leur position. */
function citations(bloc, nom) {
  const trouvees = [];
  let profondeur = 0;
  let debut = -1;
  for (let j = 0; j < bloc.length; j++) {
    if (bloc[j] === '«' && profondeur++ === 0) debut = j;
    if (bloc[j] === '»' && profondeur > 0 && --profondeur === 0) trouvees.push({ texte: bloc.slice(debut + 1, j), position: debut });
  }
  if (profondeur > 0) erreurs.push(`${nom} : citation ouverte et non fermée : « ${bloc.slice(debut + 1, debut + 60)}…`);
  return trouvees;
}
// Blocs : chaque ligne de tableau, sinon chaque paragraphe (lignes jointes, citations sur plusieurs lignes comprises).
// Seuls les blocs qui nomment `STATUS.md` (hors en-tête du commit de référence) sont contrôlés (MC33-S-4, MC34-S-1).
let nbCitations = 0;
for (const nom of readdirSync(guide).filter((f) => /^(\d\d-.*|README)\.md$/.test(f))) {
  const blocs = [];
  let courant = [];
  for (const ligne of lire(join(guide, nom)).split('\n')) {
    if (ligne.startsWith('|')) {
      if (courant.length) blocs.push(courant.join(' '));
      courant = [];
      blocs.push(ligne);
    } else if (!ligne.replace(/^>\s?/, '').trim()) {
      if (courant.length) blocs.push(courant.join(' '));
      courant = [];
    } else courant.push(ligne.replace(/^>\s?/, ''));
  }
  if (courant.length) blocs.push(courant.join(' '));
  for (const bloc of blocs) {
    if (!bloc.includes('`STATUS.md`') || /État \(source : `STATUS\.md`, commit/.test(bloc)) continue;
    for (const { texte, position } of citations(bloc, nom)) {
      const avant = [...bloc.slice(0, position).matchAll(/UC-\d+/g)].pop()?.[0] ?? /UC-\d+/.exec(bloc)?.[0];
      const ligneUc = avant && lignesUc.has(avant);
      // Citation courte (deux mots au plus) : cherchée dans la seule cellule « État » de l'UC, car un mot isolé se
      // retrouve presque toujours dans une longue ligne (MC35-S-1 : « intégré » → « vérifié » doit être vu).
      const courte = norme(texte).split(' ').length <= 2;
      // Bloc sans UC : une citation courte ne désigne aucun état précis (« vérifié (Linux) » figure dans beaucoup de
      // cellules) ; elle est refusée, l'UC doit être nommé (MC36-S-4).
      if (!ligneUc && courte) {
        erreurs.push(`${nom} : citation courte de STATUS.md sans UC dans le bloc : « ${norme(texte)} » (nommez l'UC)`);
        nbCitations++;
        continue;
      }
      const source = ligneUc ? (courte ? norme(statut.get(avant) ?? '') : lignesUc.get(avant)) : norme(texteStatut);
      nbCitations++;
      let depuis = 0;
      for (const morceau of norme(texte).split(/\s*…\s*/).filter(Boolean)) {
        const k = trouve(source, morceau, depuis);
        if (k < 0) {
          erreurs.push(`${nom} : citation de STATUS.md absente de ${ligneUc ? (courte ? `l'état de ${avant}` : `la ligne ${avant}`) : 'STATUS.md'} : « ${morceau} »`);
          break;
        }
        depuis = k + morceau.length;
      }
    }
  }
}
if (nbCitations === 0) erreurs.push('chapitres : aucune citation de STATUS.md reconnue');

// Citations de messages du produit (MC42-S-4) : chaque extrait doit figurer dans le chapitre et dans le fichier source
// (blancs et apostrophes normalisés). Une citation modifiée d'un côté ou de l'autre fait échouer le contrôle.
const citationsCode = [
  // [chapitre, fichier source, extrait, repère facultatif : l'extrait est cherché dans la seule déclaration qui suit
  // ce repère, jusqu'à la fin de l'instruction (MC43-S-2)]
  ['13-comptes-equipe.md', 'src/backend/modules/sync/service.ts', 'Certificat du point non reconnu (', 'function untrustedCertificateMessage'],
  ['13-comptes-equipe.md', 'src/backend/modules/sync/service.ts', 'certificat autosigné, d’une autorité interne, expiré ou à un autre nom. Rien n’a été envoyé.', 'function untrustedCertificateMessage'],
  ['13-comptes-equipe.md', 'src/backend/modules/sync/service.ts', 'Le certificat présenté par le point n’a pas l’empreinte épinglée sur ce poste', 'PIN_MISMATCH_JOIN_MESSAGE ='],
  ['13-comptes-equipe.md', 'src/renderer/features/sync/CertificateField.tsx', 'Empreinte du certificat du point (facultatif)'],
  ['13-comptes-equipe.md', 'src/renderer/features/team-setup/JoinWizard.tsx', 'Empreinte du certificat du point (facultatif)'],
  ['13-comptes-equipe.md', 'src/renderer/features/sync/PointMoveLeave.tsx', 'sans empreinte épinglée, l’identité du point est publique'],
  ['13-comptes-equipe.md', 'src/renderer/features/sync/PointMoveLeave.tsx', 'Aucune empreinte à la nouvelle adresse'],
  ['13-comptes-equipe.md', 'src/renderer/features/team-setup/JoinWizard.tsx', 'Rejoindre l’équipe'],
  ['08-documents-modeles.md', 'src/renderer/features/documents/TemplatesPage.tsx', 'Modèles fournis (exemples modifiables)'],
  ['08-documents-modeles.md', 'src/renderer/features/documents/TemplatesPage.tsx', 'Ajouter à mes modèles'],
  ['08-documents-modeles.md', 'src/renderer/features/documents/TemplatesPage.tsx', '<option value="library">Bibliothèque générique de l’espace', null, '**Afficher** de la liste, à « Bibliothèque générique de l’espace »'],
  ['08-documents-modeles.md', 'src/renderer/features/documents/TemplatesPage.tsx', '<option value="all">Tous les modèles', null, 'Tous les modèles'],
  ['08-documents-modeles.md', 'src/renderer/features/documents/TemplatesPage.tsx', '<option value="none">Sans rattachement', null, 'Sans rattachement'],
  ['08-documents-modeles.md', 'src/renderer/features/documents/TemplatesPage.tsx', '<FormField label="Afficher" htmlFor="documents-filter"', null, 'Afficher'],
  // Destination « Bibliothèque générique de l’espace » du dialogue Copier… (MC46-S-1, extrait retiré à tort par 25db282).
  ['08-documents-modeles.md', 'src/renderer/features/documents/TemplateView.tsx', "setTarget('library')} /> Bibliothèque générique de l’espace", null, '**Copier…** propose aussi la destination « Bibliothèque générique de l’espace »'],
  // Bouton du pied de l'aperçu d'un modèle fourni.
  ['08-documents-modeles.md', 'src/renderer/features/documents/TemplatesPage.tsx', 'onClick={() => void add(open.key)}> Ajouter à mes modèles', null, 'Ajouter à mes modèles'],
  // Lot U1 du chantier U (MC71) : libellés visibles décrits par le guide.
  ['01-installer-demarrer.md', 'src/renderer/features/projects/CockpitView.tsx', '<h2 id="cockpit-start-h">Commencez par</h2>', null, '**Commencez par**'],
  ['01-installer-demarrer.md', 'src/renderer/components/toast.tsx', 'onClick={onClear}> Tout fermer', null, '**Tout fermer**'],
  ['01-installer-demarrer.md', 'src/renderer/features/projects/NewProjectWizard.tsx', '<FormField label="Description" htmlFor="np-desc"', null, '**Description**'],
  ['04-projets-vues.md', 'src/renderer/features/projects/ProjectPage.tsx', 'label="Autre… ▾"', null, '**Autre… ▾**'],
  ['04-projets-vues.md', 'src/renderer/features/projects/ItemEditor.tsx', 'Selon la version enregistrée :'],
  ['04-projets-vues.md', 'src/renderer/components/overdue.tsx', 'data-overdue="true"> En retard', null, '**En retard**'],
  ['07-portefeuille.md', 'src/renderer/features/portfolio/IndicatorsPanel.tsx', '<summary>Comment est-ce calculé ?</summary>', null, 'Comment est-ce calculé ?'],
  ['09-reunions-enregistrements.md', 'src/renderer/features/meetings/MeetingView.tsx', 'Marquer la réunion comme tenue'],
  ['09-reunions-enregistrements.md', 'src/renderer/features/meetings/MeetingView.tsx', 'Changer le statut dans « Fiche et statut »'],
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

// Commit de référence (MC27-S-2) : une citation attendue par fichier, une seule valeur dans tout le guide.
const formes = [
  [/^\d\d-.*\.md$/, /État \(source : `STATUS\.md`, commit `([0-9a-f]{7,40})`\)/g],
  [/^README\.md$/, /`docs\/STATUS\.md` au commit `([0-9a-f]{7,40})`/g],
  [/^etats\.md$/, /Source : `docs\/STATUS\.md` au commit `([0-9a-f]{7,40})`/g],
];
// Citations secondaires d'etats.md (MC28-S-2) : chacune doit être présente une fois et donner la même valeur. Le point 9
// des contradictions S-1 cite un commit historique (`09cba6d`), qui n'est pas la référence : il n'est pas contrôlé ici.
const secondaires = [
  /États recopiés au commit `([0-9a-f]{7,40})`/g,
  /recopiés depuis `STATUS\.md` \(aujourd’hui à `([0-9a-f]{7,40})`\)/g,
];
const references = new Map();
for (const nom of readdirSync(guide).filter((f) => f.endsWith('.md'))) {
  const forme = formes.find(([fichier]) => fichier.test(nom));
  if (!forme) continue;
  const trouvees = [...lire(join(guide, nom)).matchAll(forme[1])].map((m) => m[1]);
  if (trouvees.length === 0) erreurs.push(`${nom} : commit de référence de STATUS.md absent`);
  if (nom === 'etats.md') {
    const texte = lire(join(guide, nom));
    for (const forme2 of secondaires) {
      const autres = [...texte.matchAll(forme2)].map((m) => m[1]);
      if (autres.length !== 1) erreurs.push(`etats.md : citation « ${forme2.source} » trouvée ${autres.length} fois au lieu d'une`);
      trouvees.push(...autres);
    }
  }
  for (const ref of trouvees) references.set(ref, [...(references.get(ref) ?? []), nom]);
}
if (references.size > 1) {
  erreurs.push(`références de STATUS.md différentes : ${[...references].map(([r, f]) => `${r} (${f.join(', ')})`).join(' ; ')}`);
} else if (references.size === 1) {
  const [ref] = references.keys();
  let ancien = null;
  try {
    ancien = execFileSync('git', ['show', `${ref}:docs/STATUS.md`], { cwd: racine, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
  } catch {
    erreurs.push(`référence ${ref} : commit inconnu de git ou sans docs/STATUS.md`);
  }
  // Date de la copie (MC28-S-1) : « au commit `ref` … le AAAA-MM-JJ » dans README.md, égale à la date UTC du commit.
  const version = /au commit `[0-9a-f]{7,40}`[^]*?, le (\d{4}-\d{2}-\d{2}) ;/.exec(lire(join(guide, 'README.md')));
  if (!version) erreurs.push('README.md : date de la copie des états absente');
  else if (ancien !== null) {
    const jour = execFileSync('git', ['log', '-1', '--date=format-local:%Y-%m-%d', '--format=%cd', ref], {
      cwd: racine, encoding: 'utf8', env: { ...process.env, TZ: 'UTC' },
    }).trim();
    if (version[1] !== jour) erreurs.push(`README.md : copie datée du ${version[1]}, commit ${ref} du ${jour} (UTC)`);
  }
  if (ancien !== null) {
    const etatsRef = etatsUc(`STATUS.md@${ref}`, '| UC | Intitulé court |', 'État', ancien);
    const ecarts = [...statut].filter(([uc, etat]) => etatsRef.get(uc) !== etat).map(([uc]) => uc);
    if (etatsRef.size !== statut.size || ecarts.length) {
      erreurs.push(`référence ${ref} : états de STATUS.md différents de l'actuel (${ecarts.join(', ') || 'nombre de lignes'})`);
    }
  }
}

if (erreurs.length) {
  console.error(erreurs.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Guide : liens et images valides (${citees.size} images citées, ${(poids / 1024 / 1024).toFixed(2)} Mio ; ${statut.size} états identiques à STATUS.md ; ${nbCitations} citations retrouvées ; ${citationsCode.length} extraits du produit retrouvés ; référence ${[...references.keys()][0]}).`);
}
