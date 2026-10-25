# Vérification V5b de l'assemblage SCR (tête 96bab4d) — 2026-10-25

Chantier SCR-V5b. Assemblage `claude/scr-integration` (96bab4d : V4 + F6, P3b, P8b, P4B, COM-1b, P1b et réparation de fusion). Branche `claude/scr-v5b-verification`. Linux x64. Référence : `VERIFICATION_V4_P0_2026-10-25.md` (1 e2e OneNote connu en échec). **Rien n'a été corrigé** dans le code ni dans les essais ; seuls les e2e ont été lancés (pas de vitest, hors consigne).

## Résultat (sorties réelles)

- `npm ci --ignore-scripts` : ok. `node scripts/build.mjs` : exit 0 (26 paquets).
- `node scripts/run-e2e.mjs --reporter=list`, un seul passage, tous les fichiers : **125 fichiers de spec (tous ont un résultat), 179 essais : 168 passés, 6 échoués, 5 ignorés, 15,3 min** (1 worker).
- Échec connu : `documents-one.spec.ts:18` (OneNote, lecteur facultatif absent) — inchangé.
- **5 échecs NOUVEAUX** (dont 1 non reproduit à la relance), détaillés ci-dessous. Ignorés (5, inchangés vs V4) : `extensions-host.spec.ts:293`, `imports-access.spec.ts:25`, `imports-odb.spec.ts:24` ×2, `vault.spec.ts:89`.
- Relance isolée, une fois, de chaque échec nouveau : 1 instable (passe seul), 4 reproduits.

## Échecs nouveaux

| # | Essai | Cause précise | Verdict | Relance seule |
|---|---|---|---|---|
| 1 | `access-code.spec.ts:23` | `electron.launch: Electron failed to install correctly` à 2,4 s (`app.ts:63`, appelé de `access-code.spec.ts:25`). Premier essai du passage. Aucun rapport avec le code testé. | **Instabilité** de lancement (environnement) | **Passe** (14,7 s) |
| 2 | `team-setup.spec.ts:118` (assertion `:440`) | Attendu `FORBIDDEN`, reçu `ok` : Bob (rôle « Observateur », lectures seules) appelle `projects.create` et réussit. Le catalogue marque `projects.create` en `anyAccount: true` (`src/core/access/catalog.ts:175`, ajouté par P1a, commit 81b9307) : tout compte actif peut créer un projet, et en devient propriétaire (décision RC-16, voir `docs/chantiers/P1a-fix-essais-acces.md`, qui a déjà adapté les essais d'intégration pour ce changement mais pas ce e2e). | **Essai en retard** sur une fonction voulue (RC-16). Ce n'est pas une fuite démontrée par cet essai : Bob ne peut créer que son propre projet. | Reproduit |
| 3 | `tranche1.spec.ts:166` (assertion `:180`) | Liste d'onglets attendue de 8 ; reçu un 9ᵉ, « Communications ». L'onglet est déclaré à `src/renderer/features/communications/index.tsx:16` (COM-1a, 82dbb01, groupe `suivi`, toujours disponible). | **Essai en retard** sur une fonction voulue (onglet Communications) | Reproduit |
| 4 | `ux-six-familles.spec.ts:52` (assertion `:82`) | Familles attendues sans « Suivi » ; reçu une famille « Suivi » en plus (l'onglet Communications en `group: 'suivi'`, correspondance `projectNavAdapter.ts:85`). | **Essai en retard** (même cause que 3) | Reproduit |
| 5 | `ux-mon-travail-liste.spec.ts:156` (assertion `:190`) | Même écart : famille « Suivi » en plus après « Projet ». | **Essai en retard** (même cause que 3) | Reproduit |

Aucune vraie régression de produit identifiée. Les échecs 3 à 5 ont la même cause unique ; l'échec 2 est une attente de refus que RC-16 a levée par décision. Reproduction minimale : `node scripts/build.mjs && node scripts/run-e2e.mjs tests/e2e/<fichier>:<ligne>`. Pour F7 : à qualifier avec le propriétaire avant d'adapter l'essai 2 (garder une assertion de refus sur une écriture qui reste interdite, p. ex. écrire dans le projet d'un autre) ; essais 3 à 5 : ajouter « Communications » / « Suivi » aux attentes.

## Couverture e2e des parcours nouveaux

| Parcours | Spec | Résultat |
|---|---|---|
| Séance et compte rendu | `scr-seance-compte-rendu.spec.ts:79` | passe |
| Partage de projet | `partage-projet.spec.ts:36` | passe |
| Écran Membres / responsable N+1 / projet sans propriétaire actif | `partage-projet.spec.ts:131` | passe |
| Communications (COM-1a : onglet, modèles standard, copie) | `communications.spec.ts:23` | passe |
| Rappels de bureau | `rappels.spec.ts` (3 essais) | passent |
| Liste à cocher | `checklist.spec.ts:6` | passe |
| Sauvegarde programmée | `sauvegarde-programmee.spec.ts:16` | passe |

**Sans aucun e2e (non comblé, comme demandé) :**
- **Dossier partagé de l'entreprise (P4B)** : aucun e2e ; seuls des essais d'intégration existent (`documents-dossier-partage.test.ts`, `backup-dossier-documents.test.ts`, `documents-access.test.ts`). Le réglage du poste n'est exercé par aucun parcours Electron.
- **COM-1b** (réplication des communications entre postes ; bibliothèque standard à 16 modèles) : le commit ne touche que des essais unitaires et d'intégration (`communications.test.ts`) ; l'e2e `communications.spec.ts` couvre les modèles de COM-1a, pas la réplication entre deux postes.

## Limites

- Vitest, typecheck, lint des frontières non relancés (hors consigne) ; la V5b ne couvre que le build et les e2e.
- Composants facultatifs non qualifiés ici (OneNote, Access/ODB, bac à sable, DPAPI).
- Un seul passage complet ; la relance isolée est unique par échec, comme demandé. Sorties brutes conservées dans le scratchpad de la session, hors dépôt.
- Décision ouverte pour le propriétaire : confirmer que tout compte peut créer un projet (RC-16) avant d'adapter l'essai `team-setup` (échec 2).
