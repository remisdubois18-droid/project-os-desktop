# V11c — Revue des écrans récents par captures lues (2026-10-27)

**Ce n'est pas une recette humaine.** Un pilote automatique (Playwright) a conduit l'application assemblée (Electron réel, Xvfb, fenêtre 1280×800) ; les captures ont été lues par un modèle d'IA avec l'outil de lecture d'images. Une capture qui paraît correcte ne prouve pas qu'une personne s'y retrouverait ; une capture non lue n'est pas déclarée correcte (voir « Limites »). Aucun code applicatif n'a été modifié.

## Base vérifiée

- Branche `claude/v11c-revue-ecrans`, tête = `claude/scr-integration` : **`8f6bfc242a1ab7660517c564ee7a9bbc00e45231`** (`git rev-parse HEAD origin/claude/scr-integration` identiques ; la fiche `docs/chantiers/V11c-revue-ecrans.md` y était présente).

## Préparation exécutée (durées réelles)

| Étape | Résultat |
|---|---|
| `npm ci --ignore-scripts` | OK, 11 s |
| `apt-get install bubblewrap xvfb` | OK (Xvfb absent au départ de la session, ajouté) |
| `rustup 1.90.0` + `node scripts/one/build.mjs` | OK, 55 s ; composant ONE qualifié linux-x64 |
| `NODE_USE_ENV_PROXY=1 npm run prepare:access` | OK, 4 s |
| `node scripts/build.mjs` puis `scripts/ensure-electron.mjs` | OK, 7 s et 3 s ; Electron installé du premier coup, aucune erreur « failed to install correctly » |

## Parcours réellement exécutés

Scripts : `docs/revue/captures-v11/scripts/` (`pilote-10-outils.ts`, `pilote-20-import.ts`, `pilote-30-seance.ts`, `pilote-40-dossier.ts`, `pilote-50-onenote.ts`, `lib.ts`, config Playwright locale ; hors `npm test`). Lancement : `xvfb-run -a -s "-screen 0 1600x1000x24" npx playwright test -c docs/revue/captures-v11/scripts/playwright.config.ts pilote-<NN>`. Journal brut (plusieurs relances cumulées) : `docs/revue/captures-v11/journal-pilotage.log`. 127 captures JPEG qualité 70, 1280×800, toutes ≤ 150 Kio.

| Parcours | UC | Exécuté jusqu'au bout |
|---|---|---|
| Connexions « Depuis un outil » : Redmine (120 demandes, 2 pages), GitLab (30), OpenProject (30), Azure DevOps Server (30), serveurs simulés des e2e | UC-39 | Oui pour les quatre : formulaire, aide d'adresse, création, secret au coffre, test de connexion, analyse, application (nombre d'éléments créés = attendu : 120/30/30/30), relance « Rien à synchroniser », refus 401 (test et analyse pour Redmine ; test pour les trois autres), version d'API 5.0 refusée (Azure) |
| Assistant d'import, profil Redmine : menu, export-1 FR, aperçu, import, export-2 (mise à jour sans doublon : 5 éléments), export-3, annulation du lot, export anglais | UC-06 | Oui |
| Séance : préparation, console, écran public (2e fenêtre), chrono, point suivant, écran noir, pièce jointe `.pptx` (LibreOffice réel + pdf.js), notes, proposition, brouillon et publication du compte rendu | UC-30 | Oui (sauf notes de l'orateur d'un deck LibreOffice, voir limites) |
| Dossier partagé : rubrique avant/après, invite à l'ouverture, refus d'un mauvais dossier, choix, restauration d'une sauvegarde sur poste neuf | UC-02/03 | Oui |
| OneNote : import d'un dossier (1 bon `.one`, 1 tronqué), compte rendu, fiche, aperçu du texte, recherche | UC-23/25 | Oui ; « Exporter en PDF… » non concluant |

## Constats positifs vérifiés (capture lue ou valeur relevée dans le journal)

