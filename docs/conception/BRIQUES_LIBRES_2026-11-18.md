# Briques libres pour la boîte à outils — évaluation du 2026-11-18 (BAO-0)

**Statut** : évaluation seulement. **Rien n'est intégré au produit**, aucun fichier de `src/`, `tests/`, `scripts/` ni
`package.json` n'a été modifié. Chaque adoption reste une décision (propriétaire ou coordination) suivie du gabarit
d'adoption de `docs/DEPENDENCIES.md` (exception de frontière, `SHIPPED`, `npm run licenses`, avis de licence livré).

**Repères** : [V] vérifié dans cette session (commande en annexe) ; [H] hypothèse ou estimation ; [P] proposition.
« Poids ajouté » = JavaScript minifié et compressé (gzip) de la page d'essai, **moins** celui de React seul (68 Kio)
pour les pages qui utilisent React (les pages ECharts, frappe-gantt, dhtmlx-gantt, Mind Elixir, bpmn-js et uPlot n'en
importent pas : leur chiffre est entier), mesuré avec esbuild 0.28 ; CSS et polices à part. Ce n'est pas la mesure du produit assemblé (Vite) [H].

**Point de départ** : inventaire du 2026-10-05 (`docs/chantiers/controle/analyse-2026-10-05-inventaire-bibliotheques.md`,
partie 2, lignes 4, 5, 8, 9) et `docs/DEPENDENCIES.md` (« Candidats notés »). Ce qui y est établi n'est pas refait ; ce
qui a changé est signalé « **Changé** ». MPXJ et l'import `.mpp` sont hors de ce chantier (IMP-MPP).

## 1. Ce qui a changé depuis l'inventaire du 2026-10-05

- **Changé [V]** versions : chart.js 4.5.1 → 4.6.1 (2026-10-22) ; recharts 3.10.1 → 3.11.0 ; SVAR React Gantt 2.7.3 →
  2.8.3 (2026-11-17) ; React Flow 12.12.0 → **13.0.2, nouvelle version majeure publiée le 2026-11-17** ; dagre 3.1.1 →
  3.1.3 ; Lexical 0.52 → 0.53 ; TipTap 3.31.4 → 3.34.0 ; elkjs 0.12.0 → 0.12.1 (licence inchangée, EPL-2.0 OU GPL-3.0) ;
  **TanStack Table passe en 9.x** (nouvelle API `useTable` + « features », l'API 8 `useReactTable` n'existe plus).
- **Nouveau [V]** : licences **transitives** relevées sur l'arbre réellement installé (et pas seulement les dépendances
  directes) ; essai réel dans un navigateur **sans réseau** ; failles de tout l'arbre installé (438 paquets).
- **Nouveau [V]** : trois composants « MIT » appellent Internet **par défaut** : SVAR (icônes et police Open Sans sur
  `cdn.svar.dev`), dhtmlx-gantt (police Inter sur `fonts.gstatic.com`, et export par `export.dhtmlx.com`), Excalidraw
  (polices sur `esm.sh`). Chacun fonctionne hors ligne une fois réglé (§ 3).
- **Changé [P]** graphiques : l'inventaire proposait chart.js (plus léger : 52 Kio contre 172). Mesure faite, ECharts
  découpé reste raisonnable pour une application locale, se traduit en français, dessine en SVG et produit une
  description accessible : il devient la proposition (§ 2.1).
- **Changé [P]** éditeur riche : l'inventaire proposait Lexical (pas d'offre payante). Les deux sont MIT et passent
  l'essai ; TipTap est en version stable 3.x, Lexical encore en 0.x : proposition revue (§ 2.4), choix final ouvert.

## 2. Tableaux par chantier

Colonnes : candidat (version) · licence (paquet ; transitives) · verdict · raison. Verdicts : **adoptable**, **à faire
relire** (point juridique ou de sécurité à trancher avant adoption), **écarté**.

### 2.1 BAO-6 — Graphiques (barres, camemberts, courbes, burndown, courbe en S)

