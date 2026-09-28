# Revue indépendante R2 du chantier K (Collaboration), relance 2 (LIV-20260928-1025-K)

Revue faite le 2026-09-28, en lecture seule.

**Périmètre**
- Branche `origin/claude/chantier-k-collaboration`, tête `3125df3`. Tête précédente : `b632831`.
- Commits revus :
  - `45335ab` : fusion de la coordination `9ff246b`. Elle est propre : `git diff 9ff246b 45335ab` ne touche que des fichiers de K.
  - `26dbc32` et `3125df3` : la fiche seulement.
  - `24f1043` : le code.
- Base de coordination au moment de la revue : `origin/claude/cool-curie-c6snmd` `336c731`.

**Mentions utilisées**
- **démontré** : essai exécuté par la revue.
- **lu** : déduit du code, sans essai.
- **probable** : non vérifiable sur la plateforme de la revue.

**Fichiers d'essai** (publiés à côté de ce rapport par la coordination)
- `rejeu-essais-relance1-K.test.ts.txt` : les 11 essais de la revue précédente, rejoués sans modification.
- `essais-2026-09-28-relance2-K.test.ts.txt` : essais S1 à S11 de cette revue.

Pour les rejouer, copier le fichier dans `tests/integration/` sous un nom `.test.ts`.

## Verdict : chevauchement à résoudre

Le chevauchement concerne **une seule partie** : `relativeToWorkspace` (`src/backend/modules/access/service.ts:877-894`) et son usage par la règle `path` (`src/core/access/targets.ts:160-180`), c'est-à-dire la partie « chemin réel » de R1-K-3 et R1-K-4. Voir R2-K-1.

**Parties libres (P-4) :**
- anti-blocage (R1-K-1) ;
- renommage (R1-K-2) ;
- filtrage (R1-K-5, R1-K-6, R1-K-8) ;
- limites et ADR (R1-K-7, R1-K-9, R1-K-10) ;
- journal (R1-K-11) ;
- assertion e2e (R1-K-12).

Ces parties libres restent soumises à la correction de R2-K-2, une régression démontrée mais non bloquante.