- Les quatre outils sont proposés dans le même menu « Connecteur » et se comportent de la même façon de bout en bout (même enchaînement, mêmes messages, même historique « Appliquée »). Le 401 donne un message en français actionnable (jeton, mot de passe, API non activée, « rien n'est conclu ni écrit »).
- Le menu « Profil d'outil » nomme les neuf outils (journal : 9 options). Le profil Redmine reconnaît « # » (clé externe), Statut, Sujet, Assigné à, etc. ; le second export retrouve les lignes « par numéro de ticket de l'outil » ; l'annulation de lot est refusée avec explication pour un lot ayant changé un statut et acceptée pour le lot suivant. Export anglais reconnu aussi.
- Écran public : titre et chrono lisibles, écran noir total ; diapositives rendues fidèlement (texte, couleurs) pour un deck produit par LibreOffice.
- Dossier partagé : l'invite remplace l'impasse ; le refus d'un mauvais dossier est affiché ; l'espace s'ouvre après choix du bon dossier ; la rubrique indique « joignable » et le nombre de fichiers.
- OneNote : texte par page, Unicode et `<script>` affichés littéralement, perte de mise en forme annoncée ; fichier tronqué refusé en français sans créer de version.

## Défauts par écran

Gravité : **bloquant** (empêche d'achever le parcours), **majeur** (trompe ou oblige à deviner), **mineur** (confort, finition). Aucun défaut bloquant n'a été observé. « Capture » = fichier dans `docs/revue/captures-v11/`. Tous sont **nouveaux** sauf mention contraire (aucune recherche dans les rapports antérieurs n'a été faite ; « nouveau » = non vu par moi dans ces parcours).

### UC-39 — Connecteurs « Depuis un outil »

| # | Gravité | Défaut | Capture |
|---|---|---|---|
| 1 | majeur | La fiche d'une connexion à Redmine/GitLab/OpenProject/Azure porte l'intitulé « **Serveur WebDAV** » (cadre du secret et de l'adresse), « Genre : Tableur d'échange (CSV ou Excel) », « Colonne du fichier » et, à l'analyse, « (le fichier sera créé) » / « Nouvelle ligne du fichier ». Le vocabulaire est celui du connecteur de fichiers, faux pour un outil. | `uc39-redmine-06-test-connexion`, `uc39-redmine-07-analyse-apercu`, `uc39-redmine-11-refus-401-analyse` |
| 2 | majeur | Textes contradictoires dans le même formulaire : l'introduction dit « Échange par un fichier… aucun réseau ni compte » alors que « Depuis un outil » est sélectionné ; l'aide dit « Le fichier est lu **et écrit** par le réseau » juste au-dessus de « Lecture seule : rien n'est jamais écrit dans l'outil » ; « Colonne des références… Écrite par Project OS » pour une source en lecture seule. | `uc39-redmine-01-formulaire-haut`, `uc39-redmine-02-formulaire-aide-adresse` |
| 3 | majeur | Les correspondances proposées d'office ne sont pas acceptées par le connecteur : la première validation est refusée pour **les quatre outils** (« La colonne « Description » n'est pas lue par ce connecteur… », en plus « Priorité », « Début », « Échéance » pour GitLab/Azure). Il faut décocher à la main. Le message est clair mais n'apparaît qu'en bas du formulaire, après la longue table. | `uc39-*-03b-creation-par-defaut-refusee` |
| 4 | majeur | Version d'API refusée par le serveur (Azure, « 5.0 ») : message « réponse inattendue de l'outil (400) » sans mentionner la version d'API ni le champ « Version de l'API » qui permet de la corriger. | `uc39-azure-13-version-api-refusee` |
| 5 | mineur | « Forme attendue : [A-Za-z0-9_\-]* » et variantes : expression régulière brute affichée à l'utilisateur. | `uc39-redmine-02-formulaire-aide-adresse`, `uc39-gitlab-02-…`, `uc39-azure-02-…` |
| 6 | mineur | Azure/OpenProject : le secret est nommé « Mot de passe d'application » alors que l'aide parle de « jeton d'accès personnel » / « clé d'API ». | `uc39-azure-10-refus-401-test` |
| 7 | mineur | Colonne des références : « Référence » dans le formulaire, « Identifiant » dans le résumé de la connexion créée. Aperçu : « « » → « Demande 101 » » (guillemets vides pour l'ancienne valeur). Libellés « Connecteur »/« Projet Redmine… » non en gras comme les autres champs. | `uc39-redmine-04-connexion-creee`, `uc39-redmine-07-analyse-apercu`, `uc39-redmine-01-formulaire-haut` |
| 8 | mineur | La liste des connexions affiche l'adresse sous l'en-tête « Fichier ». | `uc39-redmine-11-refus-401-analyse` |

### UC-06 — Assistant d'import

| # | Gravité | Défaut | Capture |
|---|---|---|---|
| 9 | mineur | Le menu « Profil d'outil » est prérempli sur « Jira » sans entrée neutre (« — Choisir — ») : appliquer sans regarder applique Jira. | `uc06-01-1-correspondances-avant-profil`, `uc06-02-menu-profil-outil` |
| 10 | mineur | Aperçu : tableau large à défilement horizontal, la colonne « Détails » (ex. « Statut : En cours … (hors workflow) ») est coupée à droite ; la décision d'une ligne « Inchangée » affiche tout de même « Mettre à jour (proposé) ». | `uc06-05-apercu-premier-export`, `uc06-08-apercu-second-export` |
| 11 | mineur | Paragraphe d'explication du profil dense, petit et gris ; « Priorité » est « Ne pas importer » tout en affichant « Proposé : Priorité ». | `uc06-03-profil-applique-haut` |
| 12 | mineur | Boutons « Annuler ce lot… » grisés à faible contraste (l'explication est dans un « Pourquoi… » replié, bien). | `uc06-11-lots-liste` |

### UC-30 — Séance

| # | Gravité | Défaut | Capture |
|---|---|---|---|
| 13 | majeur | Les notifications s'empilent en bas à droite sans disparaître d'elles-mêmes pendant tout le parcours (jusqu'à trois) et **recouvrent des commandes** : bouton « Retirer » du 2e point, champ « Nouveau point », bouton « Exporter » et bandeau « Le compte rendu est publié / Marquer la réunion comme tenue ». « Tout fermer » existe. À confirmer sur écran réel ; les captures des e2e (`shot`) peuvent masquer `.toasts`, ce qui cache ce défaut dans leurs images. | `uc30-03-preparation`, `uc30-21c-compte-rendu-publie`, `uc30-22-riche-diapo-1-console` |
| 14 | mineur | Vignette « Suivante » des diapositives minuscule (texte illisible) ; la diapositive courante occupe environ 360 px de large dans la console. | `uc30-22-riche-diapo-1-console`, `uc30-26-riche-diapo-3-derniere` |
| 15 | mineur | Onglets de réunion sur deux lignes avec libellés de groupe (« AVANT — PRÉPARATION », « APRÈS — COMPTE RENDU ET SUITES ») : lisible mais chargé. | `uc30-03-preparation`, `uc30-20-compte-rendu-vide` |

Observation neutre : l'image diffusée garde des bandes noires haut et bas dans une fenêtre 1280×800 (16:9 dans 16:10), ce qui est normal pour une projection.

### UC-02 / UC-03 — Dossier partagé

| # | Gravité | Défaut | Capture |
|---|---|---|---|
| 16 | majeur (à confirmer) | Restauration sur poste neuf : après « Restaurer » avec un dossier introuvable, l'alerte (« injoignable… Rien n'a été créé ») est **sous la ligne de flottaison** de la fenêtre modale à 1280×800 ; la capture ne montre aucun message et le bouton « Restaurer » reste actif. Ma capture ne prouve pas que l'alerte ne défile pas automatiquement : l'alerte existe (le script l'a attendue) mais n'est pas visible. | `uc03-03-dossier-introuvable` |
| 17 | mineur | Le refus d'un mauvais dossier cite un identifiant technique (« 01a17c25-…/versions/v1-N-1 Note.docx ») ; l'alerte est en haut de la page, loin du champ ; le « Message d'origine » rouge (« Un fichier conservé… est absent… ») reste affiché dessous. | `uc02-06-refus-mauvais-dossier` |
| 18 | mineur | Titre « Dossier des documents » coupé en deux lignes dans une colonne étroite. | `uc02-01-rubrique-dossier-non-regle` |

### UC-23 / UC-25 — OneNote

| # | Gravité | Défaut | Capture |
|---|---|---|---|
| 19 | majeur | Pour une version `.one`, « Aperçu fidèle (PDF) » et « Exporter en PDF… » sont proposés actifs. « Aperçu fidèle » échoue ensuite avec « le format de « v1-N-1 Carnet fictif.one » n'est pas pris en charge par la conversion en PDF » (nom interne `v1-N-1` visible). | `uc25-06-apercu-fidele-pdf` |
| 20 | mineur | Colonne « Origine » très étroite : le texte « Lecture OneNote F1 : 2 page(s). Original entier conservé. Mise en forme du texte non reproduite : 1. » passe à un mot par ligne ; « F1 » et « fidélité F1 » sont du jargon. | `uc25-01-fiche-document`, `uc25-02-apercu-page-1` |
| 21 | mineur | « Ouvrir pour modifier » est actif sur un document `.one` importé en texte seul (pas essayé : effet inconnu). | `uc25-06-apercu-fidele-pdf` |

### Transverses

| # | Gravité | Défaut | Capture |
|---|---|---|---|
| 22 | mineur | Le bandeau « Choisissez votre menu » (¼ de la hauteur) reste affiché au-dessus de chaque écran tant que le choix n'est pas fait, y compris pendant le compte rendu d'un import ; le bandeau jaune « Aucun coffre chiffré en service » s'ajoute en haut. | presque toutes ; ex. `uc06-06-import-1-termine` |

## Ce qui n'a pas pu être fait ou n'est pas concluant

- **Notes de l'orateur** : seules les notes du deck de fixture (`tests/fixtures/formats/pptx-builder.ts`) ont été vues dans la console. Mon deck fabriqué avec LibreOffice (`scripts/deck-comite.fodp`) a affiché « Aucune note » : ses notes sont exportées en zone de texte libre et non en espace réservé « corps » (`src/backend/modules/documents/pptx.ts:~224` ne retient que `type="body"`). Je ne conclus ni à un défaut de l'application ni à son bon fonctionnement sur des notes produites par PowerPoint.
- La diapositive 1 du deck de fixture s'affiche **blanche** (la conversion directe `soffice` + `pdftotext` ne sort que le texte de la diapositive 2) : limite du deck d'essai, pas de l'application.
- **« Exporter en PDF… » (OneNote)** : le clic a laissé l'interface en attente (tous les boutons grisés dans `uc25-08-exporter-pdf`) ; une boîte native d'enregistrement n'est pas pilotable ici. Non concluant. La capture `uc25-05-recherche-japonais` a été prise dans cet état (boutons grisés) : le grisé n'est pas un défaut établi.
- Aucun poste Windows, aucun écran physique, aucun second écran, aucun serveur réel (Redmine, GitLab, OpenProject, Azure DevOps) : tout est simulé ou fabriqué. Les colonnes `[N]` (Jira, MS Project, Smartsheet, Asana, monday.com, Azure DevOps) n'ont pas été jugées ; seul le profil Redmine a été piloté.
- Le premier lancement UC-39 avec « Statut » **coché** (hors « Description ») n'a pas été essayé : j'ai décoché les six champs comme `connectors-sources.spec.ts`. Je ne sais pas si « Statut » seul est accepté.
- 401 sur l'**analyse** : capturé seulement pour Redmine (`uc39-redmine-11`) ; pour les trois autres, seulement le test de connexion.
- Pas d'ODB, comme demandé.
- Captures **lues** : environ 60 sur 127 (toutes celles citées ci-dessus, plus formulaires, aperçus et fins de parcours). Les premières captures de séance lues avant relance ont été regénérées sous les mêmes noms par la dernière exécution. Les autres (p. ex. `uc39-gitlab-04…09`, `uc39-openproject-*`, `uc30-09`, `uc30-11`, `uc02-05/07/08`, `uc06-07`, `uc06-10`, `uc06-16`, `uc23-01/02/05`) existent mais n'ont pas été lues une à une : elles ne sont pas validées par cette revue.
- Les relances de pilotage ont rejoué des étapes (journal cumulé) ; certaines captures ont été écrasées par la dernière relance, d'autres captures d'essais précédents ont été supprimées (échecs de sélecteurs de mon script, non liés à l'application).

## Limites de la méthode

- Pilote écrit par moi à partir des e2e existants : il peut éviter un chemin qu'un humain emprunterait, et ses attentes (sélecteurs, ordre) sont les miennes.
- Capture de la partie visible (1280×800) : les formulaires longs sont photographiés par morceaux après défilement, un morceau non photographié n'a pas été vu.
- Jugements de gravité subjectifs ; aucun test d'accessibilité (clavier, lecteur d'écran) ni de contraste mesuré.
- Les e2e existants n'ont pas été relancés ici ; aucune suite de tests n'a été modifiée.

## Décisions et points ouverts pour le coordinateur

- Rien à décider par la revue elle-même. À arbitrer par ORCH : traitement des défauts 1–4, 13, 16 et 19 (majeurs) ; faut-il une revue humaine des quatre outils sur de vrais serveurs avant de les annoncer ?
- Demande de contrôle de chevauchement : aucune (aucun fichier hors zone attribuée modifié).

## Fichiers modifiés

`docs/revue/VERIFICATION_V11C_2026-10-27.md`, `docs/revue/captures-v11/**`, `docs/chantiers/V11c-revue-ecrans.md` (journal).
