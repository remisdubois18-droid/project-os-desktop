# Briques libres pour la boîte à outils — évaluation du 2026-11-18 (BAO-0)

**Statut** : évaluation seulement. **Rien n'est intégré au produit**, aucun fichier de `src/`, `tests/`, `scripts/` ni
`package.json` n'a été modifié. Chaque adoption reste une décision (propriétaire ou coordination) suivie du gabarit
d'adoption de `docs/DEPENDENCIES.md` (exception de frontière, `SHIPPED`, `npm run licenses`, avis de licence livré).
Révisé le même jour (relance 1) après une relecture adverse indépendante : rigueur juridique (MPL-2.0, EPL-2.0,
Apache-2.0, React Flow, tldraw), éditeur riche présenté à égalité, argument d'impression d'ECharts retiré, cadence des
versions mesurée de la même façon pour toutes les briques (§ 2.0), nombre de pages d'essai corrigé (§ 3).

**Repères** : [V] vérifié dans cette session (commande en annexe) ; [H] hypothèse ou estimation ; [P] proposition.
« Poids ajouté » = JavaScript minifié et compressé (gzip) de la page d'essai, **moins** celui de React seul (68 Kio)
pour les pages qui utilisent React (les pages ECharts, frappe-gantt, dhtmlx-gantt, Mind Elixir, bpmn-js et uPlot n'en
importent pas : leur chiffre est entier), mesuré avec esbuild 0.28 ; CSS et polices à part. Ce n'est pas la mesure du produit assemblé (Vite) [H].

**Point de départ** : inventaire du 2026-10-05 (`docs/chantiers/controle/analyse-2026-10-05-inventaire-bibliotheques.md`,
partie 2, lignes 4, 5, 8, 9) et `docs/DEPENDENCIES.md` (« Candidats notés »). Ce qui y est établi n'est pas refait ; ce
qui a changé est signalé « **Changé** ». MPXJ et l'import `.mpp` sont hors de ce chantier (IMP-MPP).

**Règles du dépôt qui s'appliquent aux licences** (rappel, non modifiées) : `PERMISSIVE` de `scripts/licences-lib.mjs:6`
ne contient ni MPL-2.0, ni EPL-2.0, ni Zlib ; `npm run licenses` refuse donc tout paquet sous ces seules licences.
La seule MPL-2.0 livrée l'est par une **exception bornée, approuvée par le propriétaire** (ONE, 2026-10-13 :
`docs/DEPENDENCIES.md:9-18`, constante `ONE_MPL_EXCEPTION` de `scripts/licences-lib.mjs:21-27`, liée à deux noms, une
version, une révision, une archive de sources et un texte de licence à empreintes fixes). Copyleft fort (GPL, AGPL)
exclu des composants distribués sans décision explicite (`docs/DEPENDENCIES.md:179-180`).

## 1. Ce qui a changé depuis l'inventaire du 2026-10-05

- **Changé [V]** versions : chart.js 4.5.1 → 4.6.1 (2026-10-22) ; recharts 3.10.1 → 3.11.0 ; SVAR React Gantt 2.7.3 →
  2.8.3 (2026-11-17) ; React Flow 12.12.0 → **13.0.2, nouvelle version majeure publiée le 2026-11-17** ; dagre 3.1.1 →
  3.1.3 ; Lexical 0.52 → 0.53 ; TipTap 3.31.4 → 3.34.0 ; elkjs 0.12.0 → 0.12.1 (licence inchangée,
  « EPL-2.0 OR GPL-3.0-or-later », champ `license` du paquet 0.12.1 [V]) ; **TanStack Table passe en 9.x** (nouvelle
  API `useTable` + « features », l'API 8 `useReactTable` n'existe plus).
- **Nouveau [V]** : licences **transitives** relevées sur l'arbre réellement installé (et pas seulement les dépendances
  directes) ; essai réel dans un navigateur **sans réseau** ; failles de tout l'arbre installé (438 paquets).
- **Nouveau [V]** : trois composants « MIT » appellent Internet **par défaut** : SVAR (icônes et police Open Sans sur
  `cdn.svar.dev`), dhtmlx-gantt (police Inter sur `fonts.gstatic.com`, et export par `export.dhtmlx.com`), Excalidraw
  (polices sur `esm.sh`). Chacun fonctionne hors ligne une fois réglé (§ 3).
- **Changé [P]** graphiques : l'inventaire proposait chart.js (plus léger : 52 Kio contre 172, soit **+120 Kio pour
  ECharts**). ECharts devient la proposition pour ce qu'il apporte sans code (français intégré, camembert, courbes,
  description accessible générée — maladroite, à réécrire), au prix de ce poids ; le choix reste au propriétaire (§ 2.1).