**Contrôle automatique :**
- Depuis la coordination (`336c731`) : 0 bloquant, 1 point à examiner (CH-35, « corrigé sur branche » chez N). Verdict du script : « aucun chevauchement trouvé ».
- Depuis la branche K : CH-35 apparaît en « bloquant déjà connu ». La cause est la copie du registre prise en `9ff246b`, où CH-35 était encore « à résoudre ». Le registre de la coordination le donne « corrigé sur branche ».
- Conclusion sur CH-35 : la relance 2 ne touche aucun symbole partagé avec N. `intersectScope`, `scopeCovers`, `EffectiveScope` et `scopeText` sont inchangés. `TargetRule.path.outside` n'est utilisé que par le catalogue de K, et N n'importe pas `TargetRule` (vérifié par `git grep` sur N, L et M).
- Le script ne détecte pas R2-K-1 : il ne voit que des signes, pas deux implémentations sous des noms différents (limite qu'il écrit lui-même).

---

## Bloquant

### R2-K-1 — Seconde implémentation du « chemin réel dans un dossier » (TECH.chemin-dans-dossier), au comportement divergent (chevauchement, démontré)

Bloquant au sens de P-4, pour la partie concernée seulement.

**Où :**
- `src/backend/modules/access/service.ts:877-894`, `relativeToWorkspace` :
  - elle réécrit la résolution « ancêtre existant le plus proche » avec `existsSync` et `realpathSync`, l'implémentation JavaScript (l. 887) ;
  - elle réécrit le test de contenance `!rel || rel.startsWith('..') || isAbsolute(rel)` (l. 892).
- Fonction inscrite au registre (`REGISTRE_RESPONSABILITES.md:181`, coordination `336c731`) : ligne `TECH.chemin-dans-dossier`, responsable COORD, fichier `src/backend/util/paths.ts`. Elle est décrite comme « règle unique pour la sauvegarde, l'ouverture de fichiers et les connecteurs » (liens, casse sous Windows, dossier « ..x »).
  - `realPathOf` (`paths.ts:12-27`) utilise `realpathSync.native`.
  - `isWithinDirectory` (`paths.ts:33-38`) replie la casse sous Windows et n'exclut que `..` ou `..<sep>`.
- Précédent : CH-29, extension NOUVEAU-J-2. Trois exemplaires divergents du même contrôle avaient été factorisés par la coordination.
- La revue précédente (R1-K-3) suggérait déjà `realPathOf`.

**Preuve de divergence :**
- **Essai S8 (démontré, Linux).** Pour un fichier `<espace>/..x/f.docx` :
  - `relativeToWorkspace(dir, …)` vaut `null` (hors de l'espace) ;
  - `isWithinDirectory(dir, …, {strict: true})` vaut `true` ;
  - `documents.inspectFile` par Lou, qui lit seulement Alpha, rend `OK` (fichier classé « hors de l'espace », accordé par n'importe quelle lecture).
- **Essai S9 (logique `path.win32`, sans Windows)** : les divergences propres à Windows sont décrites en R2-K-3.

**Action proposée :**
- K réutilise l'aide commune : `relative(realPathOf(dir), realPathOf(path))` avec la même règle de contenance que `isWithinDirectory`.
- Si une variante « chemin relatif » manque, K écrit une demande au coordinateur : ajouter une aide `relativeWithin(directory, target)` à `src/backend/util/paths.ts`, fichier de COORD.
- La coordination ouvre une entrée CH à cet effet.

---

## À corriger

### R2-K-2 — Régression : l'historique d'un objet lisible est vide pour un compte dont la lecture est limitée à un type, à un objet ou à une règle (démontré)

**Où :**
- `service.ts:348-350` : `history.list` est filtré par `canRead('history.list', e.projectId)`, donc décidé sur la cible `{projectId}` seule, sans type, sans objet et sans sujet.
- Une portée « type » ou « objet » ne couvre pas cette cible (`decision.ts:59-61`), et une règle ne peut pas s'y évaluer.
- L'écran touché est `src/renderer/features/projects/ItemEditor.tsx:117`, qui appelle `history.list({entityId: item.id, limit: 50})`.

**Essai S6.** L'objet X d'Alpha a 2 événements. Le contrôle d'appel passe (cible = l'objet X), puis le filtre retire tout :

| Compte | Permission | `items.get(X)` | `history.list({entityId: X})` sur `3125df3` | même appel sur `b632831` |
|---|---|---|---|---|
| Tia | lecture, type `action`, attribuée sur Alpha | OK | **0** | 2 |
| Oli | lecture sur l'objet X | OK | **0** | 2 |
| Rex | `items.get` et `history.list` avec la règle `responsable = @moi` | OK | **0** | 2 |
| Lou | lecture attribuée sur Alpha | OK | 2 | 2 |
| Propriétaire | Administrateur | OK | 2 | 2 |

Pour Lou, `history.list({projectId: Alpha})` donne 8 événements, comme pour le propriétaire : l'historique du projet et le cockpit ne régressent pas.

**Correction suggérée :**
- Garder un événement si `canRead('history.list', e.projectId)` est vrai.
- Sinon, si `e.entityId` est un objet du même projet (`lookup.item(e.entityId)?.projectId === e.projectId`), décider sur la cible de cet objet : type, objet, sujet.
- Les refus de Bêta, dont l'identifiant d'entité est un nom de méthode, restent masqués : R5 tient toujours.
- Ajouter S6 aux tests.

### R2-K-3 — Sous Windows, une forme alternative du chemin classe un fichier de l'espace « hors de l'espace » : `documents.inspectFile` l'accorde par une lecture sur n'importe quelle portée (probable ; logique démontrée par `path.win32`)

**Où :**
- `service.ts:887-892` : `realpathSync` en JavaScript ne développe pas les noms courts 8.3 et ne canonicalise ni `\\?\` ni un lecteur `subst` (lu).
- `targets.ts:166` : un chemin hors de l'espace donne `WORKSPACE_TARGET` quand `outside = 'workspace'`.
- `catalog.ts:207` : `documents.inspectFile` a `outside = 'workspace'` et `anyScope`.

**Essai S9.** Espace `C:\Users\Jean-Christophe Dupont\Documents\ws`, fichier de Bêta `…\files\documents\<B>\b.docx` :

| Forme du chemin | Classement par la règle de K |
|---|---|
| `C:\Users\JEAN-C~1\…` (nom court 8.3) | `..\..\..\JEAN-C~1\…` : **hors de l'espace** |
| `\\?\C:\…` (préfixe long) | chemin absolu : **hors de l'espace** |
| `\\localhost\C$\…` (partage d'administration) | **hors de l'espace** |
| `X:\files\…` (lecteur `subst`) | **hors de l'espace** |
| barres mêlées, lettre de lecteur en minuscules | correct : `files/…`, portée du projet |
| `FILES` en majuscules | classé « dans l'espace, prudent » : refus, donc sûr |

**Conséquence probable :** Lou, qui lit seulement Alpha, examine le fichier de Bêta (emplacements, remarques, informations d'identification, contenu actif). Ce n'est pas vérifié sous Windows. Pour ouvrir ou montrer un fichier, le refus reste prudent.

**Correction :**
- R2-K-1 : `realPathOf` utilise `realpathSync.native`, qui canonicalise 8.3, `\\?\`, `subst` et la casse (lu, non vérifié sous Windows).
- Écrire la limite pour les chemins réseau vers la machine elle-même (`\\localhost\C$`), qui restent hors de l'espace même après canonicalisation. C'est le même ordre que l'accès direct aux fichiers.
- Même remarque pour macOS, dont le volume est insensible à la casse par défaut : un segment du dossier de l'espace écrit dans une autre casse serait classé hors de l'espace (lu).

### R2-K-4 — Renommer un autre compte exige toujours « toutes les capacités » : écart restrictif à la décision (a) (démontré)

**Où :**
- `service.ts:546-554` : `!self` impose « toutes » quel que soit le compte renommé.
- La décision de la coordination (`revue-2026-09-28-moment-C-relance1-KLMN.md`, ligne K) dit : « renommage réservé à « toutes les capacités » **quand la règle `@moi` est en jeu** ».

**Essai S7.** Gil détient le groupe « Comptes et droits » sur tout l'espace, sans « toutes ». Il renomme Dan, qui ne détient aucune règle `@moi` :
- `FORBIDDEN` sur `3125df3` ;
- `OK` sur `b632831`.

Changer la note de Dan passe, et se renommer passe.

**Effet :** un gestionnaire délégué ne peut plus corriger une faute dans un nom. Le verrou n'apporte aucune sécurité supplémentaire : attribuer une règle `@moi` à un compte renommé relève déjà de la limite écrite R1-K-7, puisque créer un compte suffit pour la même chose.

**Correction :**
- Soit exiger « toutes » seulement si le compte renommé détient une règle `@moi` (ou si le nouveau nom figure comme valeur d'un champ « personne »).
- Soit faire accepter l'écart par la coordination. Il est écrit dans la fiche, l. 337, et dans `notices[0]`.

### R2-K-5 — Un fichier d'un autre projet peut être copié dans un projet accessible par une méthode qui prend un chemin source (démontré pour `meetings.addAttachment` ; antérieur à la relance)

**Où :**
- `catalog.ts:192` : `meetings.addAttachment` a la cible `item('meetingId')` seule. Le paramètre `sourcePath` n'est pas contrôlé.
- `src/backend/modules/meetings/service.ts:681` : le service lit n'importe quel fichier.

**Essai S10.** Wes a la lecture et l'écriture, attribuées sur Alpha :
- `shell.openPath` sur le fichier de Bêta `files/documents/<B>/secret.txt` : `FORBIDDEN` ;
- `meetings.addAttachment` avec ce même fichier sur une réunion d'Alpha : `OK`. La copie devient une pièce d'Alpha, qu'il peut ouvrir.

**Même famille, lu seulement :** `documents.importVersion` (`sourcePath`), `connectors.inspect` (`filePath`), `imports.scanDocuments` (`directory`).

**Pourquoi c'est à corriger :** c'est le même risque que R1-K-4. Or `notices[4]` (`service.ts:61`) ne cite que « ouvrir, montrer dans le dossier, examiner ». On peut soutenir que choisir un fichier dans la boîte de dialogue revient à un accès direct aux fichiers, ce que la limite écrite couvre.

**Correction :**
- Soit une seconde cible `path` (`outside: 'workspace'`) sur les paramètres de chemin source de ces méthodes. C'est faisable dans le catalogue et le service de K.
- Soit écrire explicitement la limite dans `notices[4]` et dans l'ADR-K2.

---

## Mineurs

### R2-K-6 — Texte de la limite des fichiers inexact pour les modèles de documents (démontré)

- **Où :** `service.ts:61`, `notices[4]` : « un fichier de l'espace sans élément connu (base, **modèle de document**…) exige une lecture sur tout l'espace ».
- **Ce qui se passe :** un modèle importé est une entité connue de l'historique, hors projet. Il donne donc `WORKSPACE_TARGET` (`targets.ts:177`), accordé par n'importe quelle lecture.
- **Preuve (S8) :** Lou, qui lit seulement Alpha, passe le contrôle :
  - `shell.openPath(files/documents/modeles/<modèle>/v1-…)` rend `UNSUPPORTED`, ce qui veut dire que le contrôle est passé ;
  - `documents.inspectFile` rend `OK`.
- **Textes à mettre en cohérence :**
  - l'ADR-K2 (fiche, § « Portée », relance 2) est juste : « entité connue hors projet (modèle) → espace, accordée par une lecture sur n'importe quelle portée » ;
  - la limite du compte rendu (« … sauf si le modèle est connu de l'historique ») laisse croire à une exception, alors que c'est le cas ordinaire ;
  - `targetRuleText` (`targets.ts:217-218`) ne mentionne pas l'entité connue hors projet.

### R2-K-7 — Dossier « ..x » à la racine de l'espace classé hors de l'espace (démontré, S8)

`service.ts:892` (`rel.startsWith('..')`) classe `<espace>/..x/f.docx` hors de l'espace. Deux effets :
- `shell.openPath` le refuse, alors que le gestionnaire Electron l'accepterait ;
- `documents.inspectFile` l'accorde par n'importe quelle lecture.

L'application ne crée aucun fichier à cet endroit. Ce point est absorbé par la correction de R2-K-1.

---

## Demandes au coordinateur

**Aucune nouvelle demande dans la fiche :**
- pas de K-8 ;
- la section « Demandes au coordinateur » (fiche l. 145-246) est inchangée depuis `b632831`. K-1 à K-7 sont toujours marquées « répondue », avec les réponses REP-20260928-0900-K-n ;
- le compte rendu de la relance 2 indique « **Questions** : aucune nouvelle. C3 n'est pas commencé : il attend l'intégration de cette relance ».

**Demande possible, induite par R2-K-1 (non écrite par K) :** l'aide `relativeWithin(directory, target)` dans `src/backend/util/paths.ts`, si K ne peut pas se contenter de `realPathOf`.

---

## Vérifié sans constat

### 1. Rejeu des 11 essais de la revue précédente

Fichier `.txt` copié tel quel en `.test.ts`, sans aucune adaptation : vitest ne vérifie pas les types. En revanche, `npm run typecheck` refuse ce fichier (`TemplateSlot.name`, l. 147). La revue l'a donc retiré avant le typage ; K a corrigé cette ligne dans sa propre copie.

Sur `3125df3`, 7 échecs et 4 réussites. Les échecs sont les attendus de l'ancien comportement : ils prouvent les corrections.

| Essai | Résultat sur `3125df3` | Conclusion |
|---|---|---|
| R0 | 195 méthodes, dont 174 précisées, 21 toujours permises, 0 sous la règle par défaut ; 19 `access.*` | inchangé |
| R1 | le propriétaire retire son Administrateur : `VALIDATION` ; Bob, `disableTeam` : `FORBIDDEN` ; Bob rend l'Administrateur au propriétaire : `CONFLICT` (il l'a toujours) ; Bob s'attribue l'Administrateur : `FORBIDDEN` ; le propriétaire, `disableTeam` : `OK` | **corrigé**, l'administration reste récupérable |
| R1b | le propriétaire se désactive : `VALIDATION` ; « réactivation » par Bob : `OK` (sans effet, le compte est actif) ; Bob, `disableTeam` : `FORBIDDEN` | **corrigé** |
| R2 | avant `FORBIDDEN`, renommage `FORBIDDEN`, après `FORBIDDEN` | **corrigé** |
| R3 | direct, par `..`, en majuscules et `showItemInFolder` par `..` : tous `FORBIDDEN` | **corrigé** |
| R4 | `documents.inspectFile` du fichier de Bêta par Lou : `FORBIDDEN` | **corrigé** |
| R5 | `history.list({projectId: Bêta})` : `FORBIDDEN` ; `{entityId: 'items.delete'}` ne renvoie plus que le refus d'Alpha | **corrigé** |
| R6 | `projects.list` : `['Alpha']` ; `items.list(action)` : `OK` | **corrigé** (R1-K-8) |
| R7 | attribution `OK`, `items.update` en « Carla » `OK` | limite R1-K-7 écrite (`notices[1]`, ADR-K2) |
| R8 | `FORBIDDEN` | inchangé |
| R9 | `portfolio.targets(Alpha)` renvoie `[]` au lieu de l'objet de Bêta | **corrigé** |

Sur R3, trois autres cas passent aussi :
- `workspace.sqlite` est refusé ;
- un identifiant inconnu est refusé (test de K) ;
- un lien symbolique hors de l'espace vers le fichier de Bêta est refusé par `inspectFile` (S8).

### 2. Nouvelles voies essayées

**Anti-blocage : non contourné.**
- **S1**, désactivations en séquence de deux administrateurs :
  - le propriétaire désactive Dan : `OK` ; il se désactive ensuite : `VALIDATION` ; il réactive Dan : `OK` ;
  - Dan désactive le propriétaire : `OK` ; Dan se désactive : `VALIDATION` ; Dan réactive le propriétaire : `OK`.
- **S2**, rôle Administrateur tenu par deux comptes :
  - retirer « toutes » : `VALIDATION` ;
  - « toutes » avec une règle : `VALIDATION` ;
  - « toutes » sur Alpha seulement : `VALIDATION` ;
  - supprimer le rôle attribué : `CONFLICT` ;
  - le retrait devient `OK` quand Dan tient une copie du rôle, et Dan peut rétablir.
- **S3**, attribution par projet seulement :
  - l'Administrateur attribué sur Alpha au propriétaire et à Dan ne compte pas ;
  - le retrait de l'attribution « espace » du propriétaire : `VALIDATION`.
- **Lu :**
  - `assertManageable` est appelé par `unassign` (`service.ts:813`), par la désactivation (`:569`) et par un changement de permissions d'un rôle (`:710`) ;
  - `deleteRole` refuse tout rôle attribué (`:733`) ;
  - aucun autre chemin ne retire une attribution ;
  - `holdsAll` (`:838`) implique la gestion des droits.

**Pas de régression pour le propriétaire (S4).** En mode équipe, tout passe (`OK`) :
- attribuer, modifier un rôle, renommer un autre compte, se renommer ;
- désactiver et réactiver un compte, retirer une attribution, supprimer un rôle ;
- `projects.list` (2), `portfolio.targets` avec l'objet de Bêta, `history.list` ;
- `shell.openPath` sur un fichier de Bêta et sur `workspace.sqlite` : `UNSUPPORTED`, donc le contrôle est passé ;
- `inspectFile` de Bêta ;
- `disableTeam`, puis `enableTeam`.

**Mode individuel inchangé (S5)**, avant le passage en équipe et après le retour au mode individuel :
- aucune liste filtrée ;
- aucun chemin refusé, même hors de l'espace ou sur `workspace.sqlite` ;
- `inspectFile` de Bêta : `OK`.

Dans le code, `filterResult` (`:336`), `assertManageable` (`:832`) et `assertDelegation` (`:195`) sortent hors du mode équipe.

**Robustesse de la règle `path` (S11).** Octet nul, chemin relatif, `/` et dossier de l'espace : tous `FORBIDDEN`, aucune erreur interne.

**Renommage (R1-K-2) :**
- la détection de `@moi` (`service.ts:550`, recherche de `"@moi"` dans la règle JSON) couvre exactement les formes que `bindMe` remplace (`decision.ts:81-95` : valeur exacte, `in`, `all`, `any`, `not`) ;
- aucun contournement trouvé en retirant puis en reprenant sa propre attribution : la reprise exige de détenir la permission ;
- se renommer sans `@moi` et changer une note restent `OK` (S7).

**`decide` (`decision.ts:234`)** : la condition `!target.unresolved` ne change que les trois règles « toute portée » à cible de chemin (`catalog.ts:98`, `:99`, `:207`). Les autres règles `anyScope` ont une cible « espace ».

### 3. Fichiers modifiés et fusion

`git diff --name-only 45335ab 3125df3` donne 10 fichiers, tous attribués à K (fiche, l. 102-110) :
- `docs/chantiers/K-collaboration.md` ;
- `src/backend/modules/access/service.ts` ;
- `src/core/access/{catalog,decision,targets}.ts` ;
- `tests/e2e/access.spec.ts` (+4 lignes, assertion R1-K-12 ; fichier de K, CH-38 accepté) ;
- `tests/integration/access{,-delegation,-review-r1}.test.ts` ;
- `tests/unit/access.test.ts`.

Aucun autre fichier n'est touché. La fusion de `9ff246b` est propre. `git merge-tree` avec `336c731` sort en 0. Hors R2-K-1, aucune autre seconde implémentation n'a été trouvée.

### 4. Commandes exécutées

Worktrees jetables de `3125df3` et de `b632831` (pour les comparaisons S6 et S7), supprimés à la fin.

| Commande | Résultat |
|---|---|
| `npx vitest run tests/unit/access.test.ts tests/integration/access.test.ts tests/integration/access-delegation.test.ts tests/integration/access-review-r1.test.ts tests/integration/api-guard.test.ts` | 5 fichiers, **48 réussis** |
| tests des modules dont un résultat est désormais filtré ou touché : `portfolio`, `portfolio-capacity`, `portfolio-perf`, `documents`, `audit`, `links`, `risks`, `rules`, `imports`, `meetings`, `meetings-edge` (intégration) et `paths` (unitaire) | 12 fichiers, **113 réussis**, 3 ignorés (`portfolio-perf`, `skipIf`) |
| `npm run typecheck` | sortie 0, une fois les fichiers d'essai retirés |
| `node scripts/check-boundaries.mjs` | « conformes » |
| `node scripts/controle/check-overlaps.mjs --chantier K` | voir le verdict |
| essais de la revue | S1 à S11 réussis (ce sont des constats) ; 11 essais rejoués |

### 5. Fiche et journal

- R1-K-11 est corrigé : 09:44Z et 09:49Z correspondent aux commits `e9dd304` (09:44:33Z) et `b632831` (09:49:12Z).
- Les nouvelles entrées concordent :
  - 10:22Z, avec le déclencheur tiré à 10:22:25Z et le commit `26dbc32` à 10:23:22Z ;
  - 10:30Z, avec `24f1043` à 10:30:29Z.
- Les ADR-K1 et K2 et `notices[0]` à `[4]` sont mis à jour : R1-K-7, R1-K-9, R1-K-10, anti-blocage, limite de `portfolio.dependencies`.

### 6. Affirmations du compte rendu

Exactes :
- 11 tests dans `access-review-r1.test.ts` ;
- ajustement de `TemplateSlot.name` ;
- modifications de `access.test.ts`, `access-delegation.test.ts` et du test unitaire.

Non vérifiées (suite complète et Playwright non lancés, conformément à la consigne) : « vitest 839 réussis, 4 ignorés ; Playwright 52 ».

---

## Non vérifié

- Windows et macOS réels : R2-K-3, casse et 8.3, comportement de `realpathSync.native`.
- Electron réel : ouverture effective d'un fichier, affichage des limites (assertion e2e de K non rejouée).
- La suite complète et les e2e.
- `documents.importVersion`, `connectors.inspect` et `imports.scanDocuments` (R2-K-5) : lus seulement.
- `portfolio.dependencies` : limite écrite, non essayée.

---

Rapport de l’agent de revue indépendant (session de coordination, lecture seule), publié tel quel par la coordination
le 2026-09-28 ; décision de la coordination : `../revue-2026-09-28-moment-C-relance1-KLMN.md` (section « Relances 2 »).
