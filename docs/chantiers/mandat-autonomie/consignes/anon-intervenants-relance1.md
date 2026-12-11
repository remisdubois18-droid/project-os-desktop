# Relance 1 de la tranche anon-intervenants (moment C, CH-360)

Consigne de la coordination, après la relecture indépendante de ta branche `claude/mandat-anon-intervenants` (tête `fae3cf260`).
Verdict : **prête avec corrections**, aucun point bloquant. Le code suit la consigne et CH-12 : la boucle existante relève l'intervenant
(`anonymize.ts:787-801`), le remplacement général le remplace partout ; un intervenant vide ne crée rien ; aucun double pseudonyme.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/anon-intervenants.md`. Commence
par fusionner `origin/claude/mandat-autonomie-cp` dans ta branche (fusion, jamais de réécriture). Un commit par point au moins. Rejoue
ce que chaque point touche, puis la fin du § 5 de ta consigne.

## R1. Un libellé n'est pas un nom

Un VTT `<v 1>` ou `<v A>` ferait remplacer « 1 » ou « A » partout (« 1. Accueil » → « Personne N. Accueil ») ; un libellé générique
(« Salle », « Hôte », « Intervenant 1 », « Speaker 1 ») serait remplacé dans tout le document.
- Passe l'intervenant par la garde déjà écrite pour un nom rangé en JSON (`loggedName`, `anonymize.ts:839-844` : mot gardé, nombre,
  date), déclarée avant la boucle : même règle, pas une seconde.
- Écarte aussi un libellé de moins de deux lettres et les libellés génériques des outils de réunion (liste nommée, en français et en
  anglais, avec ou sans numéro) ; dis la règle dans la note.
- Essais : `<v 1>`, `<v A>`, « Salle », « Speaker 2 » → rien de relevé, texte intact ; « Paul Durand » → remplacé. Mutation.

## R2. Fuite restante après la conservation des transcriptions

La conservation (`recordings/service.ts:487`, à la main ou à l'ouverture) vide `segments` : « Paul Durand » n'est plus relevé et sort en
clair dans `meeting_minutes.sections`, `meeting_minutes_drafts.sections` et `generated_sections`. Ce n'est pas une régression.
- Regarde si le brouillon ou la version publiée gardent une forme structurée de l'intervenant (champ JSON des sections du texte
  parlé, r2-seance) : si oui, ajoute cette clé à `PERSON_NAME_JSON_COLUMNS` (même boucle), avec un essai « transcription conservée puis
  export » ; lire les « Nom : » du texte libre serait une seconde règle (interdit).
- Sinon, écris la limite dans la note et propose le passage exact (fichier, forme) pour la coordination.

## R3. Note

- Phrase pour le guide 02 (export anonymisé) : les intervenants d'une transcription sont remplacés comme les autres noms, partout ; les
  libellés génériques ne le sont pas (R1) ; limite R2.
- `sav-anon-inventaire` sur la base : donne le vrai décompte (la relecture attend 4 rouges et 3 verts : `treated()` l. 470 et
  `Object.entries` l. 540 échouent sur la base) ou dis quelle version a été jouée.
- En-tête d'`anonymize.ts` (« Périmètre ») : cite les intervenants.

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
