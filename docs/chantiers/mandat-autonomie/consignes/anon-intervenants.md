# Consigne de la tranche anon-intervenants (mandat D-288, noms des intervenants dans l'export anonymisé, vague 7 bis)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-anon-intervenants`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/anon-intervenants.md`.
- Taille : S (un commit au moins, plus la note).
- Passage au registre : CH-360.
- Constats d'origine : note `livraisons/r1-sources.md` (passage 7) et note `livraisons/r2-seance.md` (relance 1, D5 « Export
  anonymisé — classement précis »). Lis les deux.

**Défaut à corriger.** Un intervenant tiré d'une transcription importée (balise `<v Nom>` d'un VTT, r1-sources) qui n'est ni un compte
ni un participant de l'espace (par exemple « Paul Durand » d'un COPIL d'un partenaire) **sort en clair** dans l'export anonymisé : dans
`recording_transcripts.segments` (`speaker`) et, depuis r2-seance, dans les sections des brouillons et des versions publiées
(`meeting_minutes_drafts.sections`, `meeting_minutes.sections`, paragraphes « Nom : »). Le remplacement général de `anonymize.ts` ne
remplace que les noms **relevés** (comptes, `meeting_participants.name`, colonnes de personnes, champs `person`).

**Décisions.** D-288 (données fictives) ; règle de l'export anonymisé (SAV-ANON) : toute donnée qui garde un nom est traitée.

**Tranches parallèles.** j4b (CH-355), decision-motif (CH-356), r2-source (CH-357), r3-avant (CH-358) et s36a2 (CH-359) avancent en
même temps sur des fichiers disjoints. Tu es la **seule** tranche qui modifie `src/backend/modules/backup/anonymize.ts` et
`tests/integration/sav-anon-inventaire.test.ts` pendant la vague ; les lignes de j4b et r3-avant pour ces deux fichiers sont posées
ensuite par la coordination.

## 1. Geste et critère

Claire importe le VTT d'un COPIL d'un partenaire (« Paul Durand » parle), génère un brouillon « texte parlé », publie le compte rendu,
puis fait **Exporter les données (anonymisé)** : « Paul Durand » n'apparaît nulle part dans l'export (transcription, brouillon, version
publiée) ; il est remplacé comme tout nom relevé, avec la même correspondance partout.

## 2. Fichiers attribués

- `src/backend/modules/backup/anonymize.ts` : une constante, par exemple `PERSON_NAME_JSON_COLUMNS = { recording_transcripts:
  { segments: 'speaker' } }`, lue par la boucle qui relève les noms de personnes (proposition de r2-seance, à vérifier) ; aucune autre
  règle changée.
- `tests/integration/sav-anon-inventaire.test.ts` : classement et un cas d'essai ; ou un essai neuf `tests/integration/mandat-anon-intervenants.test.ts`
  (dis lequel).
- Note `docs/chantiers/mandat-autonomie/livraisons/anon-intervenants.md`.

## 3. Règles

- Une seule règle (CH-12) : la boucle existante des noms de personnes, pas une seconde passe.
- Un intervenant vide ou absent ne crée rien. Un nom déjà relevé garde son remplacement.
- Aucune autre colonne ne change de classement sans le dire.

## 5. Recette

Essais rouges d'abord : le cas « Paul Durand » est rouge sur la base. Puis : transcription, brouillon, version publiée, même remplacement
partout ; un participant déjà relevé inchangé. Mutation : constante retirée → rouge. Voisins : `sav-anon-*`, `mandat-r1-sources`,
`mandat-r2-seance` (intégration), `f1a-*`.

## 6. Contrat, migration, droit, taille

Aucun contrat, aucune migration, aucun droit. **Taille : S.**

## Fin

1. Rejoue tout ce que demande le § 5, avec l'historique complet, puis `npm run typecheck`, `npm run lint:boundaries`,
   `npm run lint:overlaps`.
2. Écris ta note (fichiers, commandes et résultats chiffrés, limites).
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut.
