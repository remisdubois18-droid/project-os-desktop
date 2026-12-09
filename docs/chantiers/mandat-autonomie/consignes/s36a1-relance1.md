# Relance 1 de la tranche s36a1 (moment C, CH-350)

Consigne de la coordination, après la relecture indépendante de ta branche `claude/mandat-s36a1` (tête `3ab3367af`).
Verdict : **prête avec corrections**, aucun point bloquant. Le chiffrement POSENC par défaut, l'export en clair après
avertissement, `collectProject`, l'absence de table du poste, le journal tiré des événements collectés et l'événement d'espace
sans chemin en clair sont conformes ; aucun fichier hors attribution.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/s36a1.md`.
Un commit par point au moins. Rejoue ce que chaque point touche, puis la recette du § 5 de ta consigne (onze mutations comprises).

**Extension d'attribution (CH-350)** : `src/backend/workspace/shared-documents-diagnostic.ts`, **export seul** de
`stateBeforeHash` (racine en paramètre si besoin), sans changer son comportement ; `src/renderer/features/backup/BackupPage.tsx`,
**export seul** de `passwordOk` (ou son déplacement dans un module partagé de `src/renderer/features/backup/`). Rien d'autre dans
ces fichiers. `src/core/domain/**` reste en lecture seule : tu importes ses aides.

## S1. Ligne de visa jamais écrite en dur

`tests/integration/mandat-s36a1-dossier.test.ts:211` (regex ajoutée après le calcul par `visaLine`) et
`tests/e2e/mandat-s36a1-dossier-projet.spec.ts:192` figent la phrase. Retire ces regex : le texte attendu est **calculé** par
`visaLine` (en e2e : à partir de ce que rend `docReview.list`). J4-b changera la phrase (D-298).

## S2. Une seule règle par geste (CH-12)

- `dossierNotCarriedLines` (`dossier.ts:441-462`) : les clés hors des lignes fixes ne montrent jamais un nom de table ; elles
  prennent la phrase de `notCarriedText` (`src/core/domain/sharing-text.ts:163`). Pour une clé `unclassified:<table>`, ne donne
  pas le nombre de **toute** la table comme celui du projet : phrase générique sans nombre faux (dis ton choix).
- `asciiPart` (`dossier.ts:84-86`) appelle `stripAccents` (`src/core/domain/text.ts:9`).
- `journal.csv` (`dossier.ts:431`) passe par `toCsv` (`src/core/domain/csv.ts:58`).
- `dossierFileName` (`dossier.ts:70-80`) : `portableFileName` (`src/core/domain/archive-paths.ts:87`) si elle convient ; sinon dis
  pourquoi.
- `pieceStateBeforeCopy` (`project-dossier.ts:94-130`) appelle `stateBeforeHash` (extension ci-dessus).
- `dossierPasswordOk` (`ProjectDossierExport.tsx:37`) appelle `passwordOk` (extension ci-dessus).
- `fmt` et `PROJECT_STATUS_LABELS` : réemploi si une aide du noyau existe ; sinon, écris la redite et sa raison.
- Corrige l'en-tête de `dossier.ts:7` et la note : n'écris « une seule implémentation » que si c'est vrai.

## S3. Panne de la destination

`project-dossier.ts:332-339` change **toute** erreur de copie (sauf l'annulation) en `VALIDATION` « La pièce … a changé ou est
devenue illisible ». Une panne d'écriture de la destination (disque plein, clé retirée : `ENOSPC`, `EIO` dans
`StreamZipWriter.write`) doit garder un message juste sur la destination (comme `export-target.ts:169-172`). Ne réécris que les
erreurs de **lecture de la pièce**. Essai d'intégration : écriture qui échoue (destination simulée) → message sur la destination,
rien de partiel.

## S4. Gardes et textes

- `isDossierEntryName` : appelle-la avant chaque `writer.add` (garde de production, une ligne).
- Exception de `scripts/check-boundaries.mjs` : place-la après les deux entrées de F1A, avec son propre commentaire.
- Guide 02 : dis au tiers que les pièces sont copiées telles quelles (une pièce HTML, SVG ou exécutable s'ouvre comme un fichier
  ordinaire).
- Textes (relecture, R-12) : « reçue du point », double deux-points, état « autre contenu » visible autrement que par la couleur,
  aucun identifiant brut en repli, phrase du droit dans le guide 02.

## S5. Note et `DOSSIER.md`

- « Prêté à … » vient de `project_relays`, table propre au poste : nomme-la comme seule exception à « aucune table propre au poste »,
  dans la note et dans `DOSSIER.md`.
- `DOSSIER.md:97-99` : « une note privée n'entre jamais dans un dossier » est vrai seulement si r3-avant range le texte de la note
  privée dans une table propre au poste : écris-le ainsi.
- Corrige les affirmations sur UC-27 et CH-12 ; dis que les deux circuits du cadrage ne sont pas couverts (ou couvre-les) ;
  précise la mutation 6.
- Limites à écrire : lien posé entre le dernier relevé et l'ouverture de la pièce ; nom terminé par un point ou une espace sous
  Windows (refus en clair contourné, comme `exportData`).
- Passage à demander : `archive.ts:581`, examiner ou restaurer un `.posdossier` répond « (coffre, export ou journal chiffré) » sans
  nommer le dossier.

## Fin

1. Rejoue les essais touchés, la recette du § 5 de ta consigne (avec les onze mutations), puis `npm run typecheck`,
   `npm run lint:boundaries`, `npm run lint:overlaps`.
2. Complète ta note (section « Relance 1 » : points S1 à S5, commandes et résultats chiffrés).
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
