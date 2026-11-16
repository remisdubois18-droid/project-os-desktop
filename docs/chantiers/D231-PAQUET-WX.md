# D231-PAQUET-WX — copie anonymisée d'un modèle en création exclusive

- **UC** : UC-23, UC-24 (copie anonymisée à l'import et à l'export d'un modèle)
- **Clos le 2026-11-16 (D-232)** : relance 4 (`b991d7f3`) intégrée en `feee23ce`, correctif d’ORCH `a2cfa1bf` ; vérification complète : `docs/revue/VERIFICATION_D232_2026-11-16.md`. Rien rejoué sous Windows (troisième recette après D-233).
- **Décision** : constat m6 de la revue de `D229-COPIES-SANS-LIEN` ; même règle que la décision du propriétaire, section D-226 point 8, option (a). Lancement : D-231 (ORCH).
- **Constat** : `src/backend/modules/documents/package.ts` (~l. 452) : un lien posé entre `removeQuietly(temp)` et `writeFileSync(out, …)` est suivi : l'écriture se fait sans `'wx'`.
- **Résultat attendu** : `out` écrit en création exclusive dans les deux branches d'`anonymizedCopy` (rien à retirer ; métadonnées retirées) ; `EEXIST` (lien, même sans cible, ou fichier) converti en refus clair, le fichier visé intact ; cas sains inchangés ; les deux appelants (`storeTemplateFile`, `exportTemplateFile`) vérifiés ; essais rouges d'abord, mutations.
- **Frontière avec `D231-MODELES-SANS-LIEN`** : cette tranche possède seule la création exclusive de `out` dans `anonymizedCopy` et la conversion d'`EEXIST` ; elle ne touche pas `service.ts`.
- **Partage accepté** avec la branche en pause `claude/chantier-sd-documents` (zone `documents/**`) : elle ne touche pas `package.ts` ; annonce P-6 dans sa fiche.
- **UC-23 et UC-24** : les fonctions restent à leurs titulaires (FORMATS, clos, puis COORD) ; cette tranche ne fait que durcir l'écriture des fichiers (constat `UC_PARTAGE` du contrôle, tranché par écrit, précision (d)).
- **Ordre d'intégration** : `D231-PAQUET-WX` avant `D231-MODELES-SANS-LIEN`, dont les essais sont rejoués après (précision (e)).
- **Relance 1 (moment B, 2026-11-15, après la revue adverse)** : régression bloquante de la première version (temporaire voisin au nom allongé de 46 octets : ENAMETOOLONG sur un modèle au nom long non latin, cas sain refusé) : le résultat intermédiaire est produit dans un **dossier privé neuf** (`mkdtemp`, nom court), jamais à côté de `out`, relu par descripteur sans suivre de lien, retiré dans tous les cas ; `out` en création exclusive ; erreurs autres qu'EEXIST rendues comme avant ; essais : nom long non latin (rouge d'abord contre la première version), contenu de la branche « métadonnées retirées » vérifié, course rendue par un espion.
- **Relance 2 (moment B, 2026-11-15, après la seconde revue adverse)**, dans `anonymizedCopy` :
  - Windows : `CREATE_NEW` sans `FILE_FLAG_OPEN_REPARSE_POINT` suivrait un lien sans cible (doute fort, source libuv) : relevé `lstat(out)` juste avant l'ouverture (quelque chose existe : refus clair), puis recoupement après l'ouverture (`lstat(out)` fichier ordinaire, pas un lien, même `ino` que `fstat` du descripteur ; sinon refus) ;
  - comportement d'avant rendu : dossier de `out` créé s'il manque (comme `writeFileAtomic`) ; erreurs décrites exactement ;
  - retrait impossible du dossier privé : trace selon la convention (`console.warn`, préfixe `[documents:nettoyage]`, « supprimez-le », le dossier contient une copie du modèle) ; dossier temporaire du système inutilisable : message clair ;
  - essais : codes portables (`ENOTDIR` ou `ENOENT` sous Windows), lien posé à l'instant de l'ouverture (espion), échec de l'écriture finale dans la branche « métadonnées retirées », trace du retrait impossible.
- **Relance 3 (moment B, 2026-11-15, après la troisième revue adverse)**, dans `anonymizedCopy` et ses aides locales :
  - Windows : une jonction vers un chemin de volume (`\??\Volume{…}\…`), que `lstat` de Node suit, passait le relevé et le recoupement (hypothèse forte, source libuv) : après l'ouverture, contrôle de place de `out` (même appareil que son dossier ; chemin réel égal à celui du dossier suivi du nom, par `samePlace` ; chemin réel illisible : pas de refus) ; écart : refus `CONFLICT`, limite écrite (fichier vide possible à la cible, jamais retiré) ; objet de réglages exporté pour l'éprouver sous Linux ; essai Windows réel (point de montage et jonction), sauté ailleurs ;
  - identités comparées en `bigint` ; fermeture du descripteur éprouvée ; double de l'essai armé sur le chemin quel que soit le drapeau ;
  - textes : trace du retrait impossible juste sur un échec, dossier temporaire du système plein nommé, comportement d'avant décrit exactement.
- **Relance 4 (moment B, 2026-11-16, après la quatrième revue adverse)**, dans `anonymizedCopy` et ses aides locales :
  - contrôle « même volume que le dossier » limité à Windows (réglage `ANON_PLACE.platform`, sinon la plate-forme du processus) : sous overlayfs (Linux), un fichier rend l’appareil de sa couche et son dossier celui de l’overlay, d’où un faux refus de toute copie saine (régression de la relance 3, venue de la consigne d’ORCH) ; contrôle du chemin réel gardé partout ;
  - essais : réglage Windows (refus) et Linux (copie faite) ; dossier de la copie qui est un vrai lien vers un dossier (copie faite) ; dossier illisible (copie faite) ; écart d’appareil au recoupement (refus, aucun descripteur) ; essai Windows réel qui vérifie sa prémisse (Node suit la jonction) et l’origine du refus ;
  - texte neutre du refus de place : l’emplacement n’est pas celui attendu (lien, jonction ou autre volume), la copie n’a pas été faite, un fichier vide a pu être créé.

## Fichiers attribués

- `src/backend/modules/documents/package.ts` (seulement `anonymizedCopy`, son écriture de `out` et ses aides locales `createExclusive`, `writeFailure`, `writtenBytes` ; relance 3 : un objet de réglages exporté pour le contrôle de place)
- `tests/unit/d231-paquet-wx.test.ts`
