# D228-PORT-1 — balayage de portabilité Windows des essais, part 1 sur 8 (D-228)

Tête de départ : `claude/scr-integration` (`c30e604`). Branche : `claude/d228-port-1`. **Rien n'a été exécuté sous Windows** : chaque constat est une lecture du code (essai et produit) fondée sur une règle de Node ou de Windows ; il garde sa marque **[certain]**, **[probable]**, **[hypothèse]**.

## Fichiers attribués

251 fichiers, tous sous `tests/integration/` (calcul de la consigne, `LC_ALL=C`, de `a1-menu-preferences.test.ts` à `f1a-resume-evenement.test.ts` inclus, hors exclus ; compte vérifié : 251). Liste exacte :

- `tests/integration/a1-menu-preferences.test.ts`
- `tests/integration/a2-methodes-deux-postes.test.ts`
- `tests/integration/a2-methodes-document.test.ts`
- `tests/integration/a2-modele-exemple.test.ts`
- `tests/integration/a4-corbeille.test.ts`
- `tests/integration/a5-projet-corbeille-api.test.ts`
- `tests/integration/a5-projet-corbeille-consommateurs.test.ts`
- `tests/integration/a5-projet-corbeille-deux-postes.test.ts`
- `tests/integration/a5b-fiche-supprimee-deux-postes.test.ts`
- `tests/integration/a5b-fiche-supprimee-droits.test.ts`
- `tests/integration/acces-acceptation-proposition.test.ts`
- `tests/integration/acces-canaux-reunion.test.ts`
- `tests/integration/acces-copies.test.ts`
- `tests/integration/acces-fuites-balayage-complet.test.ts`
- `tests/integration/acces-fuites-balayage.test.ts`
- `tests/integration/acces-fuites-charge-colonnes.test.ts`
- `tests/integration/acces-fuites-executions-assistant.test.ts`
- `tests/integration/acces-fuites-historique.test.ts`
- `tests/integration/acces-fuites-imports-apercu.test.ts`
- `tests/integration/acces-fuites-listes.test.ts`
- `tests/integration/acces-fuites-preparation-divergences.test.ts`
- `tests/integration/acces-historique-lecture.test.ts`
- `tests/integration/acces-lire-pour-modifier.test.ts`
- `tests/integration/acces-rattachement-deux-postes.test.ts`
- `tests/integration/acces-rattachement-envoi.test.ts`
- `tests/integration/acces-rattachement-reunion.test.ts`
- `tests/integration/acces-refus-a-blanc.test.ts`
- `tests/integration/acces-regeneration.test.ts`
- `tests/integration/acces-resume-projet-partiel.test.ts`
- `tests/integration/access-compte-attendu.test.ts`
- `tests/integration/access-delegation.test.ts`
- `tests/integration/access-exports-l18.test.ts`
- `tests/integration/access-link-ends-mask.test.ts`
- `tests/integration/access-mission3.test.ts`
- `tests/integration/access-panels.test.ts`
- `tests/integration/access-phase-roles.test.ts`
- `tests/integration/access-pin.test.ts`
- `tests/integration/access-portfolio-export.test.ts`
- `tests/integration/access-precisions-m.test.ts`
- `tests/integration/access-reach.test.ts`
- `tests/integration/access-recordings.test.ts`
- `tests/integration/access-replay-scope.test.ts`
- `tests/integration/access-review-m2.test.ts`
- `tests/integration/access-review-m2r1.test.ts`
- `tests/integration/access-review-r1.test.ts`
- `tests/integration/access-review-r2.test.ts`
- `tests/integration/access-review-r3.test.ts`
- `tests/integration/access-service-writes.test.ts`
- `tests/integration/access-sources.test.ts`
- `tests/integration/access-ui-precisions.test.ts`
- `tests/integration/access.test.ts`
- `tests/integration/api-guard.test.ts`
- `tests/integration/aud-1-copie-nom-long.test.ts`
- `tests/integration/aud-1-garde-methodes.test.ts`
- `tests/integration/aud-2-mots.test.ts`
- `tests/integration/aud-2-noms-invisibles.test.ts`
- `tests/integration/aud-4-connecteurs-colonnes.test.ts`
- `tests/integration/aud-4-imports-ecritures.test.ts`
- `tests/integration/aud-4-imports-messages.test.ts`
- `tests/integration/aud-4-reunions-points.test.ts`
- `tests/integration/aud-5-fermeture.test.ts`
- `tests/integration/aud-5-fournisseur-coffre-verrouille.test.ts`
- `tests/integration/aud-5-hebergement-coffre.test.ts`
- `tests/integration/aud-5-reconnaitre-coffre-verrouille.test.ts`
- `tests/integration/aud-5-rendre-refus-ecriture.test.ts`
- `tests/integration/aud-5-sauvegarde-auto-coffre.test.ts`
- `tests/integration/aud-5-sauvegarde-nettoyage-refuse.test.ts`
- `tests/integration/aud-6-generation.test.ts`
- `tests/integration/aud-6-limites.test.ts`
- `tests/integration/aud-7-fichiers-depart.test.ts`
- `tests/integration/aud-7-fichiers-refuses.test.ts`
- `tests/integration/audit-audio-purge.test.ts`
- `tests/integration/audit-data-integrity.test.ts`
- `tests/integration/audit-identity-vault.test.ts`
- `tests/integration/audit-lignes-poste.test.ts`
- `tests/integration/audit-provider-citations.test.ts`
- `tests/integration/audit.test.ts`
- `tests/integration/b2-champs-deux-postes.test.ts`
- `tests/integration/b2-emplacements-accents-formats.test.ts`
- `tests/integration/b2-fichier-modele.test.ts`
- `tests/integration/b2-generation-champs.test.ts`
- `tests/integration/b3-reprise-api.test.ts`
- `tests/integration/b3-reprise-deux-postes.test.ts`
- `tests/integration/b4-reprise-autre-api.test.ts`
- `tests/integration/b4-reprise-autre-deux-postes.test.ts`
- `tests/integration/backup-anonymisation.test.ts`
- `tests/integration/backup-dossier-documents.test.ts`
- `tests/integration/backup-export-clair-contrat.test.ts`
- `tests/integration/backup-export-clair.test.ts`
- `tests/integration/backup-export-stream.test.ts`
- `tests/integration/backup-interruptions.test.ts`
- `tests/integration/backup-restore-dossier-cree.test.ts`
- `tests/integration/backup-restore-lecture-seule.test.ts`
- `tests/integration/backup-schedule-echeances.test.ts`
- `tests/integration/backup-schedule-rotation.test.ts`
- `tests/integration/backup-schedule-run.test.ts`
- `tests/integration/backup-schedule-store.test.ts`
- `tests/integration/backup.test.ts`
- `tests/integration/baselines-cost.test.ts`
- `tests/integration/baselines.test.ts`
- `tests/integration/c1-compte-rendu-choix.test.ts`
- `tests/integration/c1-resume-ia.test.ts`
- `tests/integration/c2-avancement-annulation.test.ts`
- `tests/integration/c2-mesure-api.test.ts`
- `tests/integration/c2-moteur-etat.test.ts`
- `tests/integration/cal-c-integration.test.ts`
- `tests/integration/cal-cadence-serveur.test.ts`
- `tests/integration/cal-charge-fuites.test.ts`
- `tests/integration/cal-charge-pret-serveur.test.ts`
- `tests/integration/cal-charge-serveur.test.ts`
- `tests/integration/cal-d-integration.test.ts`
- `tests/integration/cal-echeance-repetee-jours.test.ts`
- `tests/integration/cal-echeances-serveur.test.ts`
- `tests/integration/cal-gestes-repetitions.test.ts`
- `tests/integration/cal-l-integration.test.ts`
- `tests/integration/cal-personnes-api.test.ts`
- `tests/integration/cal-personnes-fuites.test.ts`
- `tests/integration/cal-personnes-relance1.test.ts`
- `tests/integration/cal-planning-ecrivain.test.ts`
- `tests/integration/cal-planning-fuites.test.ts`
- `tests/integration/cal-planning-pret.test.ts`
- `tests/integration/cal-planning-serveur.test.ts`
- `tests/integration/cal-pret-aujourdhui.test.ts`
- `tests/integration/cal-pret-echeance-serveur.test.ts`
- `tests/integration/cal-pret-fichier-forge.test.ts`
- `tests/integration/cal-pret-fichier.test.ts`
- `tests/integration/cal-pret-fuites.test.ts`
- `tests/integration/cal-pret-jours.test.ts`
- `tests/integration/cal-rythme-equipe-api.test.ts`
- `tests/integration/cal-workcal-api.test.ts`
- `tests/integration/cal-workcal-droits.test.ts`
- `tests/integration/cal-workcal-portees.test.ts`
- `tests/integration/capture-precablage.test.ts`
- `tests/integration/checklists-deux-postes.test.ts`
- `tests/integration/checklists.test.ts`
- `tests/integration/cloture-enregistrements.test.ts`
- `tests/integration/cloture-partages-enregistrements.test.ts`
- `tests/integration/code-cle-recuperation.test.ts`
- `tests/integration/code-defaut-equipe.test.ts`
- `tests/integration/code-invitation.test.ts`
- `tests/integration/collab-doc-sondes.test.ts`
- `tests/integration/collaboration-l7-preuve.test.ts`
- `tests/integration/communications-deux-postes.test.ts`
- `tests/integration/communications.test.ts`
- `tests/integration/connectors-acces-realignement.test.ts`
- `tests/integration/connectors-access.test.ts`
- `tests/integration/connectors-azure-devops-server.test.ts`
- `tests/integration/connectors-caldav.test.ts`
- `tests/integration/connectors-calendar-import.test.ts`
- `tests/integration/connectors-compte-partiel.test.ts`
- `tests/integration/connectors-equipe-constat.test.ts`
- `tests/integration/connectors-formats.test.ts`
- `tests/integration/connectors-gitlab.test.ts`
- `tests/integration/connectors-jeton-en-tete.test.ts`
- `tests/integration/connectors-lecteur-partiel.test.ts`
- `tests/integration/connectors-lien-orphelin.test.ts`
- `tests/integration/connectors-mail.test.ts`
- `tests/integration/connectors-openproject.test.ts`
- `tests/integration/connectors-portees.test.ts`
- `tests/integration/connectors-redmine.test.ts`
- `tests/integration/connectors-references-uniques.test.ts`
- `tests/integration/connectors-rest.test.ts`
- `tests/integration/connectors-station.test.ts`
- `tests/integration/connectors-usage-guard-carddav.test.ts`
- `tests/integration/connectors-usage-guard-catalogue.test.ts`
- `tests/integration/connectors-usage-guard-feed.test.ts`
- `tests/integration/connectors-usage-guard-git.test.ts`
- `tests/integration/connectors-usage-guard-ldap.test.ts`
- `tests/integration/connectors-usage-guard.test.ts`
- `tests/integration/connectors-valeurs-recues.test.ts`
- `tests/integration/connectors-webdav.test.ts`
- `tests/integration/connectors-xlsx-long.test.ts`
- `tests/integration/connectors.test.ts`
- `tests/integration/content-store-temporaires-lecture-seule.test.ts`
- `tests/integration/controle-chevauchements.test.ts`
- `tests/integration/copies-lecture.test.ts`
- `tests/integration/copies-partielles.test.ts`
- `tests/integration/copies-titulaire.test.ts`
- `tests/integration/copies-v2.test.ts`
- `tests/integration/corr-audit-47-contenus-taille.test.ts`
- `tests/integration/corr-audit-47-depot-droit.test.ts`
- `tests/integration/corr-audit-47-journal-sujets.test.ts`
- `tests/integration/corr-audit-47-portefeuille.test.ts`
- `tests/integration/corr-audit-47-tableau-rejeu.test.ts`
- `tests/integration/corr-course-compte.test.ts`
- `tests/integration/corr-projetfile-listes.test.ts`
- `tests/integration/corr-ui-portee.test.ts`
- `tests/integration/corr-version-projet-forge.test.ts`
- `tests/integration/corr-version-projet-postes.test.ts`
- `tests/integration/d1a-ordre-api.test.ts`
- `tests/integration/d1a-ordre-deux-postes.test.ts`
- `tests/integration/d1b-colonnes-api.test.ts`
- `tests/integration/d1b-colonnes-deux-postes.test.ts`
- `tests/integration/d2a-etiquettes-api.test.ts`
- `tests/integration/d2a-etiquettes-deux-postes.test.ts`
- `tests/integration/d2a-limite-api.test.ts`
- `tests/integration/d2a-limite-deux-postes.test.ts`
- `tests/integration/d2b-commentaires-api.test.ts`
- `tests/integration/d2b-commentaires-deux-postes.test.ts`
- `tests/integration/d2b-pieces-api.test.ts`
- `tests/integration/d2b-pieces-deux-postes.test.ts`
- `tests/integration/d3-terminee-api.test.ts`
- `tests/integration/d3-terminee-deux-postes.test.ts`
- `tests/integration/d3-terminee-sans-effet.test.ts`
- `tests/integration/doc-modeles-deux-postes.test.ts`
- `tests/integration/doc-modeles-point.test.ts`
- `tests/integration/doc-versions-droit-retire.test.ts`
- `tests/integration/doc-versions-poste-restaure.test.ts`
- `tests/integration/doc-versions-recuperation.test.ts`
- `tests/integration/doc-versions-rejeu.test.ts`
- `tests/integration/doc-versions-trois-postes.test.ts`
- `tests/integration/documents-access.test.ts`
- `tests/integration/documents-copie-illisible.test.ts`
- `tests/integration/documents-dossier-accueil.test.ts`
- `tests/integration/documents-dossier-partage.test.ts`
- `tests/integration/documents-dossier-poste-neuf.test.ts`
- `tests/integration/documents-empreintes.test.ts`
- `tests/integration/documents-export-pdf-print.test.ts`
- `tests/integration/documents-export-r41.test.ts`
- `tests/integration/documents-export-vues.test.ts`
- `tests/integration/documents-one-gros.test.ts`
- `tests/integration/documents-portees.test.ts`
- `tests/integration/documents-print-pdf-chromium.test.ts`
- `tests/integration/documents-releve-projet.test.ts`
- `tests/integration/documents-replication-deux-postes.test.ts`
- `tests/integration/documents-sans-borne.test.ts`
- `tests/integration/documents-xlsb-export-leftover.test.ts`
- `tests/integration/documents.test.ts`
- `tests/integration/dossier-partage-realignement.test.ts`
- `tests/integration/e-methode-assistant.test.ts`
- `tests/integration/e-methode-essai-parite.test.ts`
- `tests/integration/essai-saisie-seance.test.ts`
- `tests/integration/essai-seance-reserve.test.ts`
- `tests/integration/extension-active-content.test.ts`
- `tests/integration/extensions-code.test.ts`
- `tests/integration/extensions-formats.test.ts`
- `tests/integration/extensions-packs.test.ts`
- `tests/integration/extensions-panel.test.ts`
- `tests/integration/extensions-revue-x4.test.ts`
- `tests/integration/extensions-schedule.test.ts`
- `tests/integration/extensions-station.test.ts`
- `tests/integration/extensions-writes.test.ts`
- `tests/integration/extensions-x3-securite.test.ts`
- `tests/integration/extensions-x3.test.ts`
- `tests/integration/extensions.test.ts`
- `tests/integration/f1a-application.test.ts`
- `tests/integration/f1a-deux-espaces.test.ts`
- `tests/integration/f1a-documents-signales.test.ts`
- `tests/integration/f1a-fabrication.test.ts`
- `tests/integration/f1a-identifiants-forges.test.ts`
- `tests/integration/f1a-resume-evenement.test.ts`

