# Format `.posprojet` — le fichier du projet (brouillon, F1A étape 1)

Statut : **brouillon** de l'étape 1 de F1A-FICHIER-PROJET ; le document complet (ordre des contrôles, limites de sécurité, exemple) est écrit à l'étape 6. Contrat : `src/core/contracts/project-file.ts`. Fonctions pures : `src/core/domain/project-file.ts`.

## Disposition

Texte UTF-8, deux lignes : `<en-tête JSON>\n<corps JSON>`. Pas de BOM, pas de fin de ligne CRLF. L'en-tête se lit seul (64 Kio au plus pour la première ligne).

## En-tête (`format` = `project-os/project-file`, `formatVersion` = 1)

`createdAt`, `createdBy { id, name }`, `appVersion`, `origin { workspaceId, workspaceName }`, `project { id, name, code, status, methodKey, methodVersion }`, `schema { migrations }`, `history { events, head }`, `counts { <table>: n }`, `body { bytes, sha256 }`, `relay` (facultatif, ≤ 4 Kio, réservé à T3, jamais interprété).

Tout ce que l'en-tête affirme est recoupé avec le corps ; il n'est pas couvert par le code de contrôle.

## Corps

`meta` (copie à recouper), `method` (définition de la version de méthode du projet), `tables` (`{ name, columns, rows }`, valeurs texte, nombre ou rien), `files` (inventaire des fichiers non repris), `notCarried` (décomptes).

## Bornes de départ (hypothèse, à confirmer par la mesure de l'étape 2)

Fichier 64 Mio ; en-tête 64 Kio ; 64 tables ; 64 colonnes par table ; 250 000 lignes au total, 150 000 par table ; chaîne 2 Mio ; 2 000 identifiants de migration ; 50 000 entrées d'inventaire.

## Évolution

Un champ ajouté est facultatif et nommé au contrat par la tranche qui l'ajoute ; un lecteur refuse un `formatVersion` supérieur au sien ; tout changement non additif incrémente `formatVersion`.