- **Inchangé** éditeur riche : l'inventaire proposait Lexical. Les deux candidats sont MIT et passent l'essai ; aucun
  fait mesuré ne justifie de changer de proposition : ils sont présentés **à égalité** (§ 2.4), choix au propriétaire.
  (La première version de ce document proposait TipTap ; la relecture a relevé que les mesures allaient plutôt dans
  l'autre sens : retiré.)

## 2. Tableaux par chantier

Colonnes : candidat (version) · licence (paquet ; transitives) · verdict · raison. Verdicts : **adoptable**, **à faire
relire** (point juridique ou de sécurité à trancher avant adoption), **écarté**.

### 2.0 Cadence des versions (même mesure pour toutes les briques)

Nombre de versions **stables** (`x.y.z`, sans préversion) publiées sur npm du 2025-11-18 au 2026-11-18, et date de la
dernière [V] (`npm view <paquet> time`, annexe 11). Ce chiffre ne mesure ni la qualité ni la maturité : un projet mûr
publie peu, un projet en 0.x publie souvent des changements incompatibles. Il est donné tel quel pour toutes les briques,
sans appréciation ; les tableaux ne le commentent que lorsqu'il fonde un verdict « écarté » (aucune version depuis plus
d'un an).

| Paquet | Versions en 12 mois | Dernière |
|---|---|---|
| `echarts` | 1 | 6.1.0, 2026-05-19 |
| `chart.js` / `react-chartjs-2` | 1 / 0 | 4.6.1, 2026-10-22 / 5.3.1, 2025-10-27 |
| `recharts` | 12 | 3.11.0, 2026-11-17 |
| `uplot` | 0 | 1.6.32, 2025-03-14 |
| `@svar-ui/react-gantt` | 15 | 2.8.3, 2026-11-17 |
| `frappe-gantt` | 4 | 1.2.2, 2026-02-25 |
| `dhtmlx-gantt` | 8 | 10.0.3, 2026-09-03 |
| `gantt-task-react` / `@wamra/gantt-task-react` | 0 / 0 | 0.3.9, 2022-07-10 / 0.6.17, 2024-11-30 |
| `@excalidraw/excalidraw` | 1 | 0.18.1, 2026-04-20 |
| `tldraw` | 49 | 5.6.1, 2026-11-16 |
| `@xyflow/react` / `@dagrejs/dagre` | 15 / 9 | 13.0.2, 2026-11-17 / 3.1.3, 2026-10-24 |
| `mind-elixir` | 31 | 6.0.3, 2026-11-17 |
| `bpmn-js` | 38 | 18.33.0, 2026-11-16 |
| `elkjs` | 4 | 0.12.1, 2026-10-28 |
| `@tiptap/core` (`@tiptap/react` identique) | 69 | 3.34.0, 2026-11-13 |
| `lexical` (`@lexical/react` identique) | 15 | 0.53.0, 2026-10-28 |
| `@blocknote/core` | 33 | 0.57.0, 2026-10-30 |
| `quill` | 0 | 2.0.3, 2024-11-30 |
| `survey-core` | 80 | 3.2.7, 2026-11-18 (évalué : 3.2.6) |
| `@rjsf/core` | 23 | 6.11.1, 2026-11-05 |
| `@tanstack/react-table` | 11 | 9.3.1, 2026-10-12 |
| `@tanstack/react-virtual` | 41 | 3.14.26, 2026-11-03 |
| `react-arborist` | 24 | 4.0.1, 2026-10-11 |

### 2.1 BAO-6 — Graphiques (barres, camemberts, courbes, burndown, courbe en S)

| Candidat | Licence | Verdict | Raison |
|---|---|---|---|
| Apache ECharts 6.1.0 (+ `zrender`, `tslib`) | Apache-2.0 ; BSD-3-Clause, 0BSD (3 paquets) | **adoptable** | **+172 Kio** (import découpé : barres, grille, info-bulle, accessibilité, rendu SVG), soit +120 Kio de plus que Chart.js et +54 de plus que Recharts. Français intégré (`langFR`) ; description accessible **générée** en français sur le conteneur [V], mais mal formulée (« C'est une carte Avec le type de Histogramme… ») : **à réécrire** par le produit (option `aria.label.description` ou description propre [H]). Aucune requête réseau, aucune faille, aucune violation axe [V]. Apache-2.0 : conditions du § 4 (point juridique 6). |
| Chart.js 4.6.1 + react-chartjs-2 5.3.1 | MIT ; MIT (3 paquets) | **adoptable** | +52 Kio, le plus léger des complets. Dessin sur `canvas` : rien de lisible par un lecteur d'écran hors l'`aria-label` posé à la main ; un tableau de données équivalent est à prévoir. |
| Recharts 3.11.0 | MIT ; MIT, ISC (d3), BSD-3 (38 paquets) | **adoptable** | +118 Kio. Composants React, SVG, `accessibilityLayer` (focus clavier) [V]. Pas de traduction à faire (aucun texte propre). Dépend de Redux Toolkit et immer. |
| uPlot 1.6.32 | MIT ; aucune | **écarté** | +23 Kio mais courbes seulement (pas de camembert, barres limitées) ; aucune version depuis 2025-03 (§ 2.0). Utile seulement si un graphique de séries très longues est demandé. |

L'argument « rendu SVG, donc imprimable par `printToPDF` » de la première version est **retiré** : un `canvas`
s'imprime aussi, et aucun essai d'impression n'a été fait. Le rendu SVG reste un réglage, pas un avantage démontré.

**Recommandation [P]** : ECharts, importé par morceaux (`echarts/core`), français intégré, pour ce qu'il fournit sans
code (camembert, courbes, info-bulles, description accessible à réécrire), **au prix de +120 Kio** par rapport à
Chart.js. Recharts (+118 Kio, composants React déclaratifs) ou Chart.js (+52 Kio, accessibilité entièrement à la main)
restent des choix valables : c'est un compromis de poids contre travail, au propriétaire (§ 5, question 1).
**Gain estimé [H]** : 3 à 5 jours sur BAO-6 (axes, légendes, info-bulles, échelles, camembert et courbes faits par la
bibliothèque ; reste à écrire : les calculs — burndown, courbe en S — qui restent dans le noyau, la description
accessible, et l'intégration, 1 à 2 jours).

### 2.2 BAO-3 — Gantt complet (et vue en arbre de BAO-2 dans le Gantt)

| Candidat | Licence | Verdict | Raison |
|---|---|---|---|
| SVAR React Gantt 2.8.3 | MIT (`license.txt` du paquet, XB Software, lu, annexe 5) ; 28 paquets, tous MIT | **adoptable** sous conditions | +88 Kio et 164 Kio de CSS. Composant React. Gratuit : glisser et étirer, flèches, **quatre types de liens** (`e2s`, `s2s`, `e2e`, `s2e`), sous-tâches en arbre, zoom, week-ends et fériés, virtualisation. **Payant (PRO)** : recalcul automatique avec décalage, chemin critique, marge, calendriers, lignes de base, export PDF ; les types publics exposent pourtant `criticalPath`, `schedule`, `baselines` [V] : risque de croire à une fonction gratuite. **Conditions** : (1) hors ligne : `fonts={false}` ne suffit pas, la CSS charge encore Open Sans sur `cdn.svar.dev` [V] ; fournir les polices localement ou les remplacer par celles du produit ; (2) **aucune traduction française du Gantt** (seulement `en` et `cn` ; `fr` existe pour le cœur) [V] : libellés à écrire ; (3) accessibilité : une violation « critical » `aria-valid-attr-value` à l'essai [V]. |
| frappe-gantt 1.2.2 | MIT ; aucune dépendance | **adoptable** | +13 Kio, le plus léger. Mois en français par `Intl` [V], mais le bouton « Today » reste en anglais [V] ; contraste insuffisant (68 éléments, axe) [V]. Hors React (impératif). Liens de fin à début seulement, pas de sous-tâches en arbre. Suffit pour une frise enrichie, pas pour BAO-3 complet. |
| dhtmlx-gantt 10.0.3 (Community) | MIT (LICENSE lu le 2026-10-05) ; aucune dépendance | **adoptable** sous conditions | +175 Kio et 139 Kio de CSS. **Français intégré** (`gantt.i18n.setLocale('fr')`, libellés traduits à l'essai) [V]. Mais : la CSS charge la police Inter sur Google Fonts [V] ; l'export passe par le service en ligne de DHTMLX (à ne jamais utiliser) ; recalcul, chemin critique et ressources sont PRO ; hors React. |
| gantt-task-react 0.3.9 | MIT | **écarté** | Aucune version depuis 2022-07 (§ 2.0) ; pair déclaré React 18 seulement (il s'affiche pourtant sous React 19 à l'essai [V]). |
| @wamra/gantt-task-react 0.6.17 (reprise) | MIT | **écarté** | Exige Material UI 6 en pair ; aucune version depuis 2024-11 (§ 2.0). |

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
| Excalidraw 0.18.1 (tableau blanc) | MIT ; **242 paquets** : MIT, ISC, Apache-2.0, BSD-3, et trois à trancher (`pako` « MIT AND Zlib », `khroma` sans champ de licence mais fichier MIT, `dompurify` « (MPL-2.0 OR Apache-2.0) ») | **à faire relire** (sécurité et licences) | Fonctionne en français (`fr-FR`) [V]. **Hors ligne** : par défaut, les polices viennent de `esm.sh` [V] ; avec `EXCALIDRAW_ASSET_PATH` local, plus aucune requête [V] (14 Mio de polices, dont 13 Mio pour le chinois, retirables [H]). **Failles** : `npm audit` → 17 alertes dont 15 « high », **toutes par Excalidraw** : `nanoid` 3.3.3 épinglé, `sass` 1.51 en dépendance d'exécution (→ `chokidar`, `picomatch`), `lodash-es` par Mermaid. Poids : 2,5 Mio compressés (Mermaid chargé à la demande). Licences des polices (OFL-1.1 probable [H]) : aucun fichier de licence dans le paquet. Accessibilité : un bouton sans nom (« critical ») [V]. |
| tldraw 5.6.1 | « SEE LICENSE IN LICENSE.md » ; le `LICENSE.md` du paquet ne contient qu'**un lien** vers la licence tldraw du dépôt [V] | **écarté** | **Licence non lue** : le texte n'est pas dans le paquet et le dépôt GitHub n'a pas été consulté (accès limité au dépôt du projet). Ses conditions d'usage en production sont donc **inconnues** [H] ; aucune affirmation n'est faite à leur sujet. Écarté parce qu'Excalidraw couvre le besoin sous une licence lue. |
| React Flow (`@xyflow/react`) 13.0.2 + `@dagrejs/dagre` 3.1.3 (organigramme des tâches, graphe des dépendances) | MIT (`LICENSE` du paquet, webkid GmbH [V]) ; 22 + 2 paquets, MIT, ISC, BSD-3 | **adoptable** | +101 Kio (avec dagre). Nœuds et liens atteignables au clavier [V] ; libellés d'accessibilité en anglais (« Edge from Projet to Étude ») [V], à traduire [H] par la configuration. Mention « React Flow » affichée par défaut ; elle se retire par `proOptions={{ hideAttribution: true }}`. Le texte MIT du paquet n'impose aucune mention à l'écran [V] ; les auteurs **demandent**, sans en faire une condition, un abonnement React Flow Pro à qui la retire (commentaire de type `ProOptions`, `dist/index.d.ts:181-187` du paquet 13.0.2 ; `README.md:34`) [V]. **Version 13 publiée la veille** : attendre une 13.x corrigée ou épingler la 12.x. |
| Mind Elixir 6.0.3 (carte mentale) | MIT ; aucune dépendance | **adoptable** | +32 Kio. Français intégré (`locale: 'fr'`), raccourcis clavier, aucune requête réseau [V]. Hors React (impératif). |
| bpmn-js 18.33.0 (BPMN) | « SEE LICENSE IN LICENSE » : texte MIT **plus une clause** (le code du filigrane bpmn.io avec lien ne doit être ni retiré ni modifié ; filigrane entièrement visible et non recouvert) [V, annexe 5] ; 19 paquets MIT, ISC, Apache-2.0 | **à faire relire** | Fonctionne hors ligne [V] (+167 Kio, 257 Kio de police d'icônes). Compatibilité de la clause du filigrane avec un produit propriétaire diffusé : à faire relire. Besoin BPMN classé « ★ » au relevé. |
| elkjs 0.12.1 | **« EPL-2.0 OR GPL-3.0-or-later »** (identifiant SPDX de l'inventaire du 2026-10-05, inchangé dans le paquet 0.12.1 [V]) | **écarté** | Inchangé depuis le 2026-10-05 : dagre suffit. Aucune des deux branches n'est permissive (`isPermissive` → faux [V]). **EPL-2.0** (`LICENSE.md` du paquet, lu [V]) : copyleft **par module** (les modifications du programme lui-même restent sous EPL ; un module séparé qui ne fait que l'utiliser n'est pas une œuvre dérivée, § 1 « Derivative Works ») ; toute distribution, même en code objet, oblige à rendre disponible la **source** du programme et à dire comment l'obtenir (§ 3.1 a) ; clause « Secondary License » (§ 3.2 a, annexe A) : l'auteur initial permet de le redistribuer sous GPL-3.0 ou ultérieure, ce qui ne sert pas un produit propriétaire. |

**Recommandation [P]** : Mind Elixir (carte mentale) et React Flow + dagre (organigramme des tâches, graphe des
dépendances) d'abord ; Excalidraw seulement après relecture et forçage des versions vulnérables (`overrides`) ; BPMN
après réponse sur le filigrane. **Gain estimé [H]** : carte mentale 3 à 4 jours ; organigramme 3 à 5 jours ; tableau
blanc 10 jours ou plus (un tableau blanc maison n'est pas réaliste) ; BPMN 10 jours ou plus.

### 2.4 BAO-20 — Notes et wiki (éditeur riche)

| Candidat | Licence | Verdict | Raison |
|---|---|---|---|
| Lexical 0.53.0 (`lexical`, `@lexical/react`) | MIT ; 32 paquets, tous MIT | **adoptable** | **+116 Kio**. **Aucune offre payante.** **Aucune violation axe** à l'essai [V]. Aucune requête réseau [V]. Version 0.x : changements incompatibles possibles à chaque version. Peu de texte d'interface : la barre d'outils est à écrire en français. |
| TipTap 3.34.0 (`@tiptap/react`, `core`, `starter-kit`, `pm` = ProseMirror) | MIT ; 42 paquets, tous MIT | **adoptable** | **+127 Kio**. Version 3.x (stable selon la numérotation). Aucune requête réseau [V]. **Offre payante à côté** : extensions « Pro » et service en ligne, non installés ; risque d'en installer une par erreur (point juridique 5 ; que `npm run licenses` les arrête est une hypothèse non essayée [H]). Accessibilité : **une violation axe « serious »** (zone d'édition sans nom ; le nom posé sur le conteneur ne suffit pas, corrigeable par `editorProps.attributes`) [V]. Peu de texte d'interface : la barre d'outils est à écrire en français. |
| BlockNote 0.57.0 (`core`, `react`, `mantine`) | **MPL-2.0** sur le cœur ; paquets « XL » (export DOCX, IA…) en **« GPL-3.0 OR PROPRIETARY »** [V] | **écarté** | +1,4 Mio (Mantine, émojis). Français intégré [V]. **MPL-2.0** : hors `PERMISSIVE`, donc refusée par `npm run licenses` ; l'adopter demanderait une **décision explicite du propriétaire** et une **exception bornée** sur le modèle de ONE (`ONE_MPL_EXCEPTION`, `scripts/licences-lib.mjs:21-27` : noms, version, révision, archive de sources et texte de licence à empreintes fixes). Conditions déjà écrites dans le dépôt pour ONE (`docs/DEPENDENCIES.md:42-53`) : la MPL § 3.3 permet l'intégration dans un logiciel propriétaire plus large ; § 3.1-3.2 imposent de fournir la **source des fichiers couverts** (accessible sous MPL) et d'en informer le destinataire ; § 3.4 le maintien des notices. Modules avancés sous GPL ou payants. Le poids suffit à l'écarter ; la licence ajouterait une seconde exception MPL. |
| Quill 2.0.3 | BSD-3-Clause | **écarté** | Inchangé : faille « low » (XSS à l'export HTML), aucune version depuis 2024-11 (§ 2.0). |

**Recommandation** : **aucune**, les deux candidats sont présentés à égalité. Faits mesurés [V] : Lexical est plus léger
(116 contre 127 Kio), sans violation axe (TipTap : une « serious », corrigeable), sans offre payante (TipTap : extensions
Pro et service en ligne à tenir hors du produit) ; TipTap est en 3.x (Lexical en 0.x) et repose sur ProseMirror, modèle
documenté avec export HTML et JSON. Cadence (§ 2.0, même mesure) : TipTap 69 versions stables en 12 mois, Lexical 15.
**Décision encore ouverte** (inventaire du 2026-10-05, ligne 4) : le format des sections publiées, figées avec
empreinte, changerait. **Gain estimé [H]** : 4 à 6 jours pour l'un ou l'autre (un éditeur riche maison sur
`contenteditable` n'est pas raisonnable).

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

- Dossier temporaire de la session, hors du dépôt ; supprimable sans effet. Une page React 19 minimale par candidat,
  regroupée par esbuild 0.28, servie sur `127.0.0.1` ; Chromium (Playwright) **bloque et relève toute requête vers un
  autre hôte** ; puis `axe-core` 4.14.1 sur la zone de la page.
- **Nombre de pages corrigé** : la première version annonçait 21 pages mais n'en nomme que **19** (annexe 6 : React
  seul et 18 candidats — ECharts, Chart.js, Recharts, uPlot, frappe-gantt, SVAR, gantt-task-react, dhtmlx-gantt,
  Excalidraw, React Flow + dagre, Mind Elixir, bpmn-js, TipTap, Lexical, BlockNote, SurveyJS, TanStack Table,
  react-arborist). Les deux autres ne peuvent pas être nommées : le dossier jetable du premier passage n'existe plus
  (recherché à la relance 1, introuvable) et aucune trace n'en a été gardée. Le nombre retenu est **19 pages, plus deux
  variantes Excalidraw** (texte manuscrit, avec et sans polices locales).
- Résultat [V, premier passage] : les 19 pages nommées s'affichent (indicateur de fin atteint, aucune erreur de page).
  Requêtes bloquées seulement pour SVAR (`cdn.svar.dev`, même avec `fonts={false}`), dhtmlx-gantt (`fonts.gstatic.com`)
  et Excalidraw par défaut (`esm.sh`, quand un texte manuscrit est dessiné) ; zéro avec Excalidraw réglé en local.
- Violations axe relevées : frappe-gantt (contraste, 68), SVAR (`aria-valid-attr-value` critical, en-tête vide),
  dhtmlx-gantt (contraste, en-têtes vides), Excalidraw (bouton sans nom, critical), TipTap et BlockNote (zone d'édition
  sans nom, corrigeable). Aucune pour ECharts, Chart.js, Recharts, uPlot, React Flow, Mind Elixir, bpmn-js, Lexical,
  SurveyJS, TanStack, react-arborist. Résultat axe de gantt-task-react non consigné. axe ne voit pas le contenu d'un
  `canvas` (Chart.js, uPlot).

## 4. Points juridiques à faire relire

1. **bpmn-js** : clause du filigrane bpmn.io obligatoire et visible (texte en annexe 5), compatible avec un produit
   propriétaire diffusé (D-16, D-29) ?
2. **Excalidraw** :
   - `pako` (« MIT AND Zlib ») : `Zlib` est hors `PERMISSIVE`. Le précédent du dépôt est une **reconnaissance locale**
     de Zlib limitée au composant ONE (`scripts/licences-lib.mjs:36-38`), pas un ajout global : proposer de même une
     **exception locale bornée** à `pako` (nom et version exacts), plutôt que d'ajouter `Zlib` à `PERMISSIVE` [P].
   - `khroma` 2.1.0 : aucun champ `license` dans `package.json` [V] ; le fichier `license` du paquet est le texte MIT
     (Fabio Spampinato, Andrew Maney) [V] ; même traitement local, sur le texte lu.
   - `dompurify` (via Mermaid ; 3.4.18 lu à la relance 1) : champ « (MPL-2.0 OR Apache-2.0) » [V] ; le paquet livre
     `LICENSE` (texte Apache-2.0) **et** `LICENSE-MPL` (texte MPL-2.0), et son en-tête dit « Released under the Apache
     license 2.0 and Mozilla Public License 2.0 » [V]. Le choix appartient au destinataire : **à utiliser sous
     Apache-2.0** [P], ce qui n'emporte aucune obligation MPL (source des fichiers couverts) et que `isPermissive`
     accepte déjà (branche Apache-2.0 → vrai [V]). Le choix est à écrire dans l'avis de licence livré. Aucun `NOTICE`
     dans le paquet [V] : seules les conditions (a) à (c) du § 4 d'Apache-2.0 s'appliquent (point 6).
   - Licences des polices livrées (OFL-1.1 probable [H], aucun texte dans le paquet).
3. **SurveyJS** : licence MIT annoncée mais absente du paquet ; éditeur, PDF et tableau de bord sous contrat commercial.
4. **BlockNote** (écarté) : MPL-2.0 sur le cœur. Conditions déjà écrites dans le dépôt pour ONE
   (`docs/DEPENDENCIES.md:42-53`) : § 3.1-3.2 fournir la source des fichiers couverts sous MPL et en informer le
   destinataire ; § 3.3 intégration permise dans un logiciel propriétaire plus large, les fichiers du produit gardant
   leur statut ; § 3.4 notices maintenues. Toute adoption exigerait une **décision explicite du propriétaire** et une
   exception bornée sur le modèle `ONE_MPL_EXCEPTION`. Modules XL en GPL-3.0 ou payants.
5. **Éditions payantes à côté d'un cœur MIT** (SVAR PRO, dhtmlx PRO, TipTap Pro, SurveyJS Creator) : garde contre
   l'installation par erreur d'un module payant.
6. **Apache-2.0** (ECharts ; aussi des transitives d'Excalidraw et de bpmn-js, et `@rjsf/core`) : le § 4 exige (a) une
   **copie de la licence** avec chaque distribution, (b) une **mention de modification** dans tout fichier modifié,
   (c) le maintien des avis de droits d'auteur, (d) la reprise du **`NOTICE`** quand le paquet en contient un.
   ECharts 6.1.0 : `NOTICE` **présent** dans le paquet [V] (« Apache ECharts, Copyright 2017-2026 The Apache Software
   Foundation… ») ; son `LICENSE` signale aussi des fichiers sous BSD-3-Clause (d3), texte dans `licenses/LICENSE-d3`
   [V] : les deux à livrer. Présence d'un `NOTICE` dans les transitives Apache-2.0 d'Excalidraw, de bpmn-js et dans
   `@rjsf/core` : non vérifiée [H].
7. **Polices** reprises pour remplacer les CDN (Open Sans pour SVAR, Inter pour dhtmlx) : OFL-1.1 [H], licence à ajouter
   aux avis livrés si elles sont embarquées ; sinon utiliser les polices du produit.
8. **tldraw** : écarté ; licence non lue (§ 2.3) ; aucun examen supplémentaire demandé tant qu'il reste écarté.
9. **elkjs** : écarté ; « EPL-2.0 OR GPL-3.0-or-later », conditions résumées au § 2.3 ; aucun examen demandé tant que
   dagre suffit.

## 5. Points au propriétaire (rien n'est décidé ici)

1. Graphiques (BAO-6) : ECharts [P] (+172 Kio, français et description accessible générée à réécrire), Recharts
   (+118 Kio, composants React) ou Chart.js (+52 Kio, accessibilité entièrement à la main) ? Compromis : poids contre
   travail.
2. Gantt (BAO-3, réponse déjà attendue) : affichage par SVAR React Gantt (gratuit, calculs dans le noyau) ou
   prolongement de la frise maison ? L'édition PRO payante de SVAR ou de DHTMLX n'est pas proposée.
3. Éditeur riche (BAO-20) : en veut-on un, sachant que le format des sections publiées change ? Si oui, **Lexical ou
   TipTap** (à égalité, aucune proposition) :
   - Lexical : +116 Kio, aucune violation axe, aucune offre payante, version 0.x, 15 versions stables en 12 mois ;
   - TipTap : +127 Kio, une violation axe « serious » corrigeable, extensions Pro payantes à tenir hors du produit,
     version 3.x sur ProseMirror, 69 versions stables en 12 mois.
4. Schémas (BAO-23) : quels outils d'abord (carte mentale, organigramme, tableau blanc, BPMN) ? Tableau blanc et BPMN
   dépendent des relectures du § 4.
5. Sondages (BAO-25) : accord pour du code maison sur les formulaires existants ?

## 6. À la coordination (pas au propriétaire)

- Si Excalidraw est retenu : **exception locale bornée** pour `pako` (« MIT AND Zlib ») et `khroma` (fichier MIT, aucun
  champ), sur le modèle de la reconnaissance de Zlib limitée à ONE (`scripts/licences-lib.mjs:36-38`), plutôt qu'un
  ajout de `Zlib` à `PERMISSIVE` ; `dompurify` passe déjà par sa branche Apache-2.0.
- Si Excalidraw est retenu : `overrides` pour `nanoid` et `sass`/`chokidar`, puis `npm audit` vert, avant adoption.
- React Flow 13 et TanStack Table 9 sont des versions majeures toutes récentes : épingler une version exacte.

## Annexe — commandes exécutées et résultats

Premier passage : dossier `$SP/bao0/` (dossier temporaire de la session, hors du dépôt, disparu depuis). Relance 1 :
`$SP/r1/` (même nature). Node v22.23.5, npm 10.9.9.

1. `node scripts/controle/check-overlaps.mjs --statique --chantier BAO-0` (dans le dépôt) → « aucun chevauchement
   trouvé », code 0 ; deux remarques « UC_PARTAGE » (UC-21, UC-16) à examiner par la revue.
2. `node scripts/npmview.mjs <38 paquets>` (`npm view … name license version time repository.url dependencies
   peerDependencies dist.unpackedSize deprecated --json`) → versions, dates et licences des tableaux ;
   `@mind-elixir/react` → introuvable (E404).
3. `npm install --legacy-peer-deps` de 37 paquets dans `essai/` → 465 paquets ajoutés, 581 Mio.
4. `node scripts/closure.mjs essai <28 racines>` : fermeture des dépendances installées (ordinaires, facultatives,
   pairs installés), licence évaluée par `isPermissive` de `scripts/licences-lib.mjs` (lu, non modifié) → non
   permissifs : `bpmn-js` (licence propre), `@blocknote/*` (MPL-2.0), `pako` (MIT AND Zlib), `khroma` (aucune).
5. Fichiers de licence lus.
   - Premier passage : `npm pack tldraw@5.6.1 survey-creator-core@3.2.6 @blocknote/xl-docx-exporter@0.57.0` →
     lien vers la licence tldraw ; contrat commercial Devsoft Baltic ; GPL-3.0. Le journal citait aussi bpmn-js,
     khroma et SVAR sans en donner le détail : complété ci-dessous.
   - Relance 1 : `npm pack` dans `$SP/r1/pk` puis extraction dans `$SP/r1/pk/x` (hors du dépôt), lecture et
     `sha256sum` :
     - `bpmn-js@18.33.0` `LICENSE` (`5788cf8b…`) : MIT, « Copyright (c) 2014-present Camunda Services GmbH », plus :
       « The source code responsible for displaying the bpmn.io project watermark that links back to https://bpmn.io
       as part of rendered diagrams MUST NOT be removed or changed. When this software is being used in a website or
       application, the watermark must stay fully visible and not visually overlapped by other elements. » ;
       `package.json` : « SEE LICENSE IN LICENSE ».
     - `khroma@2.1.0` `license` (`66b333b0…`) : MIT, « Copyright (c) 2019-present Fabio Spampinato, Andrew Maney » ;
       `package.json` sans champ `license`.
     - `@svar-ui/react-gantt@2.8.3` `license.txt` (`fea7a9fb…`) : MIT, « Copyright (c) 2025 XB Software Sp. z o.o » ;
       `package.json` : « MIT ».
     - `dompurify@3.4.18` : `LICENSE` (`cfc7749b…`, texte Apache-2.0), `LICENSE-MPL` (texte MPL-2.0),
       `src/license_header` (« Released under the Apache license 2.0 and Mozilla Public License 2.0 ») ; aucun `NOTICE`.
       Mermaid 11.17.x (pris par `@excalidraw/mermaid-to-excalidraw` 2.2.2) demande `dompurify` « ^3.3.3 ».
     - `echarts@6.1.0` : `NOTICE` (`d491d358…`), `LICENSE` (`634293835…`, Apache-2.0 + renvoi BSD-3-Clause pour d3),
       `licenses/LICENSE-d3`.
     - `elkjs@0.12.1` : `LICENSE.md` (`637e81f4…`, texte EPL-2.0 avec annexe A « Secondary Licenses » GPL-3.0 ou
       ultérieure) ; `package.json` : « EPL-2.0 OR GPL-3.0-or-later ».
     - `@xyflow/react@13.0.2` : `LICENSE` (`023119ac…`, MIT, webkid GmbH) ; `dist/index.d.ts:181-187`
       (demande d'abonnement si la mention est masquée) ; `README.md:34`.
     - `tldraw@5.6.1` : `LICENSE.md` (`4575c729…`) = une ligne, lien vers la licence du dépôt ; texte non lu.
6. `node build.mjs <19 pages nommées>` (esbuild, minifié, découpage) → tailles brutes JS compressé : React seul 68 Kio ;
   ECharts 172 ; Chart.js 120 ; Recharts 186 ; uPlot 23 ; frappe-gantt 13 ; SVAR 156 ; gantt-task-react 79 ;
   dhtmlx-gantt 175 ; Excalidraw 2 596 ; React Flow + dagre 169 ; Mind Elixir 32 ; bpmn-js 167 ; TipTap 195 ;
   Lexical 184 ; BlockNote 1 471 ; SurveyJS 571 ; TanStack Table 78 ; react-arborist 97. (Le premier passage écrivait
   « 21 pages » ; seules ces 19 sont nommées, § 3.)
7. `node run.cjs <pages + 2 variantes>` (serveur local, réseau extérieur bloqué, `axe-core` 4.14.1) → § 3.
   Variante Excalidraw avec texte manuscrit : sans réglage, 1 police en erreur et `esm.sh` bloqué ; avec
   `EXCALIDRAW_ASSET_PATH` local, 4 polices chargées, aucune requête bloquée.
8. Failles : `POST https://registry.npmjs.org/-/npm/v1/security/advisories/bulk` (438 paquets de l'arbre installé) →
   HTTP 200 ; `nanoid` (8 avis, dont « high »), `katex` (low), `lodash-es` (high), `picomatch` (high).
   `npm audit --omit=dev` → 17 (15 high, 2 low), toutes sous `@excalidraw/excalidraw` (`npm ls nanoid lodash-es
   picomatch katex sass`).
9. Activité (premier passage) : `npm view <paquet> time` ; `npm view react-dnd` → 16.0.1, dernière modification
   2022-06-25.
10. Branches non intégrées : `git ls-remote --heads origin` (468 branches) ; `package.json` de `claude/cal-h-planning`,
    `claude/ap-0-plan`, `claude/conc-win-plan` → aucun des candidats ; `gh api search/code` (echarts, excalidraw,
    tiptap, frappe-gantt) → 0 résultat (recherche incomplète selon GitHub).
11. Relance 1, cadence : `node $SP/r1/scripts/cadence.mjs <29 paquets>` (lit `npm view <paquet> time --json`, compte
    les versions `x.y.z` datées du 2025-11-18 ou après, donne la plus récente) → tableau du § 2.0.
12. Relance 1, licences : `isPermissive` de `scripts/licences-lib.mjs` appelé depuis `node -e` →
    « (MPL-2.0 OR Apache-2.0) » vrai ; « MIT AND Zlib » faux ; « MPL-2.0 » faux ; « EPL-2.0 OR GPL-3.0-or-later » faux.

## Limites

- Essai de rendu, pas d'intégration : ni Vite, ni Electron 44, ni la politique de sécurité du contenu du produit, ni
  les feuilles de style du produit (variables de `styles.css`, thème sombre) n'ont été éprouvés.
- Aucun essai d'impression (`printToPDF`) d'un graphique, ni SVG ni `canvas`.
- Poids mesurés avec esbuild sur une page minimale ; une utilisation réelle importe plus de modules.
- Accessibilité : un passage d'axe et une touche Tab par page ; aucun lecteur d'écran, aucun parcours clavier complet.
- Activité estimée par les seules publications npm ; dépôts GitHub non consultés (accès limité au dépôt du projet).
- Licences : champ npm de chaque paquet installé et fichiers LICENSE des cas ambigus ; aucun avis juridique. Licence
  tldraw non lue.
- Deux des 21 pages annoncées au premier passage ne sont pas identifiables (§ 3).
- Gains en jours : estimations [H], non relues par les chantiers concernés (BAO-2, 3, 6, 20, 23, 25 ne sont pas lancés).
