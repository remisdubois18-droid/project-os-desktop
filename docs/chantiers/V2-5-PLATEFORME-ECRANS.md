# V2-5 — Vague 2 de l’audit avant diffusion : écrans de la plateforme

**Statut** : en cours (lancé le 2026-11-13, décision D-216, tête extraite `cf5921e`, intégration g46). **Branche** : `claude/v2-5-plateforme-ecrans`.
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
| 2 | D-3 : « formulaire(s) », « modèle(s) », « ajout(s) », « appliquée(s) », « méthode(s) », « pack(s) » (extensions) | **Non reproduit** : `grep -rnE "\w\(s\)\|\w\(es\)\|\w\(e\)" src` ne trouve plus aucun accord entre parenthèses ; `InstallDialog.tsx:80,229`, `CodePanel.tsx:487`, `labels.ts:33` passent par `plural()` (corrigé par AUD-5, `5d8d86b`) ; `tests/e2e/extensions.spec.ts:146` attend déjà « 1 méthode, 1 modèle » | essai existant `aud-5-pluriels-plateforme` | — | sans objet |
| 3 | D-5 : « élément(s) », « alerte(s) », etc. côté fournisseurs | **Non reproduit** : même recherche, aucun résultat dans `features/providers/*` ni `modules/providers` (lignes citées : plus de « (s) ») | idem | — | sans objet |

## Demandes

- **D-10 (partie « Membres et rôles »)** : « 465 accordée(s) », « accordée(s) ailleurs ou sous condition », « refusée(s) », « permise(s) » viennent de `src/renderer/features/access/PermissionsTable.tsx:58-59` (grille des droits, interdite à ce lot). Correctif proposé : `plural` (`{n} accordée`/`accordées`, etc.) avec essai rouge d’abord. Les deux autres pages citées (« Point de synchronisation », « Journal ») ne sont pas à ce lot.
- Texte hors de ce lot, vu en passant : `access/service.ts:2644` (« malgré n alerte(s) à vérifier ») est celui que V2-3 reprend.

## Documents à reprendre par ORCH (non touchés)

- `docs/chantiers/AUD-8-INTERFACE.md` (D-3, D-5, D-6 : traités ou non reproduits ci-dessus ; D-10 reste Demande).
- `docs/guide/13-comptes-equipe.md` : aucune reprise nécessaire (ne cite ni « dérogation du poste » ni « permission(s) »).
