# Consigne de la tranche doc-i (mandat D-288, DOCX reçu : commentaires et révisions lus ; PDF avec en-têtes et pieds, vague 8)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-doc-i`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/doc-i.md`.
- Taille : M (deux étapes, un commit chacune au moins : lecture des commentaires et révisions ; PDF avec en-têtes et pieds).
- Passage au registre : CH-365.
- Cadrage : `docs/chantiers/mandat-autonomie/cadrage/v8-inventaire-lots2.md` (V8-doc-i, § 2 lignes S14-a, L2.3-k) ; notes
  `livraisons/doc-a.md` (limites du PDF natif), `livraisons/doc-g.md` (fichiers reçus, paragraphes verrouillés), `livraisons/v4-suites.md`.
  Cette consigne prévaut ; les numéros de ligne sont à revérifier.

**Décisions** : D-288 ; D-14 révisée par D-288 et D-289 Q1 (« Modifs ciblées ») ; Q2 (LibreOffice ou moteur embarqué) **reste ouverte** :
tu ne touches ni à l'aperçu fidèle ni à la projection des fichiers reçus ; le PDF visé ici est celui d'un livrable **produit par
Project OS** (éditeur natif), sans programme tiers.

**Tranches parallèles.** anon-v2 (CH-362), kanban-focus (CH-363), jalons-suites (CH-364), suites-libelles (CH-366 : dans
`src/backend/modules/documents/service.ts`, seulement l'événement de génération ; dans `library-deliverables.ts`), s21-options (CH-367),
seance-points (CH-368). Tu es la **seule** tranche qui modifie `src/core/contracts/api/documents.ts` pendant la vague.

## 1. Titre, geste, lignes couvertes

**Titre.** « Lire les commentaires et les révisions d'un DOCX reçu ; exporter un livrable en PDF avec ses en-têtes et pieds de page ».

**Gestes.**
- Claire importe un DOCX annoté par un partenaire (commentaires de relecture, révisions suivies non acceptées). Dans Project OS, la page
  du document et l'éditeur natif listent les **commentaires** (auteur, date, texte, passage visé) et les **révisions** (insertion,
  suppression, auteur, date), sans Word ; un paragraphe qui porte une révision reste verrouillé (règle de doc-g) et le dit.
- Elle exporte en PDF, sans LibreOffice, un livrable rédigé dans Project OS dont le modèle a un en-tête et un pied de page (nom du projet,
  référence, version, numéro de page) : le PDF les porte sur chaque page.
- Suite de v4-suites C (facultatif, à dire) : une section rédigée puis enregistrée ne redevient pas « (valeur reliée) ».

**Lignes couvertes.** S14-a (partie DOCX, lecture), L2.3-k (limite de doc-a). UC-22, UC-26.

## 2. Fichiers attribués

- `src/core/documents/wordml.ts` : lecture des commentaires (`commentParagraphTexts` et voisines) et des révisions (fonctions nommées) ;
  en-têtes et pieds (`word/header*.xml`, `word/footer*.xml`) en lecture.
- `src/core/contracts/api/documents.ts` (ajout seul) : `NativeDocument` + `comments?`, `revisions?`, `header?`, `footer?` (formes à
  fixer et à écrire dans la note).
- `src/backend/modules/documents/service.ts` : `readNative` et l'export PDF natif (fonctions nommées) **seulement**.
- `src/core/documents/print-html.ts` : en-tête et pied répétés par page (CSS d'impression).
- `src/renderer/features/documents/NativeEditor.tsx` ; un composant neuf au besoin (`NativeReviewNotes.tsx`), feuille nouvelle au besoin
  (garde UI-SOMBRE).
- `src/core/formats/inventory.ts` et `docs/formats/MATRICE.md` (régénérée par son script) si la matrice change.
- `docs/guide/08-documents-modeles.md` : un paragraphe.
- Essais neufs `tests/unit/mandat-doc-i*.test.ts`, `tests/integration/mandat-doc-i*.test.ts`, `tests/unit-web/mandat-doc-i*.test.ts`,
  e2e `tests/e2e/mandat-doc-i.spec.ts` ; fichiers d'essai fabriqués (`tests/fixtures/documents/docx-builder.ts` : ajouts seulement).
- Note `docs/chantiers/mandat-autonomie/livraisons/doc-i.md`.

## 3. Lecture seule et passages

**Lecture seule** : `src/backend/modules/documents/**` hors des fonctions nommées, `src/renderer/features/documents/**` hors des fichiers
du § 2, `src/backend/modules/backup/**`. **Passages** : `docs/CONTRACTS.md` § 8 (ligne exacte) ; tout essai existant devenu faux.

## 4. Règles

- Rien n'est perdu : un DOCX reçu garde ses octets ; la lecture n'écrit rien. Une révision n'est jamais acceptée ni rejetée en silence.
- Le PDF natif reste produit sans programme tiers ; le PDF d'un fichier reçu suit Q2 (inchangé).
- Textes visibles en français juste ; aucune couleur seule.

## 5. Recette

Essais rouges d'abord. Unitaire (commentaires, révisions, en-têtes et pieds lus ; DOCX sans annotation : rien) ; intégration
(`readNative` d'un DOCX fabriqué annoté ; PDF natif avec en-tête et pied, vérifié par un lecteur indépendant) ; unit-web (liste des
commentaires et révisions ; paragraphe verrouillé dit) ; e2e (import, lecture, export PDF) ; mutations (révision ignorée ; pied absent).
Voisins : `mandat-doc-a*`, `mandat-doc-g*`, `mandat-doc-c*`, `mandat-doc-h*`, `documents*`, `formats*` ; `node docs/guide/verifier-guide.mjs`.

## 6. Contrat, migration, droit, taille

`documents.ts` en ajout seul ; aucune migration ; aucun droit. **Taille : M.**

## Fin

1. Rejoue le § 5, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
2. Écris ta note (lignes couvertes, fichiers, commandes et résultats chiffrés, choix à confirmer, passages, limites).
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
