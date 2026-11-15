# D228-PORT-4 — balayage de portabilité Windows des essais, part 4 sur 8 (D-228)

Branche `claude/d228-port-4`. **Rien n'est prouvé sous Windows** : aucun ouvrier Windows ici, aucune exécution GitHub Actions. Chaque constat porte sa marque ([certain], [probable], [hypothèse], sans objet). Résultat : **aucun essai de la part n'a été modifié** (aucun [certain] ni [probable] trouvé).

## Fichiers attribués

251 fichiers `tests/unit-web/*.test.ts(x)` de `tests/unit-web/a1-glossaire.test.ts` à `tests/unit-web/ux-garde-sortie.test.ts` inclus, hors exclus (compte vérifié : **251**). Liste exacte :

- `tests/unit-web/a1-glossaire.test.ts`
- `tests/unit-web/a1-menu-defaut.test.ts`
- `tests/unit-web/a1-menu-plus.test.ts`
- `tests/unit-web/a2-modele-exemple-etapes.test.ts`
- `tests/unit-web/a4-corbeille-liste.test.ts`
- `tests/unit-web/a4-rappels-centre.test.ts`
- `tests/unit-web/a4-rappels-chargement-partage.test.ts`
- `tests/unit-web/a4-rappels-declencheur.test.ts`
- `tests/unit-web/a5-projet-corbeille-ecrans.test.ts`
- `tests/unit-web/a5-projet-corbeille-textes.test.ts`
- `tests/unit-web/a5-restaurer-fiche.test.ts`
- `tests/unit-web/a5b-fiche-supprimee-acces.test.ts`
- `tests/unit-web/assistant-accord-lectures.test.ts`
- `tests/unit-web/assistant-accord-onglet.test.ts`
- `tests/unit-web/assistant-accord.test.ts`
- `tests/unit-web/assistant-administration-accord.test.ts`
- `tests/unit-web/assistant-administration.test.ts`
- `tests/unit-web/assistant-projet.test.ts`
- `tests/unit-web/assistants-validation-alertes.test.ts`
- `tests/unit-web/aud-1-archivage-motif.test.ts`
- `tests/unit-web/aud-1-mots.test.ts`
- `tests/unit-web/aud-1-retrait-etape.test.ts`
- `tests/unit-web/aud-2-references.test.ts`
- `tests/unit-web/aud-3-chargeurs.test.ts`
- `tests/unit-web/aud-3-filtres-accents.test.ts`
- `tests/unit-web/aud-5-annuler-pendant-operation.test.ts`
- `tests/unit-web/aud-5-deverrouillage-simultane.test.ts`
- `tests/unit-web/aud-6-pluriel-parentheses.test.ts`
- `tests/unit-web/aud-8-client.test.ts`
- `tests/unit-web/aud-8-issues-fr.test.ts`
- `tests/unit-web/aud-8-journal-actions.test.ts`
- `tests/unit-web/aud-8-mots.test.ts`
- `tests/unit-web/audit-audio-capture.test.ts`
- `tests/unit-web/audit-identity-copies.test.ts`
- `tests/unit-web/b1-visionneuse-ecrans.test.ts`
- `tests/unit-web/b1-visionneuse-moteur.test.ts`
- `tests/unit-web/b2-brouillon-modele.test.ts`
- `tests/unit-web/b2-champs-modele.test.ts`
- `tests/unit-web/b2-generer-formulaire.test.ts`
- `tests/unit-web/b2-mots-modeles.test.ts`
- `tests/unit-web/b3-reprise-ecrans.test.ts`
- `tests/unit-web/b4-reprise-ecrans.test.ts`
- `tests/unit-web/backup-annulation-reste.test.ts`
- `tests/unit-web/backup-autos-chargement.test.ts`
- `tests/unit-web/backup-restauration-copie.test.ts`
- `tests/unit-web/c1-compte-rendu-choix.test.ts`
- `tests/unit-web/c2-notice-par-defaut.test.ts`
- `tests/unit-web/c2-panneau-etats.test.ts`
- `tests/unit-web/c2-procedure.test.ts`
- `tests/unit-web/c2-vocabulaire.test.ts`
- `tests/unit-web/cal-cadence-ecrans.test.ts`
- `tests/unit-web/cal-charge-ecrans.test.ts`
- `tests/unit-web/cal-e-integration.test.ts`
- `tests/unit-web/cal-echeance-repetee-jours.test.ts`
- `tests/unit-web/cal-gestes-ecrans.test.ts`
- `tests/unit-web/cal-jours-equipe-ecran.test.ts`
- `tests/unit-web/cal-k-integration.test.ts`
- `tests/unit-web/cal-l-integration-ecrans.test.ts`
- `tests/unit-web/cal-personnes-ecrans-relance1.test.ts`
- `tests/unit-web/cal-personnes-ecrans.test.ts`
- `tests/unit-web/cal-planning-ecrans.test.ts`
- `tests/unit-web/cal-planning-pret-ecrans.test.ts`
- `tests/unit-web/cal-pret-chargeurs.test.ts`
- `tests/unit-web/cal-pret-ecrans.test.ts`
- `tests/unit-web/cal-rappels-ecrans.test.ts`
- `tests/unit-web/cal-rappels-jours.test.ts`
- `tests/unit-web/cal-rythme-equipe-ecran.test.ts`
- `tests/unit-web/code-cle-ecrans.test.ts`
- `tests/unit-web/code-cle-textes.test.ts`
- `tests/unit-web/code-client-compte.test.ts`
- `tests/unit-web/code-defaut-rejoindre.test.ts`
- `tests/unit-web/code-defaut.test.ts`
- `tests/unit-web/code-invitation.test.ts`
- `tests/unit-web/code-journal-libelles.test.ts`
- `tests/unit-web/compte-attendu-client.test.ts`
- `tests/unit-web/conflits-libelles.test.ts`
- `tests/unit-web/connectors-equipe-bandeau.test.ts`
- `tests/unit-web/connectors-lignes-signalees.test.ts`
- `tests/unit-web/connectors-source-form.test.ts`
- `tests/unit-web/connectors-valeurs-recues.test.ts`
- `tests/unit-web/connexion-outil-fiche.test.ts`
- `tests/unit-web/connexion-statut-defaut.test.ts`
- `tests/unit-web/corr-audit-47-assistant.test.ts`
- `tests/unit-web/corr-audit-47-kanban.test.ts`
- `tests/unit-web/corr-course-compte.test.ts`
- `tests/unit-web/corr-t12-reprise.test.ts`
- `tests/unit-web/d1a-kanban-ecrans.test.ts`
- `tests/unit-web/d1a-kanban-ordre.test.ts`
- `tests/unit-web/d1b-kanban-ecrans.test.ts`
- `tests/unit-web/d1b-kanban-textes.test.ts`
- `tests/unit-web/d2a-filtre-pur.test.ts`
- `tests/unit-web/d2a-kanban-ecrans.test.ts`
- `tests/unit-web/d2a-textes.test.ts`
- `tests/unit-web/d2b-commentaires-ecrans.test.ts`
- `tests/unit-web/d2b-pieces-ecrans.test.ts`
- `tests/unit-web/d3-terminee-ecrans.test.ts`
- `tests/unit-web/documents-modele-diffusion.test.ts`
- `tests/unit-web/documents-releve.test.ts`
- `tests/unit-web/documents-version-cedee.test.ts`
- `tests/unit-web/e-methode-assistant.test.ts`
- `tests/unit-web/e-methode-essai-ecran.test.ts`
- `tests/unit-web/e-methode-mots.test.ts`
- `tests/unit-web/e-methode-publication.test.ts`
- `tests/unit-web/f1b-ecrans.test.ts`
- `tests/unit-web/f2-ecrans.test.ts`
- `tests/unit-web/f3-ecrans.test.ts`
- `tests/unit-web/f3b-ecrans.test.ts`
- `tests/unit-web/f3b-textes.test.ts`
- `tests/unit-web/f3c-message-inconnu.test.ts`
- `tests/unit-web/f3d-ecrans.test.ts`
- `tests/unit-web/g33-visionneur-unite.test.ts`
- `tests/unit-web/g41-revue-sm29.test.ts`
- `tests/unit-web/g46-confirm-close-occupe.test.ts`
- `tests/unit-web/g46-filtres-ligatures.test.ts`
- `tests/unit-web/g46-journal-integrite-erreur.test.ts`
- `tests/unit-web/g46-recherche-suite-erreur.test.ts`
- `tests/unit-web/history-libelles.test.ts`
- `tests/unit-web/hosting-token-oubli.test.ts`
- `tests/unit-web/import-profil-neutre.test.ts`
- `tests/unit-web/join-marqueur.test.ts`
- `tests/unit-web/klibre-ecrans.test.ts`
- `tests/unit-web/m1-mots-ecrans.test.ts`
- `tests/unit-web/meetings-pieces-indisponibles.test.ts`
- `tests/unit-web/menu-choix.test.ts`
- `tests/unit-web/mineurs-passe-v11.test.ts`
- `tests/unit-web/minutes-motif.test.ts`
- `tests/unit-web/module-panels.test.ts`
- `tests/unit-web/onenote-actions-pdf.test.ts`
- `tests/unit-web/pil-boutons-droits.test.ts`
- `tests/unit-web/pil-champ-personne.test.ts`
- `tests/unit-web/pil-mon-travail-moi.test.ts`
- `tests/unit-web/portfolio-extremite-masquee.test.ts`
- `tests/unit-web/portfolio-extremite-remplacement.test.ts`
- `tests/unit-web/projet-champ-reference.test.ts`
- `tests/unit-web/recordings-accord.test.ts`
- `tests/unit-web/recordings-excerpts.test.ts`
- `tests/unit-web/recordings-lectures-gardees.test.ts`
- `tests/unit-web/recordings-shares.test.ts`
- `tests/unit-web/restauration-alerte-dossier.test.ts`
- `tests/unit-web/session-console-meeting-id.test.ts`
- `tests/unit-web/session-console.test.ts`
- `tests/unit-web/slide-page.test.ts`
- `tests/unit-web/sm07-integration.test.ts`
- `tests/unit-web/sm09-frise.test.ts`
- `tests/unit-web/sm10-problemes.test.ts`
- `tests/unit-web/sm11-versions-ecrans.test.ts`
- `tests/unit-web/sm12-galerie-ecrans.test.ts`
- `tests/unit-web/sm13-ecrans-v2.test.ts`
- `tests/unit-web/sm14-ecrans-points.test.ts`
- `tests/unit-web/sm15-criticite-ecran.test.ts`
- `tests/unit-web/sm16-diff-ecrans.test.ts`
- `tests/unit-web/sm17-ecrans-documents.test.ts`
- `tests/unit-web/sm18-pack-ecrans.test.ts`
- `tests/unit-web/sm19-ecrans-modele.test.ts`
- `tests/unit-web/sm20-ecrans-reunions.test.ts`
- `tests/unit-web/sm22-ecrans-regles.test.ts`
- `tests/unit-web/sm23-ecran-scenarios.test.ts`
- `tests/unit-web/sm24-ecrans.test.ts`
- `tests/unit-web/sm25-assistant-ecrans.test.ts`
- `tests/unit-web/sm25-assistant-flux.test.ts`
- `tests/unit-web/sm26-ecrans-attendus.test.ts`
- `tests/unit-web/sm29-cibles-problemes.test.ts`
- `tests/unit-web/sm29-essai-a-la-creation.test.ts`
- `tests/unit-web/sm29-mots-ecran.test.ts`
- `tests/unit-web/sm33-ecran-unite.test.ts`
- `tests/unit-web/sm34-bibliotheque-version.test.ts`
- `tests/unit-web/studio-garde-sortie.test.ts`
- `tests/unit-web/sync-divergence-recue.test.ts`
- `tests/unit-web/sync-dossier-recuperation-ecran.test.ts`
- `tests/unit-web/sync-dossier-recuperation-page.test.ts`
- `tests/unit-web/sync-page-empreinte.test.ts`
- `tests/unit-web/sync-point-move-leave-erreur.test.ts`
- `tests/unit-web/sync-point-move-leave.test.ts`
- `tests/unit-web/sync-titulaire.test.ts`
- `tests/unit-web/t10-recherche-ecrans.test.ts`
- `tests/unit-web/t10-recherche-textes.test.ts`
- `tests/unit-web/t11-echeance-ecrans.test.ts`
- `tests/unit-web/t11-ecrans.test.ts`
- `tests/unit-web/t11-repetition-ecrans.test.ts`
- `tests/unit-web/t11-textes.test.ts`
- `tests/unit-web/t12-echeances-ecrans.test.ts`
- `tests/unit-web/t12-echeances-textes.test.ts`
- `tests/unit-web/t12-plafond-ecrans.test.ts`
- `tests/unit-web/t12-regles-ecrans.test.ts`
- `tests/unit-web/t12-regles-textes.test.ts`
- `tests/unit-web/t4-colonne-accueil-ecrans.test.ts`
- `tests/unit-web/t4-colonnes-ecrans.test.ts`
- `tests/unit-web/t4-ecrans.test.ts`
- `tests/unit-web/t4-rappels-chargement.test.ts`
- `tests/unit-web/t4-textes.test.ts`
- `tests/unit-web/t4-toutes-ecrans.test.ts`
- `tests/unit-web/t5-choix-ecrans.test.ts`
- `tests/unit-web/t5-collage-ecrans.test.ts`
- `tests/unit-web/t5-ecrans.test.ts`
- `tests/unit-web/t5-modeles-ecrans.test.ts`
- `tests/unit-web/t5-textes.test.ts`
- `tests/unit-web/t6-colonnes-ecrans.test.ts`
- `tests/unit-web/t6-colonnes-textes.test.ts`
- `tests/unit-web/t6-copie-ecrans.test.ts`
- `tests/unit-web/t6-repli-ecrans.test.ts`
- `tests/unit-web/t6-repli-textes.test.ts`
- `tests/unit-web/t6-tri-ecrans.test.ts`
- `tests/unit-web/t6-tri-textes.test.ts`
- `tests/unit-web/t7-description-ecrans.test.ts`
- `tests/unit-web/t7-ecrans.test.ts`
- `tests/unit-web/t7-rappels-cases-centre.test.ts`
- `tests/unit-web/t7-rappels-cases-chargement.test.ts`
- `tests/unit-web/t7-textes.test.ts`
- `tests/unit-web/t8-calendrier-ecrans.test.ts`
- `tests/unit-web/t8-calendrier-textes.test.ts`
- `tests/unit-web/t8-liste-etiquettes-ecrans.test.ts`
- `tests/unit-web/t8-planning-ecrans.test.ts`
- `tests/unit-web/t8-planning-textes.test.ts`
- `tests/unit-web/t8-repartition-ecrans.test.ts`
- `tests/unit-web/t8-repartition-textes.test.ts`
- `tests/unit-web/t9-copie-ecrans.test.ts`
- `tests/unit-web/t9-copie-textes.test.ts`
- `tests/unit-web/t9-export-ecrans.test.ts`
- `tests/unit-web/t9-export-textes.test.ts`
- `tests/unit-web/t9-impression-ecrans.test.ts`
- `tests/unit-web/t9-impression-textes.test.ts`
- `tests/unit-web/t9-marques-ecrans.test.ts`
- `tests/unit-web/t9-marques-textes.test.ts`
- `tests/unit-web/t9-modeles-ecrans.test.ts`
- `tests/unit-web/tl1-ecrans.test.ts`
- `tests/unit-web/tl1b-centre.test.ts`
- `tests/unit-web/tl1b-chargement.test.ts`
- `tests/unit-web/tl1b-declencheur.test.ts`
- `tests/unit-web/tl1b-ecran-sans-effet.test.ts`
- `tests/unit-web/tl2-menu-ecrans.test.ts`
- `tests/unit-web/tl2-textes.test.ts`
- `tests/unit-web/tl3-ecrans.test.ts`
- `tests/unit-web/tl3-filtre-pur.test.ts`
- `tests/unit-web/tl3-memoire-session.test.ts`
- `tests/unit-web/tl3-personne.test.ts`
- `tests/unit-web/tl3-touches.test.ts`
- `tests/unit-web/tl3-vues.test.ts`
- `tests/unit-web/tl3b-export-portee.test.ts`
- `tests/unit-web/tl3b-export-textes.test.ts`
- `tests/unit-web/tl3c-export-textes.test.ts`
- `tests/unit-web/tl3c-export-vues.test.ts`
- `tests/unit-web/toast-fermeture.test.ts`
- `tests/unit-web/toast-traversee.test.ts`
- `tests/unit-web/ux-aide-etats.test.ts`
- `tests/unit-web/ux-changement-compte.test.ts`
- `tests/unit-web/ux-cles-reservees.test.ts`
- `tests/unit-web/ux-comprendre-les-champs.test.ts`
- `tests/unit-web/ux-copie-partielle.test.ts`
- `tests/unit-web/ux-fiche-statut.test.ts`
- `tests/unit-web/ux-gains-rapides.test.ts`
- `tests/unit-web/ux-garde-sortie.test.ts`

