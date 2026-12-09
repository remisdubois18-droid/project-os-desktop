# Livraison — tranche anon-intervenants (mandat D-288, vague 7 bis, CH-360)

- **Statut : livré** (à intégrer et vérifier par la coordination sur le produit assemblé).
- **Base :** `559b783e3b3aa834a51d6d6fb51511cebd5e0da3` (branche `claude/mandat-autonomie-cp`).
- **Branche :** `claude/mandat-anon-intervenants`.

## Ce que le chef de projet peut faire

Claire importe la transcription VTT du COPIL d'un partenaire, publie le compte rendu, puis exporte les données en mode anonymisé.
Les intervenants de la transcription, même ceux qui ne sont ni un compte ni un participant (par exemple « Paul Durand »), sont remplacés
par un pseudonyme. Ce pseudonyme est le même dans la transcription, dans le brouillon et dans la version publiée.

## Lignes couvertes et preuves

| Ligne de la consigne | Preuve |
| --- | --- |
| « Paul Durand » absent de l'export anonymisé : transcription, brouillon, version publiée | intégration `tests/integration/mandat-anon-intervenants.test.ts`, 1er cas : l'export en clair sert de témoin, puis le fichier anonymisé ne contient ni « Paul Durand », ni « Paul », ni « Durand ». Aussi e2e `tests/e2e/mandat-anon-intervenants.spec.ts` |
| Même remplacement partout | mêmes essais : le même `Personne N` dans `recording_transcripts.segments[].speaker`, dans les « Nom : » de `meeting_minutes_drafts.sections` et dans ceux de `meeting_minutes.sections` |
| Un participant déjà relevé garde son remplacement | « Marie Martin » est participante et parle aussi. Son pseudonyme est celui de `meeting_participants.name`, distinct de celui de Paul, et ne change pas quand on ajoute des passages sans intervenant (2e cas). Portée exacte : voir les limites |
| Un intervenant vide ou absent ne crée rien | 2e cas : passages ajoutés avec `speaker` égal à `''`, à des blancs, à `null` ou absent. Le nombre de pseudonymes distincts reste le même et les pseudonymes en place ne bougent pas |
| Classement dans l'inventaire | `tests/integration/sav-anon-inventaire.test.ts` : `treated('recording_transcripts','segments')` vaut « noms de personnes dans un JSON », la constante est figée, et le contrôle des déclarations mortes couvre la nouvelle constante |
| Robustesse | 3e cas : avec un JSON de passages illisible, l'export anonymisé ne tombe pas. **Ce cas n'est pas un essai rouge** : il passe aussi sur la base, c'est une garde de non-régression |
| Panne (e2e) | la fenêtre d'enregistrement est annulée : aucun fichier écrit, aucune erreur affichée. Ensuite, l'export réel est fait |

Les cas d'essai sont dans un **essai neuf** (`mandat-anon-intervenants.test.ts`). `sav-anon-inventaire.test.ts` ne reçoit que le
classement.

Non couvert : aucun accès limité n'est essayé. La tranche ne touche pas aux droits, et l'export anonymisé est réservé à qui peut tout lire.

## Changements visibles

- Export anonymisé : un intervenant de transcription est désormais remplacé par « Personne N » partout où il est écrit.
- Les numéros des pseudonymes peuvent changer d'un export à l'autre par rapport à la base, parce qu'un nom de plus est relevé (voir les limites).
- Rien ne change à l'écran ni dans l'export complet.

## Contrat et migration

Aucun contrat, aucune migration, aucun droit. `PERSON_NAME_JSON_COLUMNS` est une constante exportée du module de sauvegarde. Elle ne fait
pas partie de `src/core/contracts/**`.

## Fichiers modifiés

- `src/backend/modules/backup/anonymize.ts` :
  - nouvelle constante `PERSON_NAME_JSON_COLUMNS = { recording_transcripts: { segments: 'speaker' } }` ;
  - la boucle existante des colonnes de personnes (`buildExportAnonymizer`, étape 3) lit aussi cette constante et passe chaque valeur à
    `orphan()` ;
  - aucune autre règle ne change, et il n'y a pas de seconde passe (CH-12).
- `tests/integration/sav-anon-inventaire.test.ts` : classement et figeage de la constante.
- `tests/integration/mandat-anon-intervenants.test.ts` : nouveau fichier.
- `tests/e2e/mandat-anon-intervenants.spec.ts` : nouveau fichier.
- `docs/chantiers/mandat-autonomie/livraisons/anon-intervenants.md` : cette note.

## Commandes et résultats

L'historique est complet : `git fetch --unshallow origin` a été fait, et `git cat-file -e 990da057^{commit}` réussit.

