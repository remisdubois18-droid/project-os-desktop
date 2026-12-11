# Relance 1 de la tranche l3-5 (moment C de la vague 4)

**Relecture indépendante de la coordination**
- Faite en lecture seule, sur `c8586f513fa8bf40649764a87c5d51d510c01b60`.
- Verdict : « prête avec corrections ».
- Les règles (Q26, Q13), le contrat, les droits et les chevauchements sont sans défaut.

**Essai en échec annoncé préexistant** : `ui-sombre-clair-identique`. Il dépend du clone (commit `990da057` absent d'un
clone peu profond) et n'a rien à voir avec ta tranche. Écris cette cause dans ta note.

**Tes règles** : tu restes sur ta branche `claude/mandat-l3-5`, avec les mêmes fichiers attribués et les mêmes règles
(`consignes/COMMUN.md`).

## À corriger (bloquant)

**B1. La phrase sous « Avancement » compte aussi les éditions dont le document est supprimé.**

Où :
- `src/core/reports/edition-progress.ts`, environ l. 38 : la règle ne vérifie pas que l'identifiant est un élément vivant
  de `items` ;
- `report.list` rend l'annexe, qui garde les documents supprimés (ajout seul) ;
- `CockpitView.tsx`, environ l. 452-454, affiche alors la phrase.

Scénario en V1 :
1. Claire diffuse le point de janvier en PDF.
2. Elle supprime ensuite ce document, diffusé par erreur.
3. L'encart dit durablement « 1 édition diffusée d'un point n'est pas comptée… », alors qu'aucune édition n'existe plus.

Les comptes, eux, sont justes.

Correction :
- dans `editionsOutOfProgress`, ne garde que les identifiants d'éléments vivants présents dans `items` ;
- ajoute un essai « édition supprimée → aucune phrase, comptes inchangés » ;
- ajoute une mutation.

## À corriger aussi (non bloquants)

1. **Raccourci de `report.list`** (`src/backend/modules/reports/service.ts`, environ l. 413). Il teste la lecture des
   éléments vivants (`readsEachItem(projectId, false)`) et non celle des supprimés. Ce n'est pas la règle
   `readableAnnex` demandée. Un compte qui lit chaque élément vivant, mais pas les supprimés, recevrait les identifiants
   des éditions supprimées. Correction :
   - utilise `readsEachItem(projectId, true)` dans le raccourci ;
   - sans cela, passe par `readableAnnex` ;
   - ajoute un essai d'accès limité.
2. **Trou d'essai sur les indicateurs à l'écran** (`CockpitView.tsx`, environ l. 417). L'exclusion passée à
   `computeProgressMeasures` n'est vérifiée par aucun essai qui fait tourner la vue. Correction :
   - ajoute une attente sur `[data-measure="termines"]`, par exemple « Documents : 1 sur 2 (50 %) », dans un essai
     unit-web qui rend la vue, ou dans l'e2e ;
   - ajoute la mutation « exclusion retirée de cet appel ».
3. **Guide 04.** L'« Avancement global » du portefeuille et les nombres d'éléments à la génération des documents comptent
   encore les éditions (suite l3-5c). Ajoute une phrase qui le dit, pour qu'un écart entre l'encart et le portefeuille ne
   surprenne pas.
4. **Note.** Trois corrections :
   - la raison donnée pour `bao-16-tableau-de-bord` (l. 197) : l'essai reste vert parce que son double rejette
     `access.myPermissions` ;
   - les hash complets de tous les commits (COMMUN § 5) ;
   - la cause de l'échec de `ui-sombre-clair-identique`.

## Décidé par la coordination (aucune action de ta part, sauf la note)

- **Anonymisation** (`backup/anonymize.ts`, zone SAV, non attribuée). Un nom saisi à la main dans un élément, puis
  remplacé, reste en clair dans `frozen.overdue[].assignee`. C'est la même fuite que dans l'historique.
  - Décris le passage exact dans ta note : position à relever, essai.
  - La coordination le traite à l'intégration ou le renvoie à SAV.
  - Ne touche pas ce fichier.
- **Export BAO-16** : il ne dit pas l'exclusion, et une panne de `report.list` recompte l'édition sans le dire. Ce sont
  des limites écrites ; `dashboard-print.ts` n'est pas dans ta tranche.
- **l3-5b et l3-5c** restent hors tranche.

## Fin

1. Rejoue :
   - tes essais et les voisins de ta consigne ;
   - toute la suite d'intégration (`npx vitest run tests/integration/`), car ta reprise touchait `service.ts`,
     `bao16-dashboard.ts`, `snapshot.ts` et `data.ts` ;
   - `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps` ;
   - ton e2e.
2. Mets ta note à jour : section « Relance 1 », avec les commandes, les résultats chiffrés et les commits (hash complets).
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut, et ce qui reste ouvert.
