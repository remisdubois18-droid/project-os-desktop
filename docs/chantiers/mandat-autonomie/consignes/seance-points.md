# Consigne de la tranche seance-points (mandat D-288, préparer et tenir la séance depuis un point, vague 8)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-seance-points`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/seance-points.md`.
- Taille : M (trois étapes, un commit chacune au moins).
- Passage au registre : CH-368.
- Cadrage : `docs/chantiers/mandat-autonomie/cadrage/v8-inventaire-lots2.md` (V8-seance-points ; § 4, lignes L2bis-A1, L2bis-D4, L2bis-E1) ;
  notes `livraisons/b1.md` (console, table des touches), `livraisons/b4.md` (dossier de séance), `livraisons/l3-4.md`, `l3-4b.md` (points).
  Cette consigne prévaut ; les numéros de ligne sont à revérifier.

**Décisions** : D-42 (supports de séance) ; D-288 ; D-289 Q4 (poste seul ; partie « invités » hors V1).

**Tranches parallèles.** anon-v2 (CH-362 : `src/backend/modules/meetings/service.ts` `generateMinutes`, `publishMinutes`, migrations),
kanban-focus, jalons-suites, doc-i, suites-libelles, s21-options. Ne touche pas à `src/backend/modules/meetings/migrations.ts`, ni à
`generateMinutes` ou `publishMinutes`.

## 1. Titre, gestes, lignes couvertes

**Titre.** « Préparer la réunion de comité depuis un point ; projeter un schéma du projet ; garder la pièce présentée quand on saisit un
élément ».

**Gestes.**
- Depuis **Points d'avancement**, sur un point, **Préparer la réunion de comité…** : la réunion est créée (ou la prochaine réunion de
  comité est choisie) avec son dossier de séance prérempli par les pièces du point (règles de b4, réemployées).
- Pendant la Tenue, **projeter un schéma** du projet (schémas natifs, export image existant) comme une pièce du dossier.
- Pendant une projection, **Saisir un élément** (`QuickObjectDialog`) garde la pièce et la diapositive présentées dans la provenance de
  l'élément créé (règle de b4 « version présentée »).
- Suite de B-1 : une seule table des touches de la console (CH-12), si une copie existe encore.

**Lignes couvertes.** L2bis-A1 (entrée Points), L2bis-D4 (schémas natifs), L2bis-E1. UC-29, UC-30, UC-34.

## 2. Fichiers attribués

- `src/renderer/features/reports/ReportsTab.tsx` (bouton sur un point).
- `src/renderer/features/meetings/MeetingsTab.tsx`, `PreparationPanel.tsx`, `QuickObjectDialog.tsx`, `SlidesPane.tsx`.
- `src/renderer/components/viewer/DocumentViewer.tsx`, `deck-session.ts`.
- `src/renderer/features/diagrams/png-export.ts` : lecture seule (export image existant).
- Si un geste exige le serveur : `src/core/contracts/api/meetings.ts` (ajout seul) et `src/backend/modules/meetings/index.ts`,
  `service.ts` (méthode neuve seulement, jamais `generateMinutes` ni `publishMinutes`), une entrée par méthode neuve de `catalog.ts`,
  `domains.ts`, `profiles.ts`, `recovery-fields.ts` (transferts P-6 : coordination). Tu serais alors la seule tranche qui modifie
  `meetings.ts`.
- `docs/guide/09-reunions-enregistrements.md` : un paragraphe. La phrase pour le guide 04 (« Points d'avancement », tenu par
  suites-libelles pendant la vague) va dans ta note ; la coordination la pose.
- Essais neufs `tests/unit-web/mandat-seance-points*.test.ts`, `tests/integration/mandat-seance-points*.test.ts`, e2e
  `tests/e2e/mandat-seance-points.spec.ts`.
- Note `docs/chantiers/mandat-autonomie/livraisons/seance-points.md`.

## 3. Règles

- Aucune copie des règles de b4 (dossier de séance, version présentée) ni de b1 (touches) : import ou extraction vers un module commun,
  dite dans la note.
- Frontières des modules d'interface : `reports` n'importe pas `meetings` (passe par `showTab` et `TabOpening`, modèle l3-1b, ou par un
  point d'extension existant) ; `npm run lint:boundaries` conforme sans exception.
- Garde UI-SOMBRE ; textes en français juste ; clavier.

## 5. Recette

Essais rouges d'abord. Unit-web (bouton du point ; schéma dans le dossier ; provenance de l'élément saisi) ; intégration si méthode
neuve ; e2e (point → réunion préparée → Tenue → schéma projeté → élément saisi avec sa pièce) ; mutations (pièce présentée perdue ;
dossier vide). Voisins : `mandat-b1*`, `mandat-b4*`, `mandat-l3-4*`, `meetings*`, `w3-3-reunion-assistee`, `scr-seance-*`, `diagrams*`.

## 6. Contrat, migration, droit, taille

Attendu : aucun contrat (sinon `meetings.ts` ajout seul) ; aucune migration ; aucun droit (sinon une méthode neuve, P-6). **Taille : M.**

## Fin

1. Rejoue le § 5, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
2. Écris ta note (lignes couvertes, fichiers, commandes et résultats chiffrés, choix à confirmer, passages, phrases des guides, limites).
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
