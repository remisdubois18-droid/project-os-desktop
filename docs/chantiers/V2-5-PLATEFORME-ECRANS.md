# V2-5 — Vague 2 de l’audit avant diffusion : écrans de la plateforme

**Statut** : restitué (lancé le 2026-11-13, décision D-216, tête extraite `cf5921e`, intégration g46). **Branche** : `claude/v2-5-plateforme-ecrans`.
**Responsable** : une seule session (cette fiche).

## Étape 0 — liste reçue et fichiers attribués

Fichiers corrigeables : `access` (backend hors catalogue et grille des droits ; écrans `src/renderer/features/access/**` hors `PermissionsTable`),
`team-setup` (hors SD), `extensions`, `providers` (backend, `src/core/**` correspondant, écrans), `src/renderer/features/{help,sharing}/**`, et leurs essais.
Les lignes de `access/service.ts` qui relisent « malgré n alerte(s) à vérifier » appartiennent à V2-3 : non touchées.
Hors périmètre : grille des droits (`PermissionsTable`, `permissions.ts`, `pilot-rights.tsx`, catalogue), équipe complète (SD), connecteurs par familles (CF),
méthodes fournies figées, fichiers des autres lots V2, synchronisation et enregistrements (V2-7), `docs/**` (listés ci-dessous pour ORCH).

Liste : 1 essai AUD-9 (modèle mesuré au-delà de 500) ; 2 D-3 extensions ; 3 D-5 fournisseurs ; 4 D-6 « dérogation » ; 5 D-10 « accordée(s) ».

## Journal

| N° | Élément | Reproduit ? | Essai | Commit | Mutation |
|----|---------|-------------|-------|--------|----------|
| 1 | Essai AUD-9 : modèle mesuré au-delà de 500 | Trou d’essai (le correctif existe : l’essai est vert d’emblée, pas de rouge possible sans retirer le correctif) | `tests/unit/aud-5-modeles-bornes.test.ts` (lu en fin de liste ; id inédit) | V2-5 : élément 1 | Tri retiré (`all.slice`) : rouge constaté, rétabli |
| 4 | D-6 : « dérogation » dans la limite écrite (`access/service.ts` `LIMIT_NOTICE`, page « Membres et rôles »), hors grille | Oui (texte lu à l’écran par `MembersPage.tsx:380`) | `tests/unit/v2-5-plateforme-ecrans.test.ts`, rouge constaté (`contain`) puis vert ; `code-cle-recuperation.test.ts` vert | V2-5 : élément 4 | Texte rétabli : rouge constaté |
| 5 (passe de lecture) | « permission(s) » au Journal d’un rôle créé (`access/service.ts`) | Oui | `tests/integration/v2-5-role-cree-pluriel.test.ts`, rouge constaté puis vert | V2-5 : passe de lecture | « (s) » rétabli : rouge constaté |
| 2 | D-3 : « formulaire(s) », « modèle(s) », « ajout(s) », « appliquée(s) », « méthode(s) », « pack(s) » (extensions) | **Reproduit (correction du 2026-11-13)** : `CodePanel.tsx:449,483` écrivait « accepté(s), refusé(s) » ; la recherche `\w\(s\)` ratait les lettres accentuées (`\w` ne les couvre pas), d’où le « non reproduit » d’origine, faux ; corrigé par ORCH à la revue de V2-5 (« N appels acceptés, M refusés »). Pour le reste, la recherche ne trouvait plus d’accord entre parenthèses ailleurs ; `InstallDialog.tsx:80,229`, `CodePanel.tsx:487`, `labels.ts:33` passent par `plural()` (corrigé par AUD-5, `5d8d86b`) ; `tests/e2e/extensions.spec.ts:146` attend déjà « 1 méthode, 1 modèle » | essai existant `aud-5-pluriels-plateforme` | revue de V2-5 (ORCH) : essai rouge puis correctif | sans objet |
| 3 | D-5 : « élément(s) », « alerte(s) », etc. côté fournisseurs | **Non reproduit** : même recherche, aucun résultat dans `features/providers/*` ni `modules/providers` (lignes citées : plus de « (s) ») | idem | — | sans objet |

## Demandes

- **D-10 (partie « Membres et rôles »)** : « 465 accordée(s) », « accordée(s) ailleurs ou sous condition », « refusée(s) », « permise(s) » viennent de `src/renderer/features/access/PermissionsTable.tsx:58-59` (grille des droits, interdite à ce lot). Correctif proposé : `plural` (`{n} accordée`/`accordées`, etc.) avec essai rouge d’abord. Les deux autres pages citées (« Point de synchronisation », « Journal ») ne sont pas à ce lot.
- Texte hors de ce lot, vu en passant : `access/service.ts:2644` (« malgré n alerte(s) à vérifier ») est celui que V2-3 reprend.

## Documents à reprendre par ORCH (non touchés)

*Repris le 2026-11-13 : `AUD-8-INTERFACE.md` (D-3, D-5, D-6, D-10), `AUD-5-PLATEFORME.md` (D-1) ; D-3 corrigé de nouveau (voir la ligne 2 du journal : « accepté(s), refusé(s) » existait bien).*

- `docs/chantiers/AUD-8-INTERFACE.md` (D-3, D-5, D-6 : traités ou non reproduits ci-dessus ; D-10 reste Demande).
- `docs/guide/13-comptes-equipe.md` : aucune reprise nécessaire (ne cite ni « dérogation du poste » ni « permission(s) »).

## Restitution

- UC : aucun UC neuf (corrections de textes et un essai). Fichiers modifiés : `src/backend/modules/access/service.ts` (deux textes), `tests/unit/aud-5-modeles-bornes.test.ts`, `tests/unit/v2-5-plateforme-ecrans.test.ts`, `tests/integration/v2-5-role-cree-pluriel.test.ts`, cette fiche.
- `npm run typecheck` : 0 erreur. `npx vitest run` complet : 15572 réussis, 147 ignorés, 19 échecs, **tous les échecs connus du conteneur** (`documents-one`, `formats-pieces`, `formats-matrix`, `one-wasm-component`, `one-wasm-parity`) ; aucun autre.
- `node scripts/build.mjs` : terminé. e2e `tests/e2e/access.spec.ts` (cite la limite écrite, partie inchangée) : 1 réussi. Aucun autre e2e ne cite un texte changé.
- Limites : rien n’a été vu par une personne ni sous Windows ; D-3 et D-5 non reproduits (déjà corrigés par AUD-5) ; D-10 reste une Demande (grille des droits). Élément 1 : l’essai est vert d’emblée (correctif déjà présent), protégé par mutation.
