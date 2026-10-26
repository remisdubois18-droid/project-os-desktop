# CONN-S2d — Écran « Depuis un outil » : quatre défauts constatés par CONN-S2b

- **Branche** : `claude/conn-s2d-ecran-source` (depuis `claude/scr-integration`, tête réelle au démarrage)
- **UC** : UC-39
- **État** : lancé le 2026-10-26 par ORCH (vague 22)
- **Source** : « Demandes au coordinateur » de `docs/chantiers/CONN-S2b-descripteur-redmine.md` (défauts d'écran 1 et 2, texte d'écran, message de refus) ; décision D-39 (premier outil en connexion directe)
- **Estimation** [H] : 2 à 4 $.

## Mission

CONN-S2b (Redmine) a livré le descripteur et un parcours de bout en bout vert, mais n'a pas pu corriger quatre défauts hors de ses fichiers. Les quatre se corrigent **sans rien changer au contrat ni au schéma du descripteur** :

1. **Création impossible sans toucher un champ.** `RestSourceForm.tsx` n'émet `onChange` que lorsque la personne modifie un champ : pour un descripteur sans paramètre obligatoire (Redmine), `remote.source` reste vide et la création est refusée (« Une source REST désigne son descripteur : connexion inutilisable »). L'e2e `connectors-sources.spec.ts` le **contourne** en saisissant puis vidant un filtre (commentaire « demande au coordinateur » vers la ligne 51). Correction : le sous-formulaire émet la valeur initiale (`descriptor`, `version`, `params: {}`) dès qu'un descripteur est choisi, sans boucle de rendu ; **retirer le contournement de l'e2e** (la preuve est qu'il passe sans lui).
2. **Bouton « Sur un serveur WebDAV » resté coché** avec « Depuis un outil » (`ConnectionForm.tsx`, condition `checked` du bouton WebDAV, vers la ligne 277, sans `!isSource`). Correction : ajouter la condition manquante.
3. **Aide de l'adresse fausse pour une source** : `ConnectionForm.tsx` affiche l'aide du fichier (« Adresse complète du fichier, par exemple … suivi.csv ») pour une source, et `baseUrl.hint` du descripteur n'est lu par aucun écran. Correction : pour une source, afficher le `baseUrl.hint` du descripteur choisi sous l'adresse (et pas l'aide du fichier) ; si le descripteur n'en a pas, ne rien afficher plutôt qu'un texte faux.
4. **Refus 401 / 403 d'une source** (`sources/rest.ts`, ligne du message « accès refusé par l'outil (…) Vérifiez le jeton ou le mot de passe enregistré ») : ajouter, **sans nommer d'outil dans le noyau**, que le refus peut aussi venir d'un accès par API non activé côté outil (« demandez à l'administrateur de l'outil »). Conserver « Rien n'a été modifié » et ne jamais faire apparaître le jeton ni l'adresse complète.

**Hors mission** : `descriptor.ts`, `remote.ts`, contrats partagés, autres descripteurs, OAuth, écriture, `usable.ts`, `recovery-fields.ts`, `src/core/access/catalog.ts`, tout autre écran de la page des connecteurs (formulaires LDAP, CardDAV, flux, Git) hors la condition citée.

**Première étape** : lis le journal de `CONN-S2b-descripteur-redmine.md` et `git grep` les composants ; inscris tout fichier non listé dans « Demandes au coordinateur » et continue sans.

**Preuve exigée** : essais d'écran (`tests/unit-web/connectors-source-form.test.ts`) écrits d'abord, constatés **rouges** puis verts : (a) un descripteur sans paramètre obligatoire émet sa valeur initiale au choix, sans toucher un champ ; (b) un seul bouton de transport coché à la fois ; (c) l'aide de l'adresse d'une source vient du descripteur ; essai d'intégration ou unitaire du message 401 / 403 (`connectors-rest.test.ts` adapté : le message reste sans jeton ni adresse complète) ; e2e `connectors-sources.spec.ts` rejoué **sans le contournement**, deux passes vertes ; `connectors.spec.ts` vert ; `typecheck`, `lint:boundaries`. Pas de suite complète.

## Fichiers attribués (seuls modifiables)

- `src/renderer/features/connectors/sources/RestSourceForm.tsx` (uniquement l'émission de la valeur initiale au choix du descripteur ; passage accordé le 2026-10-26 par ORCH, P-6 ; CF en arrêt général)
- `src/renderer/features/connectors/ConnectionForm.tsx` (uniquement la condition `checked` du bouton WebDAV et l'aide de l'adresse d'une source ; passage accordé le 2026-10-26 par ORCH, P-6 ; CF en arrêt général)
- `src/renderer/features/connectors/sources/source-choice.ts` (uniquement si la valeur initiale ou le texte d'aide y est calculé ; à dire dans la fiche ; passage accordé le 2026-10-26 par ORCH, P-6)
- `src/backend/modules/connectors/sources/rest.ts` (uniquement le texte du refus 401 / 403 ; passage accordé le 2026-10-26 par ORCH, P-6 ; CF en arrêt général)
- `tests/unit-web/connectors-source-form.test.ts`, `tests/integration/connectors-rest.test.ts`, `tests/integration/connectors-redmine.test.ts` (uniquement les cas touchés par ces quatre points), `tests/e2e/connectors-sources.spec.ts` (retrait du contournement)
- `docs/chantiers/CONN-S2d-ecran-redmine.md`

## Journal

2026-10-26 — Fiche écrite par ORCH (moment A/B) après la fusion de CONN-S2b (`836263b5`). Parallèle à CONN-S1a2 (zone imports, fichiers disjoints).
2026-10-26 — Démarrage : tête `b5ff0ff` de la branche, fiche présente ; `npm ci --ignore-scripts` fait ; lecture de la fiche CONN-S2b et des composants (aucun fichier hors liste nécessaire ; `source-choice.ts` touché : ajout de `sourceAddressHint`, fonction pure).
2026-10-26 — Essais écrits d'abord : `connectors-source-form.test.ts` (a, b, c) et 401/403 de `connectors-rest.test.ts` ; constatés **rouges** (4 échecs).
2026-10-26 — Corrections : `RestSourceForm.tsx` (effet qui émet la valeur initiale au choix du descripteur, une fois), `ConnectionForm.tsx` (`!isSource` sur le bouton WebDAV ; aide d'adresse = `baseUrl.hint` du descripteur, rien s'il n'en a pas), `rest.ts` (refus 401/403 : accès par API éventuellement non activé, « demandez à l'administrateur de l'outil », sans nom d'outil). Essais verts (74 sur les trois fichiers d'essai), `typecheck` et `lint:boundaries` conformes.
2026-10-26 — E2e `connectors-sources.spec.ts` : contournement retiré, vérification ajoutée que le bouton WebDAV n'est pas coché ; `node scripts/build.mjs` puis deux passes vertes (2 tests chacune) ; `connectors.spec.ts` vert (3 tests). Electron : le binaire a été téléchargé au premier lancement (« Downloading Electron binary »), pas d'erreur « failed to install correctly ».

## Demandes au coordinateur

(aucune pour l'instant)

## Règles de travail (économie voulue par le propriétaire, 2026-10-25)

- Session neuve, une seule relecture adversariale de ton propre diff avant de pousser ; **ne lance pas la suite complète** (6 800 tests) : le typecheck du dépôt, le lint des frontières, les essais ciblés que tu ajoutes ou touches et les essais existants des fichiers modifiés. Pour un e2e : `node scripts/build.mjs` d'abord, puis `node scripts/run-e2e.mjs <fichier>` (deux passes pour prouver la stabilité).
- Ne modifie que les « Fichiers attribués ». Tout autre fichier : écris la demande dans « Demandes au coordinateur » de cette fiche et continue sans.
- Aucune règle de sécurité n'est affaiblie. Place tout nouvel import en dernier dans un fichier de module (incident de P4C avec `tests/unit/migrations-frozen.test.ts`).
- Aucun code Exempleville/DSI dans le noyau. Messages d'erreur et textes d'écran en français clair. Aucune dépendance nouvelle.
- Si tu dépasses 1,5 fois l'estimation de coût ou si une décision manque : arrête, commit, pousse, écris l'état en tête de la fiche. Ne devine pas une règle métier.
- Pas de pull request. Pousse sur ta branche. Rends : UC couverts, fichiers modifiés, commandes exécutées et résultats, limites, points ouverts (CLAUDE.md « Restitution »).
- Le journal de cette fiche reçoit une ligne par étape.