**Rouges d'abord, sur la base**, avec les seuls fichiers d'essai neufs :

- `npx vitest run tests/integration/mandat-anon-intervenants.test.ts` : 2 rouges, 1 vert. Le vert est le cas « JSON illisible ». Les
  deux rouges échouent sur l'assertion d'absence de « Paul Durand » ; le témoin en clair était vert.
- `npx vitest run tests/integration/sav-anon-inventaire.test.ts` : 1 rouge (le classement), 6 verts.

**Après le correctif :**

| Commande | Résultat |
| --- | --- |
| `npx vitest run tests/integration/mandat-anon-intervenants.test.ts tests/integration/sav-anon-inventaire.test.ts` | 10/10 verts |
| `npx vitest run tests/integration/sav-anon- tests/integration/mandat-r1-sources.test.ts tests/integration/mandat-r2-seance.test.ts tests/integration/mandat-anon-intervenants.test.ts` | 15 fichiers, 165/165 verts |
| `npx vitest run tests/integration/f1a- tests/unit/f1a-` | 14 fichiers, 218 verts, 2 sautés |
| `npm run typecheck` | sans erreur |
| `npm run lint:boundaries` | « Frontières d'architecture : conformes. » |
| `npm run lint:overlaps` (mode statique) | « aucun chevauchement trouvé » |
| `node scripts/build.mjs && PROJECT_OS_REQUIRE_ACCESS=1 node scripts/run-e2e.mjs tests/e2e/mandat-anon-intervenants.spec.ts --trace off` | 1/1 vert (5,1 s) |

Les 2 essais f1a sautés le sont par condition de plate-forme (`skipIf` sur les liens et `O_NOFOLLOW`). Ce n'est pas un historique manquant.

## Mutations

Chaque mutation a été faite seule, puis le code a été restauré :

1. **Entrée `recording_transcripts` retirée de la constante.** En intégration, 3 rouges : les deux cas de la tranche et le classement de
   l'inventaire. En e2e, après reconstruction : rouge sur `not.toContain('Paul Durand')`.
2. **Clé lue faussée** (`'text'` au lieu de la clé déclarée). En intégration, 2 rouges.

Après restauration, l'application a été reconstruite et les essais sont verts.

## Commits

- `a78a41dff6b6f0f5dafb675cb115344b5fe5c625` : code et essais.
- La note est dans le commit suivant de la branche (son hash est donné dans le message de fin de session).

## Choix de la session, à confirmer

- Tout intervenant non vide est relevé comme un nom de personne, comme un participant saisi.
- Un libellé générique de plate-forme (« Intervenant 1 », « Salle », « Hôte ») devient donc lui aussi « Personne N » et est remplacé dans
  le texte libre. C'est le choix le plus prudent : dans le doute, on remplace.

## Relecture indépendante

Un agent en lecture seule a relu le diff à partir du code et de la consigne. Il n'a relevé aucun bogue de correction ni aucun écart à la
consigne. Ses quatre réserves, et ce que j'en ai fait :

1. L'essai « nom déjà relevé » ne compare pas avec la base. C'est noté dans les limites ci-dessous.
2. Le cas « JSON illisible » n'est pas rouge sur la base. C'est écrit comme tel plus haut.
3. Les libellés génériques sont relevés. C'est écrit dans les choix ci-dessus.
4. Il manquait la note. Elle est maintenant écrite.

## Passages demandés à la coordination

Aucun.

## Phrases du guide pour la coordination

Aucune.

## Questions pour le propriétaire

Aucune nouvelle. Le choix ci-dessus (libellés génériques relevés) peut être confirmé à l'intégration.

## Limites

- **Pseudonymes numérotés dans l'ordre des noms relevés.** Relever un intervenant de plus peut décaler le numéro d'un nom déjà relevé qui
  se classe après lui (par exemple « Zoé Roux »).
  - Dans un **même export**, la correspondance reste la même partout. C'est ce que prouvent les essais.
  - Les numéros n'étaient déjà pas stables d'un export à l'autre.
  - « Garde son remplacement » est donc prouvé à l'intérieur d'un export, et non par comparaison avec un export fait sur la base.
- **Noms non relevés.** Un intervenant écrit autrement dans un texte libre (abrégé, mots inversés) reste tel quel. C'est la limite
  générale déjà écrite en tête de `anonymize.ts`. Si les passages sont un JSON illisible, aucun intervenant n'est relevé.
- **Q12 :** aucun poste Windows ni fichier Office réel n'a été joué. Les essais ont tourné sous Linux, avec Electron et des données
  fictives.