Méthode : motifs (chemins en `/`, `join` comparé, `/tmp`, `/proc`, `/dev`, outils Unix lancés, `chmod`/`0o`/`mode &`, `getuid`, signaux, `symlink`, `ino`, `realpath`, `tmpdir`, `TZ`, `EOL`, noms réservés, EBUSY/EPERM, `platform`) sur les 251 fichiers (131 ont au moins un motif), puis lecture de l'essai et du produit appelé. Le travail a été réparti en six sous-parts de 41 à 43 fichiers ; les deux corrections et les constats ci-dessous en sont la synthèse. Recoupement par l'agent principal : nouvelle passe sur les outils Unix lancés (`unzip`, `openssl`, `mkfifo`), les chemins `/tmp`, `/proc`, `/etc` en dur et les chemins `/` comparés — aucun cas de plus.

## Constats

Bilan : **0 [certain], 2 [probable], 9 [hypothèse]**, le reste (la quasi-totalité) sans objet : essais déjà gardés (`skipIf(win32)`, sonde du disque), chmod qui ne règle que l'attribut lecture seule (rendu 0o444 par libuv, lu par le produit), `symlinkSync` possible en administrateur, chemins relatifs du produit toujours en `/` reconstruits par `join`, sources lues sous `core.autocrlf false`, `db.exec`, `tmpdir` non comparé.

