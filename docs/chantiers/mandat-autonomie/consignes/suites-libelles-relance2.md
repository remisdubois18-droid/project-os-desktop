# Relance 2 de la tranche suites-libelles (relecture de conformité, CH-366)

Consigne de la coordination, après la relecture de conformité de ta relance 1 (tête `83f371924`). Verdict : **conforme avec
réserves**, aucun bloquant. R1 à R4, R6 et R8 faits ; R5 partiel pour une raison juste (l'annexe illisible demande de changer le port
du module des points : P-3 reste ouvert, limité à ce cas, et la coordination l'inscrit comme suite).

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md`, `consignes/suites-libelles.md` et
`consignes/suites-libelles-relance1.md` (mêmes extensions). Commence par fusionner `origin/claude/mandat-autonomie-cp` (fusion, jamais
de réécriture). Un commit par point au moins. Rejoue ce que chaque point touche, tout le § 5, `npm run lint:boundaries`, tout
`tests/unit/`.

**Sur l'assemblage**, la coordination a posé tes phrases des guides 05 et 08, corrigées par la relecture (sens inverse : une copie
valable pour la version du projet est reprise sans arrêt ; une copie préparée avant cette version de Project OS garde le tableau à
remplir). Ne les écris pas dans ta branche ; ajuste seulement ta note.

## R1. L'arrêt dit le geste qui marche (A1)

L'arrêt (`create-deliverable-steps.ts:84-86`) dit « Reliez ces champs sur « … » dans « Modèles de documents » ». Mais la copie est
publiée : ses champs sont figés (`TemplateView.tsx:484`, `documents/service.ts:2091`). Le seul chemin : **Récupérer le fichier…** puis
**Nouvelle version**, relier, publier. Texte proposé : « … Rien n’a été écrit ni généré. Dans « Modèles de documents », importez une
nouvelle version de « {nom} » (« Récupérer le fichier… », puis « Nouvelle version »), reliez ces champs, publiez-la, puis relancez
« Créer ce livrable ». » Reprends les mots existants de l'écran (`MOTS.corrigerLiens`) plutôt qu'une seconde formule. Essai
d'intégration à jour (`mandat-suites-libelles-pv.test.ts:98`). Un compte sans droit d'écrire les modèles ne reçoit pas l'invitation à
relier : dis-lui qui peut le faire (m7).

## R2. Restes (mineurs retenus)

- m3 : `names()` (`portfolio/service.ts:625`) refait `plural()` en ligne : emploie `plural` de `core/domain/text` (import déjà présent
  l. 28 ; extension : cette ligne).
- m4 : la ligne du tableau à remplir recopiée dans la même fonction (`library-deliverables.ts:367` et `:386`) : une petite aide locale.
- m6 : plusieurs copies prêtes : seule la première est essayée (`create-deliverable-steps.ts:116`). Essaie-les dans l'ordre et prends
  la première valable ; essai.

## R3. Note (A2, A3, remarques)

- Copie prête : les deux sens exacts (voir l'encadré ci-dessus).
- La phrase de R5 apparaît aussi dans l'export PDF et Excel du portefeuille, tableau « Règles » (`portfolio-print.ts:100`) : dans
  « Changements visibles ».
- Choix 5 inexact si la liste est reliée au tableau à remplir (la copie vaut pour les deux versions, mais les projets récents perdent
  la liste des réserves).
- Nombre d'essais des voisins (+10 annoncés, +9 lus) : vérifie et dis le compte exact.
- P-3 : ce qui reste (annexe illisible : port `src/core/reports/edition-port.ts` et `editionDocumentIdsOf`, `reports/service.ts:228-232`).

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