| Candidat | Licence | Verdict | Raison |
|---|---|---|---|
| Apache ECharts 6.1.0 (+ `zrender`, `tslib`) | Apache-2.0 ; BSD-3-Clause, 0BSD (3 paquets) | **adoptable** | +172 Kio (import découpé : barres, grille, info-bulle, accessibilité, rendu SVG). Français intégré (`langFR`) ; **description accessible générée en français** sur le conteneur [V] (formulation maladroite : « C'est une carte Avec le type de Histogramme… »). Rendu SVG, donc imprimable par `printToPDF`. Aucune requête réseau, aucune faille. Une seule version stable en 12 mois (projet de la fondation Apache, mûr). Apache-2.0 : livrer le fichier `NOTICE` du paquet. |
| Chart.js 4.6.1 + react-chartjs-2 5.3.1 | MIT ; MIT (3 paquets) | **adoptable** | +52 Kio, le plus léger des complets. Dessin sur `canvas` : rien de lisible par un lecteur d'écran hors l'`aria-label` posé à la main ; un tableau de données équivalent est à prévoir. react-chartjs-2 sans version depuis 2025-10. |
| Recharts 3.11.0 | MIT ; MIT, ISC (d3), BSD-3 (38 paquets) | **adoptable** | +118 Kio. Composants React, SVG, `accessibilityLayer` (focus clavier) [V]. Très actif (12 versions en 12 mois). Pas de traduction à faire (aucun texte propre). Dépend de Redux Toolkit et immer. |
| uPlot 1.6.32 | MIT ; aucune | **écarté** | +23 Kio mais courbes seulement (pas de camembert, barres limitées) ; aucune version depuis 2025-03. Utile seulement si un graphique de séries très longues est demandé. |

**Recommandation [P]** : ECharts, importé par morceaux (`echarts/core`), rendu SVG, français intégré. Recharts en
alternative si l'équipe préfère des composants React déclaratifs. **Gain estimé [H]** : 3 à 5 jours sur BAO-6 (axes,
légendes, info-bulles, échelles, accessibilité, camembert et courbes faits par la bibliothèque ; reste à écrire : les
calculs — burndown, courbe en S — qui restent dans le noyau, et l'intégration, 1 à 2 jours).

### 2.2 BAO-3 — Gantt complet (et vue en arbre de BAO-2 dans le Gantt)

| Candidat | Licence | Verdict | Raison |
|---|---|---|---|
| SVAR React Gantt 2.8.3 | MIT (license.txt lu) ; 28 paquets, tous MIT | **adoptable** sous conditions | +88 Kio et 164 Kio de CSS. Composant React, actif (15 versions en 12 mois). Gratuit : glisser et étirer, flèches, **quatre types de liens** (`e2s`, `s2s`, `e2e`, `s2e`), sous-tâches en arbre, zoom, week-ends et fériés, virtualisation. **Payant (PRO)** : recalcul automatique avec décalage, chemin critique, marge, calendriers, lignes de base, export PDF ; les types publics exposent pourtant `criticalPath`, `schedule`, `baselines` [V] : risque de croire à une fonction gratuite. **Conditions** : (1) hors ligne : `fonts={false}` ne suffit pas, la CSS charge encore Open Sans sur `cdn.svar.dev` [V] ; fournir les polices localement ou les remplacer par celles du produit ; (2) **aucune traduction française du Gantt** (seulement `en` et `cn` ; `fr` existe pour le cœur) [V] : libellés à écrire ; (3) accessibilité : une violation « critical » `aria-valid-attr-value` à l'essai [V]. |
| frappe-gantt 1.2.2 | MIT ; aucune dépendance | **adoptable** | +13 Kio, le plus léger. Mois en français par `Intl` [V], mais le bouton « Today » reste en anglais [V] ; contraste insuffisant (68 éléments, axe) [V]. Hors React (impératif). Liens de fin à début seulement, pas de sous-tâches en arbre. Suffit pour une frise enrichie, pas pour BAO-3 complet. |
| dhtmlx-gantt 10.0.3 (Community) | MIT (LICENSE lu le 2026-10-05) ; aucune dépendance | **adoptable** sous conditions | +175 Kio et 139 Kio de CSS. **Français intégré** (`gantt.i18n.setLocale('fr')`, libellés traduits à l'essai) [V]. Mais : la CSS charge la police Inter sur Google Fonts [V] ; l'export passe par le service en ligne de DHTMLX (à ne jamais utiliser) ; recalcul, chemin critique et ressources sont PRO ; hors React. |
| gantt-task-react 0.3.9 | MIT | **écarté** | Aucune version depuis 2022-07 ; pair déclaré React 18 seulement (il s'affiche pourtant sous React 19 à l'essai [V]). |
| @wamra/gantt-task-react 0.6.17 (reprise) | MIT | **écarté** | Exige Material UI 6 en pair ; aucune version depuis 2024-11. |

**Recommandation [P]** : le recalcul des dates, les dépendances typées avec décalage, le chemin critique et la marge
**restent dans le noyau** (code maison déterministe, rejoué par la synchronisation ; `src/core/domain/step-durations.ts`) :
aucune édition gratuite ne les fournit. Pour l'affichage interactif, SVAR React Gantt, alimenté par le noyau et en
lecture d'abord, si les trois conditions sont remplies ; sinon prolonger la frise maison (`TimelineView.tsx`).
**Gain estimé [H]** : 2 à 5 jours (glisser, étirer, flèches, zoom, défilement virtuel), déduction faite de la traduction,
des polices locales, de la reprise des six fichiers e2e qui citent « Planning » et des essais de disposition (MC71, MC72).
Aucun gain sur le calcul.

### 2.3 BAO-23 — Schémas (tableau blanc, organigramme des tâches, carte mentale, BPMN)

| Candidat | Licence | Verdict | Raison |
|---|---|---|---|
| Excalidraw 0.18.1 (tableau blanc) | MIT ; **242 paquets** : MIT, ISC, Apache-2.0, BSD-3, et trois à trancher (`pako` « MIT AND Zlib », `khroma` sans champ de licence mais fichier MIT, `dompurify` « MPL-2.0 OR Apache-2.0 ») | **à faire relire** (sécurité et licences) | Fonctionne en français (`fr-FR`) [V]. **Hors ligne** : par défaut, les polices viennent de `esm.sh` [V] ; avec `EXCALIDRAW_ASSET_PATH` local, plus aucune requête [V] (14 Mio de polices, dont 13 Mio pour le chinois, retirables [H]). **Failles** : `npm audit` → 17 alertes dont 15 « high », **toutes par Excalidraw** : `nanoid` 3.3.3 épinglé, `sass` 1.51 en dépendance d'exécution (→ `chokidar`, `picomatch`), `lodash-es` par Mermaid. Poids : 2,5 Mio compressés (Mermaid chargé à la demande). Licences des polices (OFL-1.1 probable [H]) : aucun fichier de licence dans le paquet. Une seule version stable en 12 mois. Accessibilité : un bouton sans nom (« critical ») [V]. |
| tldraw 5.6.1 | « SEE LICENSE IN LICENSE.md » → licence tldraw | **écarté** | Licence propre au projet (lien vers le dépôt, pas de texte dans le paquet) ; usage en production soumis à leurs conditions [H]. Excalidraw couvre le besoin. |
| React Flow (`@xyflow/react`) 13.0.2 + `@dagrejs/dagre` 3.1.3 (organigramme des tâches, graphe des dépendances) | MIT ; 22 + 2 paquets, MIT, ISC, BSD-3 | **adoptable** | +101 Kio (avec dagre). Nœuds et liens atteignables au clavier [V] ; libellés d'accessibilité en anglais (« Edge from Projet to Étude ») [V], à traduire [H] par la configuration. Mention « React Flow » affichée par défaut (le retrait est permis par la licence MIT ; les auteurs demandent un abonnement en retour, sans obligation [H]). **Version 13 publiée la veille** : attendre une 13.x corrigée ou épingler la 12.x. |
| Mind Elixir 6.0.3 (carte mentale) | MIT ; aucune dépendance | **adoptable** | +32 Kio. Français intégré (`locale: 'fr'`), raccourcis clavier, très actif (31 versions en 12 mois), aucune requête réseau [V]. Hors React (impératif). |
| bpmn-js 18.33.0 (BPMN) | « SEE LICENSE IN LICENSE » : texte MIT **plus une clause** (le filigrane bpmn.io avec lien ne doit être ni retiré ni masqué) [V] ; 19 paquets MIT, ISC, Apache-2.0 | **à faire relire** | Fonctionne hors ligne [V] (+167 Kio, 257 Kio de police d'icônes). Compatibilité de la clause du filigrane avec un produit propriétaire diffusé : à faire relire. Besoin BPMN classé « ★ » au relevé. |
| elkjs 0.12.1 | EPL-2.0 OU GPL-3.0 | **écarté** | Inchangé depuis le 2026-10-05 : dagre suffit. |

**Recommandation [P]** : Mind Elixir (carte mentale) et React Flow + dagre (organigramme des tâches, graphe des
dépendances) d'abord ; Excalidraw seulement après relecture et forçage des versions vulnérables (`overrides`) ; BPMN
après réponse sur le filigrane. **Gain estimé [H]** : carte mentale 3 à 4 jours ; organigramme 3 à 5 jours ; tableau
blanc 10 jours ou plus (un tableau blanc maison n'est pas réaliste) ; BPMN 10 jours ou plus.

### 2.4 BAO-20 — Notes et wiki (éditeur riche)

| Candidat | Licence | Verdict | Raison |
|---|---|---|---|
| TipTap 3.34.0 (`@tiptap/react`, `core`, `starter-kit`, `pm` = ProseMirror) | MIT ; 42 paquets, tous MIT | **adoptable** | +127 Kio. Version stable 3.x, très actif. Aucune requête réseau [V]. Extensions « Pro » et service en ligne payants : non installés, à garder hors du produit (le contrôle `npm run licenses` les verrait [H]). Accessibilité : nommer la zone d'édition par `editorProps.attributes` (à l'essai, le nom posé sur le conteneur ne suffit pas, axe « serious ») [V]. Peu de texte d'interface : la barre d'outils est à écrire en français. |
| Lexical 0.53.0 (`lexical`, `@lexical/react`) | MIT ; 32 paquets, tous MIT | **adoptable** | +116 Kio. Aucune offre payante. Aucune violation axe à l'essai [V]. Encore en 0.x : changements incompatibles possibles à chaque version (15 en 12 mois). |
| BlockNote 0.57.0 (`core`, `react`, `mantine`) | **MPL-2.0** ; paquets « XL » (export DOCX, IA…) en **« GPL-3.0 OR PROPRIETARY »** [V] | **écarté** | +1,4 Mio (Mantine, émojis) ; copyleft faible MPL sur le cœur ; modules avancés sous GPL ou payants. Français intégré [V]. |
| Quill 2.0.3 | BSD-3-Clause | **écarté** | Inchangé : faille « low » (XSS à l'export HTML), aucune version depuis 2024-11. |

**Recommandation [P]** : TipTap (version stable, modèle ProseMirror documenté, export HTML et JSON) ; Lexical reste une
alternative valable. **Décision encore ouverte** (inventaire du 2026-10-05, ligne 4) : le format des sections publiées,
figées avec empreinte, changerait. **Gain estimé [H]** : 4 à 6 jours (un éditeur riche maison sur `contenteditable`
n'est pas raisonnable).

### 2.5 BAO-25 — Sondages et recueil d'avis

| Candidat | Licence | Verdict | Raison |
|---|---|---|---|
| SurveyJS Form Library 3.2.6 (`survey-core`, `survey-react-ui`) | MIT d'après le champ npm et le README ; **aucun fichier de licence dans le paquet** [V] | **à faire relire** | Fonctionne hors ligne, français intégré (« Terminer ») [V], aucune violation axe. **Lourd** : +503 Kio de JS et 547 Kio de CSS. L'éditeur de questionnaires (Creator), le PDF et le tableau de bord sont **commerciaux** (contrat de licence lu dans `survey-creator-core`) [V] : il faudrait écrire l'éditeur soi-même. |
| `@rjsf/core` 6.11.1 | Apache-2.0 | non essayé | Formulaires depuis un schéma JSON ; relevé npm seulement. |

**Recommandation [P]** : **code maison**, en reprenant les formulaires et champs configurables déjà présents (Studio,
`FieldInput`) : un sondage est un formulaire plus un recueil de réponses. SurveyJS n'apporte que l'affichage, pour un
poids élevé, et son éditeur est payant. **Gain estimé [H]** : 0 à 1 jour ; pas de bibliothèque.

### 2.6 BAO-2 — Sous-tâches : affichage en arbre

| Candidat | Licence | Verdict | Raison |
|---|---|---|---|
| TanStack Table 9.3.1 | MIT ; 5 paquets MIT | **adoptable** | +10 Kio, sans interface imposée (le rendu reste celui du produit). Lignes dépliables par `rowExpandingFeature` [V]. **API 9 toute neuve** (l'API 8 n'existe plus ; exemples en ligne souvent périmés). |
| TanStack Virtual 3.14.26 | MIT | **adoptable** | Seulement si une mesure montre des listes trop longues (inventaire, ligne 13, inchangé). |
| react-arborist 4.0.1 | MIT ; 15 paquets, MIT et BSD-3 | **écarté** | Arbre accessible (`treeitem`) [V], mais exige `react-dnd` 16, sans version depuis 2022-06. |

**Recommandation [P]** : arbre maison (un tableau avec retrait et bouton « déplier » avec `aria-expanded`) ou TanStack
Table si les tris, filtres et colonnes de l'arbre se multiplient. Les cumuls (charge, dates) restent dans le noyau.
**Gain estimé [H]** : 1 à 2 jours au plus.

## 3. Essai jetable (hors du dépôt)

- Dossier temporaire de la session, hors du dépôt ; supprimable sans effet. Une page React 19 minimale par candidat
  (21 pages), regroupée par esbuild 0.28, servie sur `127.0.0.1` ; Chromium (Playwright) **bloque et relève toute
  requête vers un autre hôte** ; puis `axe-core` 4.14.1 sur la zone de la page.
- Résultat [V] : les 21 pages s'affichent (indicateur de fin atteint, aucune erreur de page). Requêtes bloquées
  seulement pour SVAR (`cdn.svar.dev`, même avec `fonts={false}`), dhtmlx-gantt (`fonts.gstatic.com`) et Excalidraw
  par défaut (`esm.sh`, quand un texte manuscrit est dessiné) ; zéro avec Excalidraw réglé en local.
- Violations axe relevées : frappe-gantt (contraste, 68), SVAR (`aria-valid-attr-value` critical, en-tête vide),
  dhtmlx-gantt (contraste, en-têtes vides), Excalidraw (bouton sans nom, critical), TipTap et BlockNote (zone d'édition
  sans nom, corrigeable). Aucune pour ECharts, Chart.js, Recharts, uPlot, React Flow, Mind Elixir, bpmn-js, Lexical,
  SurveyJS, TanStack, react-arborist. axe ne voit pas le contenu d'un `canvas` (Chart.js, uPlot).

## 4. Points juridiques à faire relire

1. **bpmn-js** : clause du filigrane bpmn.io obligatoire et visible, compatible avec un produit propriétaire diffusé
   (D-16, D-29) ?
2. **Excalidraw** : `pako` (MIT ET Zlib ; `Zlib` absent de `PERMISSIVE`), `khroma` (aucun champ de licence, fichier
   MIT), `dompurify` (MPL-2.0 OU Apache-2.0 : retenir Apache-2.0) ; licences des polices livrées (OFL-1.1 probable,
   aucun texte dans le paquet).
3. **SurveyJS** : licence MIT annoncée mais absente du paquet ; éditeur, PDF et tableau de bord sous contrat commercial.
4. **BlockNote** : MPL-2.0 sur le cœur (comme `ical.js` et ONE) ; modules XL en GPL-3.0 ou payants.
5. **Éditions payantes à côté d'un cœur MIT** (SVAR PRO, dhtmlx PRO, TipTap Pro, SurveyJS Creator) : garde contre
   l'installation par erreur d'un module payant.
6. **Apache-2.0** (ECharts) : livraison du fichier `NOTICE`.
7. **Polices** reprises pour remplacer les CDN (Open Sans pour SVAR, Inter pour dhtmlx) : OFL-1.1 [H], licence à ajouter
   aux avis livrés si elles sont embarquées ; sinon utiliser les polices du produit.
8. **tldraw** : écarté ; aucun examen supplémentaire demandé.

## 5. Points au propriétaire (rien n'est décidé ici)

1. Graphiques (BAO-6) : ECharts [P] ou Recharts ?
2. Gantt (BAO-3, réponse déjà attendue) : affichage par SVAR React Gantt (gratuit, calculs dans le noyau) ou
   prolongement de la frise maison ? L'édition PRO payante de SVAR ou de DHTMLX n'est pas proposée.
3. Éditeur riche (BAO-20) : en veut-on un, sachant que le format des sections publiées change ? Si oui, TipTap [P] ou
   Lexical ?
4. Schémas (BAO-23) : quels outils d'abord (carte mentale, organigramme, tableau blanc, BPMN) ? Tableau blanc et BPMN
   dépendent des relectures du § 4.
5. Sondages (BAO-25) : accord pour du code maison sur les formulaires existants ?

## 6. À la coordination (pas au propriétaire)

- Ajouter `Zlib` à `PERMISSIVE` si Excalidraw est retenu ; décider du traitement d'un paquet sans champ de licence
  (`khroma`).
- Si Excalidraw est retenu : `overrides` pour `nanoid` et `sass`/`chokidar`, puis `npm audit` vert, avant adoption.
- React Flow 13 et TanStack Table 9 sont des versions majeures toutes récentes : épingler une version exacte.

## Annexe — commandes exécutées et résultats

Dossier : `$SP/bao0/` (dossier temporaire de la session, hors du dépôt). Node v22.23.5, npm 10.9.9.

1. `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-0` (dans le dépôt) → « aucun chevauchement
   trouvé », code 0 ; deux remarques « UC_PARTAGE » (UC-21, UC-16) à examiner par la revue.
2. `node scripts/npmview.mjs <38 paquets>` (`npm view … name license version time repository.url dependencies
   peerDependencies dist.unpackedSize deprecated --json`) → versions, dates et licences des tableaux ;
   `@mind-elixir/react` → introuvable (E404).
3. `npm install --legacy-peer-deps` de 37 paquets dans `essai/` → 465 paquets ajoutés, 581 Mio.
4. `node scripts/closure.mjs essai <28 racines>` : fermeture des dépendances installées (ordinaires, facultatives,
   pairs installés), licence évaluée par `isPermissive` de `scripts/licences-lib.mjs` (lu, non modifié) → non
   permissifs : `bpmn-js` (licence propre), `@blocknote/*` (MPL-2.0), `pako` (MIT AND Zlib), `khroma` (aucune).
5. `npm pack tldraw@5.6.1 survey-creator-core@3.2.6 @blocknote/xl-docx-exporter@0.57.0` puis lecture des LICENSE →
   lien vers la licence tldraw ; contrat commercial Devsoft Baltic ; GPL-3.0. Archives non extraites sur disque.
6. `node build.mjs <21 pages>` (esbuild, minifié, découpage) → tailles brutes JS compressé : React seul 68 Kio ;
   ECharts 172 ; Chart.js 120 ; Recharts 186 ; uPlot 23 ; frappe-gantt 13 ; SVAR 156 ; gantt-task-react 79 ;
   dhtmlx-gantt 175 ; Excalidraw 2 596 ; React Flow + dagre 169 ; Mind Elixir 32 ; bpmn-js 167 ; TipTap 195 ;
   Lexical 184 ; BlockNote 1 471 ; SurveyJS 571 ; TanStack Table 78 ; react-arborist 97.
7. `node run.cjs <21 pages + 2 variantes>` (serveur local, réseau extérieur bloqué, `axe-core` 4.14.1) → § 3.
   Variante Excalidraw avec texte manuscrit : sans réglage, 1 police en erreur et `esm.sh` bloqué ; avec
   `EXCALIDRAW_ASSET_PATH` local, 4 polices chargées, aucune requête bloquée.
8. Failles : `POST https://registry.npmjs.org/-/npm/v1/security/advisories/bulk` (438 paquets de l'arbre installé) →
   HTTP 200 ; `nanoid` (8 avis, dont « high »), `katex` (low), `lodash-es` (high), `picomatch` (high).
   `npm audit --omit=dev` → 17 (15 high, 2 low), toutes sous `@excalidraw/excalidraw` (`npm ls nanoid lodash-es
   picomatch katex sass`).
9. Activité : `npm view <paquet> time` → versions stables publiées depuis le 2025-11-18 (chiffres cités dans les
   tableaux) ; `npm view react-dnd` → 16.0.1, dernière modification 2022-06-25.
10. Branches non intégrées : `git ls-remote --heads origin` (468 branches) ; `package.json` de `claude/cal-h-planning`,
    `claude/ap-0-plan`, `claude/conc-win-plan` → aucun des candidats ; `gh api search/code` (echarts, excalidraw,
    tiptap, frappe-gantt) → 0 résultat (recherche incomplète selon GitHub).

## Limites

- Essai de rendu, pas d'intégration : ni Vite, ni Electron 44, ni la politique de sécurité du contenu du produit, ni
  les feuilles de style du produit (variables de `styles.css`, thème sombre) n'ont été éprouvés.
- Poids mesurés avec esbuild sur une page minimale ; une utilisation réelle importe plus de modules.
- Accessibilité : un passage d'axe et une touche Tab par page ; aucun lecteur d'écran, aucun parcours clavier complet.
- Activité estimée par les seules publications npm ; dépôts GitHub non consultés (accès limité au dépôt du projet).
- Licences : champ npm de chaque paquet installé et fichiers LICENSE des cas ambigus ; aucun avis juridique.
- Gains en jours : estimations [H], non relues par les chantiers concernés (BAO-2, 3, 6, 20, 23, 25 ne sont pas lancés).