- **[probable]** `tests/integration/access-review-m2.test.ts:200` — `execFileSync('unzip', …)` : `child_process` ne résout que le PATH ; Git pour Windows n'embarque pas `unzip` → ENOENT. Corrigé (voir Corrections).
- **[probable]** `tests/integration/d2b-pieces-api.test.ts:108-113` — le fichier `CON.pdf` : sous Windows, `CON` est un nom de périphérique même avec extension (normalisation Win32) ; l'écriture ne crée aucun fichier et `cardfile.add` ne le trouve pas. Corrigé.
- **[probable, défaut du produit]** `src/backend/util/bounded-file.ts:14` — voir Demandes.
- **[hypothèse]** `connectors-mail.test.ts:487,685` (heure « 12:16 » après `process.env.TZ = 'Europe/Paris'` en cours d'exécution ; produit `mail-service.ts:351`) et les essais `cal-d-integration`, `cal-pret-aujourdhui`, `cal-pret-echeance-serveur` et autres `cal-*` annonçant `TZ=Europe/Paris`, `backup-schedule-echeances.test.ts:257-267` : on n'a pas établi que Node 24 sous Windows recalcule le fuseau à l'affectation de `TZ` (fuseau du poste : UTC) ; sinon les heures locales attendues changeraient.
- **[hypothèse]** `backup.test.ts:~362-380` — dossier `aux` et fichier `nul.txt` créés par l'essai ; le préfixe `\\?\` de Node devrait le permettre, non vérifié.
- **[hypothèse]** `access-review-m2.test.ts:352` et `extensions-x3-securite.test.ts:262` — `openssl` sans chemin : fourni par Git pour Windows (`usr\bin`), non vérifié sur le PATH de l'ouvrier ; ENOENT ferait échouer l'essai.
- **[hypothèse]** `access-review-r2.test.ts:244` — lien symbolique vers un fichier : l'issue `FORBIDDEN` de `documents.inspectFile` sous Windows dépend du produit.
- **[hypothèse]** `access-review-r1.test.ts:138-143` — chemins mêlant `\` et `/` avec un identifiant en majuscules (NTFS insensible à la casse) : résultat attendu tenu dans les deux cas, aucun échec prévu.
- **[hypothèse]** `a5-projet-corbeille-api.test.ts:461` — compare `mtimeMs` avant/après suppression-restauration d'un projet : non éprouvé sous NTFS.
- **[hypothèse]** `d2b-pieces-api.test.ts:108-113,~140` — `point-final.pdf.` (point final retiré par Win32), `x.exe:Zone.Identifier` (flux alternatif) : refusés ou normalisés avant tout accès disque, attendu fonctionnel.
- **[hypothèse]** `copies-v2.test.ts:409` — `absolutePath` comparé à `join(...)` : suppose que le produit ne passe pas par `realpath` (nom court 8.3 de `%TEMP%`) pour le cache de copies.
- **[hypothèse]** `documents-dossier-partage.test.ts:153,170` — renommage d'un dossier récent : un antivirus ou l'indexeur pourrait donner EPERM (risque faible).
- **Défaut masqué par un saut existant** : `documents-releve-projet.test.ts:170`, `documents-one-gros.test.ts:452,466,481,562,579` sont `skipIf(win32)` à cause d'`O_NOFOLLOW` : ils n'éprouvent pas le comportement Windows (voir Demandes). Laissés tels quels.

## Corrections

Deux essais modifiés, branche Linux identique (mêmes assertions, même force) :

1. `tests/integration/access-review-m2.test.ts` — sous `process.platform === 'win32'` seulement, la sauvegarde est extraite par le `ZipReader` du produit (`src/backend/util/zip.ts`) au lieu de `unzip` ; imports ajoutés `dirname`, `ZipReader`. Linux : 7/7. Branche Windows non exécutée.
2. `tests/integration/d2b-pieces-api.test.ts` — sous win32 seulement, `CON.pdf` n'est pas créé (liste `created`), l'attendu est `created.length` (4 sous Linux, donc inchangé). Le renommage d'un nom réservé n'est plus éprouvé par cet essai sous Windows (il le reste par la branche Linux et les essais purs du nom). Linux : 17/17.

## Demandes

**Demande 1 — [probable] `readBoundedFile(…, { noFollow: true })` suit un lien symbolique sous Windows.**
- Fichier : `src/backend/util/bounded-file.ts:14` (`options.noFollow ? constants.O_NOFOLLOW : 0` ; `O_NOFOLLOW` est `undefined` sous Windows, donc 0) ; appelants `src/backend/modules/documents/service.ts` (`readOneCopy`, et la copie en flux vers la ligne 435).
- Scénario : sous Windows (administrateur, liens créables), la copie de travail d'un `.one` ≤ 16 Mio est remplacée par un lien vers un autre fichier ; `documents.syncExternal` ouvre le lien, `fstat` du descripteur rend la cible (fichier ordinaire) et une version est créée depuis un fichier extérieur au dossier du document. Sous Linux, `O_NOFOLLOW` donne ELOOP et un refus `CONFLICT`.
- Preuve : lecture du code ; `CreateFile` suit les liens et `fs.constants.O_NOFOLLOW` n'existe pas sous Windows. **Non exécuté sous Windows.** L'essai `documents-releve-projet.test.ts:170` est sauté sous win32 et ne le prouve pas ; le cas > 16 Mio est couvert par `documents-one-gros.test.ts:481`. L'import d'un lien (`documents-one-gros.test.ts:452`) est sauté de la même façon : même cause à vérifier.
- Correctif proposé : comme `projectfile/read.ts` (D-226) : sans `O_NOFOLLOW`, `lstatSync` avant ouverture et refus d'un lien, recoupement du descripteur, dans `readBoundedFile` quand `noFollow` est demandé ; ensuite retirer les sauts Windows des essais cités (message ELOOP à adapter). `src/` non modifié ici.

## Hypothèses

Voir les lignes **[hypothèse]** de Constats (fuseau `TZ`, noms réservés `aux`/`nul`, `openssl`, lien vers fichier, casse, `mtimeMs`, noms à point final / flux, cache 8.3, renommage de dossier). Aucune n'est modifiée.

Défauts d'aides (`tests/**` non essais) : aucun relevé par les six sous-parts (lecture limitée à l'usage qu'en font les essais).

## Vérifications

Toutes sous **Linux** (conteneur) ; **rien n'est prouvé sous Windows**.

- `npm ci --ignore-scripts` puis `node scripts/ensure-electron.mjs` : faits (`node_modules` manquait).
- `npm run typecheck` : exit 0.
- `npx vitest run` sur les 251 fichiers de la part : **251 fichiers réussis, 2 680 essais réussis, 2 ignorés, 0 échec** (547 s). Les échecs connus du conteneur (`formats-matrix`, `documents-one`, `formats-pieces`, `one-wasm-*`) sont des exclus de cette part : non joués ici.
- Fichiers modifiés (2), chacun rejoué vert : `access-review-m2.test.ts` 7/7, `d2b-pieces-api.test.ts` 17/17. `git diff` relu : aucune assertion de la branche Linux changée (ajouts gardés par `process.platform === 'win32'`, branche Linux strictement identique).
- Limites : les deux branches Windows ajoutées ne sont pas exécutées ; les 9 hypothèses et la Demande 1 sont des lectures du code, à confirmer à la prochaine recette Windows (aucune exécution GitHub Actions lancée, `.github/recette-windows.demande.json` intact). La passe a été faite par six sous-parts de lecture : la couverture repose sur les motifs listés en tête, un défaut sans motif connu a pu échapper.


## Revue d'intégration (ORCH, D-229)

Revue adverse de la fusion des parts D228-PORT-0 à 7 (tête `06ea1dc3`), à partir du journal Vitest Windows du run 43643654092 (commit `949d7f71`, avant la fusion ; extrait de 4 999 lignes, 280 fichiers). « Réfuté » : l'essai d'origine est vert sous Windows sans la modification. Corrections faites dans l'arbre de correction D-229 ; le reste de cette fiche n'est pas réécrit.

- **`access-review-m2.test.ts:200` (`unzip` absent) : réfuté.** Fichier vert sous Windows sans modification (journal, lignes 2833-2839 : 7 essais, dont U4 qui appelle `unzip`). `openssl` y est présent aussi (U7 du même fichier ; `hosting.test.ts`, ligne 959 ; `point-package.test.ts`, ligne 2694), ce qui réfute aussi l'hypothèse `access-review-m2.test.ts:352`. Correction 1 retirée : `unzip` seul, comme avant (un extracteur indépendant du produit vaut mieux que le lecteur ZIP du produit pour prouver l'absence du jeton dans la sauvegarde).
- **`d2b-pieces-api.test.ts:108-113` (`CON.pdf`) : réfuté.** Essai vert sous Windows sans modification (journal, ligne 2304) : l'ouvrier crée et relit ce fichier. Correction 2 retirée : boucle sur les quatre noms, `toHaveLength(4)`. Simulation dans une copie de l'essai (`process.platform` mis à « win32 » par `Object.defineProperty`) : la forme de la fusion n'éprouvait que 3 noms (`CON.pdf` retiré) ; la forme rendue éprouve les 4.
