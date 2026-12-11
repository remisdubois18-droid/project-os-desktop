# Consigne de la tranche atelier (mandat D-288, conclusion d'atelier proposée en action, vague 9)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `docs/chantiers/mandat-autonomie/livraisons/atelier.md`.
- Taille : S. Passage au registre : CH-376.
- Cadrage : `cadrage/v8-inventaire-lots2.md` (V8-atelier ; ligne S16). Cette consigne prévaut.

**Tranches parallèles (vague 9).** r1-panne (CH-369), rd-4g (CH-370), ti-invitation (CH-371), doc-f (CH-372), deck-doc-g (CH-373),
x-e (CH-374), x-b4 (CH-375), atelier (CH-376) : fichiers deux à deux disjoints. Ne touche à aucun fichier attribué à une autre tranche
(liste dans `docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 9 »).

## 1. Geste et critère

**Geste.** Après un atelier, depuis la synthèse d'un sondage de la réunion, Claire choisit une réponse ou une conclusion et **propose une
action ou une exigence** avec l'extrait et le point d'origine, sans recopier ; la proposition passe par le dialogue existant
(`ProposalDialog.tsx`, champ `excerpt` déjà au contrat) et n'est créée qu'à sa confirmation. Lignes : S16.

## 2. Fichiers attribués

- `src/renderer/features/surveys/SummaryView.tsx`, `MeetingSurveysPanel.tsx`.
- `src/renderer/features/meetings/ProposalDialog.tsx` : lecture, ou une prop facultative ajoutée (rien d'autre).
- Frontières : `surveys` n'importe pas `meetings` en direct si la règle l'interdit (passe par un point d'extension existant ou demande-le en
  passage) ; `npm run lint:boundaries` conforme.
- Essais neufs `mandat-atelier*`. Guide 09 : phrases dans ta note.

## 3. Règles

- Aucune donnée personnelle nouvelle ; une réponse anonyme reste anonyme dans l'extrait.
- Compte qui ne peut pas créer d'élément : le geste n'apparaît pas.

## 4. Recette

Unit-web (geste, extrait, origine), e2e : sondage de réunion → synthèse → « Proposer une action » → action créée avec l'extrait ; annuler :
rien d'écrit. Voisins : `surveys*`, `bao25*`, `mandat-r2-*`, `proposal*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
