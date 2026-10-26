# Cadrage SEANCE-ECRAN2 — second écran de la séance et diapositives rendues

- **Mode** : lecture seule (aucun code, aucun test lancé). Base lue : `claude/scr-integration` tête `52381d6` (vérifiée : `git fetch`, ancêtre de ma branche). Branche de ce rapport : `claude/cadrage-seance-ecran2`, sans pull request.
- **Repères** : **[D]** décision du propriétaire ; **[V]** vérifié par lecture (fichier:ligne) ; **[H]** hypothèse (lignes, heures, % du quota hebdomadaire) ; **[N]** non vérifié ; **[O]** point ouvert ; **[P]** proposition.
- **Résumé** : le second écran seul est une petite tranche (2 à 4 % [H]). Le rendu des diapositives coûte moins cher qu'estimé jusqu'ici **si** on réutilise le convertisseur LibreOffice facultatif déjà présent (PowerPoint → PDF) ; le reste à décider est comment afficher une page de PDF sans casser le durcissement de la fenêtre. Je recommande **l'option B**, en deux tranches livrables séparément.

## 1. Décisions du propriétaire citées

- **D-38** (`docs/DECISIONS.md:46`) : second écran et diapositives rendues de la séance, à cadrer en premier, « cadrage puis contre-revue avant tout chantier ».
- **Décisions du 2026-10-25 pour le premier lot** (`docs/chantiers/SCR-S1-saisie-seance.md`, décisions 3 et 4) [D] : console = panneau dans la même fenêtre, « Second écran : hors périmètre » ; diapositives = « seulement ouvrir le `.pptx` joint (existe déjà) ; rien à construire ». Ce cadrage ne remet pas en cause le lot livré : il cadre la suite choisie par D-38.
- **RC-20** (`RECADRAGE_2026-10-25.md`) : « il faut que sa reprenne ce que cette outil fait » ; la « diffusion » de la première version est la **projection pendant la séance** (console de l'animateur + écran public), pas un envoi (correction de RC-19).
- **RC-6** : ProjectOS ne diffuse plus. Compatible : le second écran est local, sur le même poste, aucun envoi.
- **RC-19** [V par la coordination] : les `.pptx` servent aujourd'hui de modèle (texte seulement) ; aucun lien Google Slides.
- **CLAUDE.md** : « aucune dépendance obligatoire à un serveur, un cloud, un abonnement ou un modèle IA pour les fonctions essentielles » ; « évalue les composants open source et leurs licences ».
- Contrainte d'économie du propriétaire (consigne commune) : sessions neuves, étroites, une relecture, pas de suite complète.

## 2. Existe déjà

| Fonction | Preuve |
|---|---|
| Console de séance en panneau : point courant/suivant, minuteur, Précédent/Suivant ; **état local, aucune donnée enregistrée** ; tous les points restent montés | `src/renderer/features/meetings/SessionConsole.tsx:3-6,35-84` (84 lignes) ; branchée à l'étape « Tenue » `MeetingView.tsx:182` |
| Pièce jointe de la réunion avec bouton « Ouvrir » (`shell.openPath`) : option livrée pour le `.pptx` | `SessionPanel.tsx:~165-185` |
| Une seule fenêtre applicative visible ; `mainWindow` unique, durcie (sandbox, `contextIsolation`, ouverture de fenêtre refusée, navigation limitée aux origines de confiance) | `src/main/main.ts:53,133-175` |
| Fenêtre cachée d'impression, session dédiée en mémoire, JavaScript coupé : modèle de durcissement réutilisable | `src/main/print-host.ts:128-150` |
| Canal main → renderer pour événements, mais **vers `mainWindow` seulement** | `main.ts:60-62` ; `src/preload/preload.ts:9` |
| Canal d'appel unique avec contrôle de l'expéditeur (`isTrustedSender`, origine exacte, `file:` confiné au dossier du renderer) | `main.ts:285-288` ; `src/main/trust.ts:71-81` |
| **Convertisseur facultatif LibreOffice** : détection (`PROJECT_OS_CONVERTER`, `PATH`, chemins usuels), conversion témoin par famille dont `presentation`, conversion d'une **copie** dans un dossier jetable, délai 120 s, sortie bornée 50 Mio, « jamais téléchargé ni redistribué » | `src/backend/modules/documents/converter.ts:1-20,73-88,187,287-291,311-336` ; `docs/formats/CONVERTISSEUR.md` |
| **Aperçu PDF fidèle d'un document** (`documents.previewPdf`), y compris présentations par conversion ; le PDF est montré dans son dossier, pas dans l'application | `core/contracts/api/documents.ts:555,722` ; `backend/modules/documents/conversions.ts:102` ; `renderer/features/documents/ExportPdfAction.tsx:22-27` |
| Lecteur `.pptx` (texte des diapositives, notes de l'orateur lues comme parties de texte ; pas de rendu graphique) | `backend/modules/documents/pptx.ts:24-26,133-149`, `docs/formats/MATRICE.md:57,436-439` |
| Fichiers d'essai `.pptx` | `tests/fixtures/formats/presentation/{note,objet-lie}.pptx` |

## 3. Manque

Recherche : `git grep -n -i -E "slide|diaporama|second écran|screen\.getAllDisplays|setFullScreen|public" -- src/main src/renderer/features/meetings src/preload` ; `git for-each-ref refs/remotes/origin | grep -i -E "seance|session|ecran|diapo|slide|console|reunion|meeting|scr-|pres"` ; `git log --all -i --grep="second écran|diapositive|BrowserWindow|console de séance"`.

- Aucune seconde fenêtre visible, aucun choix d'écran (`screen`), aucune route « vue publique », aucun canal de synchronisation entre fenêtres, aucune vue sans éléments d'édition [V : recherche vide dans `src/main` et `src/renderer` à cette tête].
- Aucun rendu image d'une diapositive ; le point de l'ordre du jour n'est **pas** relié à des diapositives (un point est un objet ou un titre libre, `ESSAI_SAISIE_SEANCE` §2) ; aucune pause de projection ni raccourcis clavier de diaporama.
- Aucun lecteur de PDF intégré à l'écran (l'aperçu PDF s'ouvre dans la visionneuse du poste) [V `ExportPdfAction.tsx:24-26`] et aucune bibliothèque de rendu de PDF dans les dépendances [N : à revérifier par `package.json` à la mission ; je n'ai pas relevé de pdf.js].
- Notes de l'orateur par diapositive : lues comme texte dans le lecteur (`pptx.ts:135`) mais **pas exposées par numéro de diapositive** à la séance (l'API d'aperçu liste les paragraphes des seules diapositives, `pptx.ts:148-149`) [V].
- Fonctionnement réel de LibreOffice sur ce poste : non essayé ici [N]. Windows : installateur récent non reconstruit (`ETAT_REEL` en-tête) [N].

## 4. Branches non intégrées pertinentes

Aucune branche ne traite le second écran ni le rendu de diapositives. Recherche sur les 127+ branches `origin/*` : seules `claude/scr-integration` (assemblage) et la mienne portent « scr »/« seance » ; le seul commit trouvé, `9172e57` (« e2e réunions — naviguer dans la console de séance »), adapte un essai au panneau déjà livré. **Rien à reprendre ; ne pas réveiller les sessions de domaine.**

## 5. Mission proposée

Deux missions, indépendantes, confiées à des sessions neuves (modèle économique) ; seule la première est recommandée de suite.

**Mission 1 (T1) — Vue publique sur un second écran** (≤ 1500 caractères) : « Ajouter une fenêtre « Écran public » de la séance. Bouton « Projeter sur un second écran » dans l'étape Tenue : ouvre une seconde fenêtre (écran secondaire s'il existe, sinon fenêtre déplaçable), même page du renderer, route dédiée, sans éléments de saisie. Le processus principal est le seul relais : il reçoit de la console le **point courant** (titre), le **suivant** et l'**état du minuteur**, et les pousse à la fenêtre publique ; jamais de notes ni de données du projet. Fermer l'une ne casse pas l'autre ; « Arrêter la projection » ; la fenêtre publique reprend son état à l'ouverture. Même durcissement que la fenêtre principale (sandbox, navigation limitée, pas d'ouverture de fenêtre). Aucune dépendance nouvelle. Preuve exigée : essai e2e Electron avec deux fenêtres (Suivant dans la console change le titre de la fenêtre publique ; fermeture propre) + essai unitaire du relais ; `npm run typecheck`, `lint:boundaries`, essais ciblés ; capture des deux fenêtres. Ne lance pas la suite complète. Ne touche ni le moteur de droits, ni les contrats du backend. »

**Mission 2 (T2, après T1 et décision D3) — Diapositives dans la console et sur l'écran public** : « À partir d'un `.pptx` joint à la réunion, produire une copie PDF par le convertisseur facultatif existant (`convertFile`, famille présentation), en tirer une image par diapositive et les montrer : diapositive courante et suivante + notes de l'orateur dans la console, diapositive courante plein écran dans la fenêtre publique ; navigation diapositive précédente/suivante synchronisée entre fenêtres, pause (écran noir), raccourcis. Sans convertisseur : message clair et repli « ouvrir le .pptx » existant. Les images sont dérivées, jetables, hors de l'espace, non synchronisées. Preuve : essai avec le `.pptx` de `tests/fixtures/formats/presentation/` et un LibreOffice réel (ou faux convertisseur existant pour le repli) ; capture ; typecheck, frontières, licences (`npm run licenses`). »

Plus petite tranche livrable de bout en bout : **T1** (un animateur ouvre l'écran public, avance dans l'ordre du jour, le public voit le point courant et le minuteur). Elle ne montre pas de diapositives : on le dit.

## 6. Fichiers à attribuer et fichiers partagés à risque

**À attribuer (T1)** : nouveaux `src/main/public-screen.ts` (création de la fenêtre et relais), `src/renderer/features/meetings/PublicScreen.tsx`, `tests/e2e/meetings-public-screen.spec.ts`, `tests/unit/public-screen.test.ts`, fiche `docs/chantiers/SCR-E4-ecran-public.md` [nom proposé] ; `SessionConsole.tsx` et `meetings.css` (propriétaire de fait : SCR-S1, clos/intégré).
**À attribuer (T2)** : nouveau module de dérivation des images dans le processus principal ou le backend (un seul endroit), `SlidesPane.tsx`, essais associés.

**Fichiers partagés à risque** (registre `REGISTRE_RESPONSABILITES.md` ; je n'ai pas trouvé de ligne propre à `main.ts` ni `preload.ts` : à vérifier par la procédure CTRL-5 avant lancement [O]) :

| Fichier | Responsable / état | Risque |
|---|---|---|
| `src/main/main.ts` | COORD (CH-78 durcissement de la fenêtre principale, intégré `f1608de5`) | `send` n'écrit que dans `mainWindow` (l. 60-62) ; `isTrustedSender` et la garde du canal d'appel doivent admettre la seconde fenêtre sans élargir la confiance. Édition minimale : un `import` et un appel |
| `src/preload/preload.ts` | COORD | nouvelle API de relais côté renderer (envoi du point courant) ; ne pas élargir la surface exposée au-delà de deux méthodes bornées |
| `src/core/contracts/api/shell.ts` ou nouveau contrat | COORD | ne l'utiliser **que** si le relais passe par l'API `shell.*` ; sinon canal IPC dédié dans `main`/`preload`, sans toucher aux contrats du backend (règle : un seul responsable de contrat à la fois) |
| `src/renderer/features/meetings/**` | U (CH-48, attribution historique), SCR-S1 (intégré, clos) ; zone `meetings/**` passée à ORCH le 2026-10-25 | chevauchement avec toute session « séance » en cours ; contrôler avec `lint:overlaps` (verdict déjà « à résoudre » à cause de 7 lignes SCR-A* « livrées sur branche » alors que les chantiers sont clos, `ESSAI_SAISIE_SEANCE` §4 : à nettoyer par l'orchestration, pas par la mission) |
| `src/backend/modules/documents/{converter,conversions,pptx}.ts` | L / COORD (module Documents) | T2 doit les **appeler**, pas les modifier ; le module `meetings` ne doit pas importer directement le module `documents` (frontières, `lint:boundaries`) : passer par un appel d'API existant ou demander une méthode via « Demandes au coordinateur » [O] |
| `src/main/print-host.ts` | COORD (TECH.impression-pdf) | à copier comme modèle, **pas à modifier** (JavaScript coupé, pas de plugins : inadapté à une page interactive) |
| `package.json`, `docs/DEPENDENCIES.md`, `scripts/licences-lib.mjs` | COORD | seulement si D3 retient un composant de rendu PDF |

## 7. Décisions requises

`peut_demarrer_sans_decision` : **non** pour T2, **oui pour T1 après la décision D1** (seule bloquante).

| # | Question | Options | Recommandation | Bloquant |
|---|---|---|---|---|
| D1 | Lancer le second écran (T1) maintenant ? Cela remplace pour l'écran public la décision du 2026-10-25 « second écran hors périmètre ». | (a) oui, T1 seule ; (b) oui, T1 + T2 ; (c) non, rester sur le panneau + ouvrir le `.pptx` | **(a)** puis juger à l'usage | **Oui** |
| D2 | Que voit le public sur la fenêtre publique ? | (a) titre du point + minuteur seulement ; (b) en plus l'ordre du jour complet ; (c) les décisions/actions saisies en direct | **(a)** en T1 ; le contenu du public n'est jamais celui de la saisie (notes, réserves) | Non (défaut = (a)) |
| D3 | Pour montrer une diapositive (T2) : accepter l'**image produite par LibreOffice déjà installé** (facultatif, jamais livré avec ProjectOS) et choisir comment afficher les pages du PDF ? | (a) rendu des pages du PDF par un composant open source permissif embarqué (pdf.js, Apache-2.0, accepté par `scripts/licences-lib.mjs` ; **licence et poids à vérifier par la mission, rien n'est adopté ici**) ; (b) pages rastérisées par un outil externe facultatif (hypothèse : poppler `pdftoppm`, GPL : jamais livré, jamais obligatoire) ; (c) pas de rendu : seulement ouvrir le `.pptx` | **(a)**, si la mission confirme licence et poids ; sinon (c) | **Oui pour T2** |
| D4 | Lien entre diapositives et ordre du jour ? | (a) navigation de diapositives **indépendante** du point courant (un second jeu de boutons) ; (b) un point = une plage de diapositives, saisie à la main ; (c) point créé automatiquement par diapositive (option 2 de l'essai E2, ~40 lignes) | **(a)** : zéro donnée nouvelle, zéro migration | Non |
| D5 | Sans LibreOffice sur le poste, accepter le repli « ouvrir le `.pptx` » avec un message clair ? | (a) oui ; (b) exiger LibreOffice | **(a)** (règle « aucune dépendance obligatoire ») | Non |
| D6 | Rendu complet (animations, transitions, vidéos, graphiques fidèles) voulu ? | (a) non, images fixes de PowerPoint/LibreOffice ; (b) oui | **(a)** | Non |

## 8. Dépendances, estimation, risques

**Dépendances** : T1 aucune (le lot S1 est intégré). T2 : T1 intégré, décision D3 ; `docs/DEPENDENCIES.md` si composant ajouté. Pas de dépendance au dossier partagé (P4C/P4D), ni au pack de méthode SCR-P (D-36, brouillon non validé, hors sujet).

**Options chiffrées** (lignes/heures/% du quota hebdomadaire : toutes **[H]**, non mesurées ; calées sur « 1 % ≈ 20 à 25 $ » de la coordination et sur le tableau de `COMPARAISON_FPD_V19600` ; processus allégé : session neuve, une relecture, pas de suite complète) :

| Option | Contenu | Lignes | Heures d'agent | Quota |
|---|---|---|---|---|
| **A. Fenêtre seule** | T1 : seconde fenêtre, vue publique texte (point, suivant, minuteur), synchronisation du point courant ; diapositives = ouvrir le `.pptx` (inchangé) | 250 à 350 | 5 à 8 h | **2 à 4 %** (la comparaison donnait 4 à 6 % pour tout le « second écran sans diapositives », console comprise ; la console est déjà livrée) |
| **B. Fenêtre + images de diapositives par convertisseur facultatif** (recommandée) | A + T2 : PPTX → PDF (existant) → images, diapositive courante/suivante, notes de l'orateur, pause, sync entre fenêtres, repli sans LibreOffice | 550 à 850 en tout | 12 à 20 h | **7 à 12 %** (T1 2-4 % + T2 5-8 %) |
| **C. Rendu complet sans convertisseur** | moteur de rendu OOXML propre (formes, thèmes, images, graphiques, animations) ou embarquer un moteur | 3 000 + | 50 h + | **15 à 25 % ou plus**, très incertain ; **non recommandée** |

La comparaison (10 à 15 % « ou plus ») est une fourchette large : B la ramène à 5 à 8 % **seulement** parce que `convertFile` et la détection de LibreOffice existent [V] ; l'écart principal à confirmer est D3.

**Risques** :
1. **Fenêtre publique et confiance** : une seconde fenêtre qui appelle le backend élargit la surface ; d'où le choix de la faire **recevoir** un contenu minimal poussé par le processus principal, sans droit d'appel [P].
2. **Fuite d'information** : la vue publique ne doit jamais afficher notes, réserves ou propositions (D2) ; essai dédié.
3. **Écrans** : détection d'un écran secondaire (`screen`) et plein écran non essayés ; Linux sans écran secondaire en CI [N] → essai avec deux fenêtres, pas deux écrans physiques.
4. **LibreOffice** : fidélité de rendu variable, 120 s par conversion, installation non garantie ; Windows non rejoué [N]. La première conversion peut prendre plusieurs secondes : prévoir préparation à l'avance (à l'étape « Préparation » ou à l'ouverture de la pièce jointe).
5. **Frontières entre modules** : `meetings` ne doit pas importer `documents` (mission T2 à cadrer par la procédure de contrôle).
6. **Fidélité à la source** : l'image est un dérivé, jamais une pièce de l'espace ; la mention du support dans le compte rendu reste celle des pièces jointes.
7. Chevauchement des fichiers `meetings/**` avec une future session (registre : U, SCR-S1).

**Ce qui NE doit PAS être fait** :
- Réveiller les sessions de domaine (CF, SD, UC08, AP, SEC, STU, SAV, PIL) ; elles n'ont rien à voir.
- Diffuser quoi que ce soit (RC-6) : pas de serveur, de lien partageable, de Google Slides ; la vue publique est locale.
- Rendre un convertisseur obligatoire, le télécharger ou le redistribuer ; présumer qu'un composant gratuit est redistribuable (CLAUDE.md).
- Écrire un moteur de rendu PPTX maison (option C).
- Donner à la fenêtre publique l'accès complet au canal d'appel du backend ; modifier `print-host.ts` pour l'y faire servir.
- Enregistrer en base le point courant ou la diapositive courante (la console est un état local par décision) ; modifier les contrats du backend ou les migrations.
- Y mêler les catégories de remarques par acteur (pack DSI, D-36, non validé) ou les types « réserve ».
- Annoncer « terminé » sans essai Electron à deux fenêtres sur le produit assemblé (CLAUDE.md).

## 9. Auto-critique

- **Fidélité aux décisions** : j'ai vérifié que SCR-S1 décide « second écran hors périmètre » et « ouvrir le `.pptx` suffit » ; D-38 réouvre expressément ce point, donc D1 le pose comme décision et non comme acquis. Citations RC reprises du texte du recadrage ; RC-6 (« ne sert plus à la diffusion ») est respectée parce que la vue publique est locale (corrigé : j'avais d'abord oublié de le dire).
- **« Manque » réellement absent ?** Recherches sur le code et sur les branches (§3-4). Limite : je n'ai pas relu `package.json` ligne à ligne ; l'absence de pdf.js est donc **[N]**, notée comme telle. J'ai aussi cherché si la conversion en images existe : `previewPdf` produit un PDF seulement ; le passage PDF → image est bien un manque.
- **Affirmation à ne pas surestimer** : « la sortie PNG de LibreOffice ne donne que la première diapositive » est une connaissance générale que je n'ai **pas** vérifiée ici ; je l'ai donc écartée du chiffrage (le chemin retenu est PDF + rendu de pages).
- **Fichiers complets ?** `main.ts` et `preload.ts` : propriétaire exact non trouvé au registre (seules des lignes CH-78 et UC42.copie-secret les citent) → noté comme point ouvert plutôt que deviné. `isTrustedSender` suffit à admettre une seconde fenêtre chargeant le même `index.html`, mais ce n'est pas essayé [N].
- **Chiffres** : toutes les estimations sont des hypothèses ; l'écart entre A (2-4 %) et la comparaison (4-6 %) vient de la console déjà livrée par S1 ; si le propriétaire préfère la prudence, retenir la fourchette haute de la comparaison.
- **Ce que je n'ai pas fait** : aucun lancement de LibreOffice ni d'Electron ; aucune mesure de poids d'un composant de rendu ; aucune lecture du détail de `SessionPanel.tsx` au-delà des pièces jointes.
