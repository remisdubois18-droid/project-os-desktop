# Consigne de la tranche doc-f (mandat D-288, relevé de préservation et original gardé, vague 9)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `docs/chantiers/mandat-autonomie/livraisons/doc-f.md`.
- Taille : M (deux étapes, un commit chacune au moins). Passage au registre : CH-372.
- Cadrage : `cadrage/v8-inventaire-lots2.md` (V8-doc-f ; § 2, lignes S14-b, L2.3-m, T-DOCX) ; notes `livraisons/doc-a.md`, `doc-g.md`,
  `doc-i.md`. Cette consigne prévaut ; numéros de ligne à revérifier (`importedContent` est vers la l. 3541 de `service.ts`).
- Décisions : D-288, D-305 (LibreOffice accepté pour les fichiers reçus), R-41 (versions immuables).

**Tranches parallèles (vague 9).** r1-panne (CH-369), rd-4g (CH-370), ti-invitation (CH-371), doc-f (CH-372), deck-doc-g (CH-373),
x-e (CH-374), x-b4 (CH-375), atelier (CH-376) : fichiers deux à deux disjoints. Ne touche à aucun fichier attribué à une autre tranche
(liste dans `docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 9 »).

## 1. Gestes et critères

1. **Relevé de préservation.** Sur la ligne d'une version d'un DOCX, XLSX ou PPTX, « Ce qui a changé depuis la version N-1 » : partie par
   partie du paquet (texte, styles, en-têtes et pieds, commentaires, médias, propriétés), « identique », « modifiée », « ajoutée »,
   « retirée » ; aucun contenu montré qui ne soit lisible par le compte. Lecture seulement, bornée (paquet hostile : refus nommé, jamais
   de gel du processus principal ; reprends les bornes de doc-i).
2. **Original gardé.** Un `.doc`, `.xls` ou `.ppt` importé (converti par LibreOffice, D-305) garde son fichier d'origine, retrouvable
   et exportable à l'identique depuis la V1 (choix réversible : pièce liée à la version, sans migration si possible).
3. **Corpus fictif.** Des DOCX fabriqués « façon Word » (`tests/fixtures/documents/docx-builder.ts`, parties et espaces de noms qu'écrit
   Word) passent le relevé et l'éditeur natif sans perte dite à tort. Qualification par un corpus réel : Q12 (hors de cette tranche).

**Lignes.** S14-b, L2.3-m, T-DOCX (partie fictive), T-PDF si touché.

## 2. Fichiers attribués

- Neuf `src/core/documents/package-diff.ts` (règle pure).
- `src/backend/modules/documents/package.ts` ; `src/backend/modules/documents/service.ts` : `importedContent`, `importVersion` et une
  méthode neuve de lecture du relevé, rien d'autre ; `src/backend/modules/documents/index.ts` (gestionnaire neuf).
- `src/core/contracts/api/documents.ts` (ajout seul ; **seule tranche** qui le modifie pendant la vague).
- `src/renderer/features/documents/DocumentView.tsx` (ligne d'une version).
- `tests/fixtures/documents/docx-builder.ts` (ajouts).
- Entrées de `catalog.ts`, `domains.ts`, `profiles.ts`, `recovery-fields.ts` pour une méthode neuve : passages décrits.
- `docs/guide/08-documents-modeles.md` (seule tranche responsable du guide 08 pendant la vague).
- Essais neufs `mandat-doc-f*`.

## 3. Règles

- CTRL-5 avec SD (`claude/chantier-sd-documents`, en pause, D-282) : dis dans ta note les fonctions qu'elle touche aussi.
- Aucun programme tiers requis pour le relevé ; LibreOffice seulement pour fabriquer les binaires d'essai `.doc`/`.xls`/`.ppt`
  (présent dans le conteneur : `/usr/bin/soffice`).
- Ne touche pas à `pptx.ts` (deck-doc-g) ni à `library-deliverables.ts` (x-e).

## 4. Recette

Unitaire (relevé sur paires de paquets, paquet hostile, borne de temps), intégration (import `.doc` puis export de l'original à
l'octet ; compte sans droit : ni relevé ni original), e2e (ligne de version, relevé, original exporté). Voisins : 40 fichiers d'essai des
documents (`documents*`, `mandat-doc-*`), `formats*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