Note de tête : la branche existait déjà à `c30e604` (D-227, avec D-226) ; `claude/scr-integration` locale/distante est à `43fbdd8` (D-214), qui n'est **pas** un descendant de `c30e604` et ne contient ni D-226 ni D-227. La part de 251 fichiers se calcule identique sur `c30e604` ; je suis resté sur `c30e604` (point ouvert : confirmer que « tête extraite » vise bien cette tête et non `scr-integration`).

## Constats

Méthode : motifs sur la part entière (`process.platform`, `navigator.platform`, `os.EOL`, `/tmp`, `tmpdir`, `realpath`, `symlink`, `spawn`/`exec`, `node:path`, `node:fs`, `file://`, `.pathname`, `fileURLToPath`, `__dirname`, `process.cwd`, `process.env`, `toLocale*`, `Intl`, `new Date`, `TZ`, `localeCompare`, `.sort()`, Ctrl/Meta, `\r\n`, chemins `C:\`, `/x/…`), puis lecture du code du produit appelé.

Sans objet (vérifié dans le code du produit) :
- **Aucun** essai de la part ne crée de fichier, de lien, de processus ni de dossier temporaire : pas de `tmpdir`, `realpath`, `symlink`, `spawn`, `chmod`, `mkdtemp`, `process.cwd`, `__dirname`, `.pathname`, `fileURLToPath`, `os.EOL`, `navigator.platform`. Les catégories « casse NTFS », « READONLY », « tube MSYS2 », « noms interdits » ne s'appliquent pas.
- Chemins en dur : `b2-brouillon-modele` (`/tmp/corrige.docx`), `f1b`/`f2-ecrans` (`/partage/projets-partages/…`), `t9-*` (`/x/y.pdf`), `meetings-pieces-indisponibles` (`C:/esp/…`) sont des valeurs d'entrée de simulations qui ressortent telles quelles ; le produit ne les normalise pas (`f2-ecrans` vérifie même que le rendu n'emploie ni `path.join`, ni séparateur) : sans objet.
- `aud-8-client` (`joinPath`) : `src/renderer/api/client.ts:260-266` lit `window.projectOs?.platform` ; l'essai pose `vi.stubGlobal('window', {})` → `'unknown'`, séparateur déduit du chemin donné (`\` si présent). Identique sous Windows : sans objet.
- `sm10-problemes` « aucun raccourci Ctrl+Q sous Windows » : lit le texte de `process.platform === 'win32' ? undefined : 'CmdOrCtrl+Q'` dans la source, n'évalue pas la plateforme : sans objet.
- Raccourcis (`t10-recherche-ecrans`, `t6-colonnes-ecrans`, `tl3-touches`) : le produit teste `ctrlKey || metaKey` sans lire la plateforme (`src/renderer/features/search/use-search.ts:227`) ; les essais passent les deux : sans objet.
- Tris `localeCompare` du produit : soit ISO/ASCII, soit `'fr'` explicite (`project-trash-model.ts:62`, `view-table.ts:60`, …) : indépendants de la locale de l'ouvrier. Aucun `toLocale*`/`Intl` sans locale dans les essais ; `VaultPanel`/`VaultGate` (`toLocaleString()` sans locale, `src/renderer/features/vault/`) ne sont rendus par aucun essai de la part.
- Lectures de sources (`import.meta.glob`, `?raw`, `readFileSync(new URL(…, import.meta.url))`) : Vite et `URL` normalisent en `/` sous Windows ; les clés `'../../src/…'` et `.endsWith('/renderer/api/client.ts')` restent valides : sans objet.
- Fins de ligne : le flux (`.github/workflows/recette-windows.yml`, étapes `git config --global core.autocrlf false` avant chaque `actions/checkout`) extrait en **LF** : les essais qui coupent des sources sur `\n` voient du LF. Sans objet pour la recette.

Aucun défaut du produit sous Windows trouvé dans la part (voir Demandes).

## Corrections

Aucune. Aucun [certain] ni [probable] ; `git diff` limité à cette fiche.

## Demandes

Aucune (aucun défaut du produit sous Windows relevé dans la part). Aucun défaut d'aide relevé pour la part 0.

## Hypothèses

1. [hypothèse, poste de développeur Windows seulement, hors recette] Avec `core.autocrlf=true` (réglage par défaut de Git for Windows), les sources lues par les essais seraient en CRLF. Seuls `cal-jours-equipe-ecran`, `cal-personnes-ecrans` et `ux-aide-etats` normalisent `\r\n`. Les autres essais qui coupent sur `\n` ou testent des motifs multi-lignes sur une source (`toast-traversee` avec le drapeau `m`, `sm20-ecrans-reunions`, `sm22-ecrans-regles`, `f1b-ecrans`, `e-methode-mots`, `m1-mots-ecrans`, `f2-ecrans`…) n'ont pas été éprouvés en CRLF. Sans effet sur la recette (LF).
2. [hypothèse] `corr-audit-47-assistant` pose `process.env.TZ = 'Europe/Paris'` en cours d'essai et attend que `new Date()` suive. Node (≥ 13) notifie ICU du changement de `TZ` ; sur Windows je n'ai pas pu confirmer que le nom IANA est honoré. Si ce n'était pas le cas, l'essai échouerait sur le premier `expect` (échec net, pas de faux vert). Aucun changement.
3. [hypothèse, latent, non propre à Windows] Dépendance au fuseau de l'ouvrier : rejoué sous Linux avec `TZ=Pacific/Auckland` (UTC+13), 6 essais échouent parce qu'ils écrivent en dur une date locale attendue pour un instant UTC : `d3-terminee-ecrans` (3 : `AT = '2026-10-12T12:00:00Z'` attendu « 12/10/2026 »), `f1b-ecrans` (« 49 jours », reçu 48), `sm26-ecrans-attendus` (2 : « 03/11/2026 », reçu 04/11). Ils passent en UTC et `America/Los_Angeles`. L'ouvrier windows-2022 hébergé est en UTC : aucun effet attendu sur la recette ; à fixer par `TZ` dans la config d'essais (part 0) si un poste hors UTC±11 est visé.
4. [hypothèse] Locale de l'ouvrier : rejoué sous Linux avec `LC_ALL=C` : aucun écart. Non éprouvé sous la locale Windows.

## Vérifications

Environnement : Linux, Node du conteneur, `npm ci --ignore-scripts` puis `node scripts/ensure-electron.mjs` (électron installé).

- `npm run typecheck` : sortie 0.
- Part entière, une fois : `npx vitest run <251 fichiers>` → **Test Files 251 passed (251) ; Tests 2552 passed (2552)**, code 0.
- Sondes de portabilité (pas des preuves Windows) : `TZ=America/Los_Angeles LC_ALL=C` → 251 / 2552 verts ; `TZ=Pacific/Auckland LC_ALL=C` → 3 fichiers, 6 essais en échec (hypothèse 3).
- `git diff` : seule la fiche change ; aucune assertion modifiée.
- **Rien n'est prouvé sous Windows.**
