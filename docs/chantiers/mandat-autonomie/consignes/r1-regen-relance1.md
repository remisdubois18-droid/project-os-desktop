# Relance 1 de la tranche r1-regen (moment C)

La coordination a relu ta branche (`4e415ef76`) de façon indépendante, en lecture seule. Verdict : « prête avec corrections ». Deux
constats sont bloquants.

**Points vérifiés et conformes :**
- **Fusion.** Section reprise, correction gardée, diff3 sans recouvrement, conflit, section nouvelle, section disparue, ordre ; la
  section « Sondages » reste hors fusion.
- **Conflit.** `CONFLICT` sans écriture, tous les conflits rendus.
- **Révision lue.** `expectedRev`.
- **Rejeu.** Le texte transporté est posé tel quel ; une opération ancienne se rejoue comme avant.
- **Brouillon ancien sans base.** Comportement d'avant.
- **Migration.** Ajout seul, empreinte recalculée identique.
- **Paramètres réservés au service.** Refusés hors rejeu.
- **Écran.** Bouton grisé avec la raison, dialogue au clavier, focus rendu.
- **Périmètre.** `MinutesPanel.tsx` : `DraftEditor` seulement.
- **Contrat.** Ajouts seuls.
- **Règles et essais.** Conformes ; les chiffres et les hashs de la note concordent.

**`src/backend/modules/meetings/index.ts:111`.** La ligne que tu as modifiée (`generateMinutes(p.meetingId, p)`, commit `a9a0dbc7`) est
juste et indispensable. La coordination l'accepte et l'inscrit à ton attribution (CH-346). Garde-la.

Tu restes sur `claude/mandat-r1-regen`, avec les mêmes règles (`consignes/COMMUN.md`). Ne fusionne pas la branche du mandat dans la
tienne.

## Bloquants

**B1. Réutiliser la règle de fusion, ne pas la recopier (CH-12, MA48-9).**
- **Constat :** `mergeRegeneratedSections` (`merge.ts`, environ l. 132-149) réécrit l'arbre de décision de `mergeMinutesSections`
  (l. 59-73) au lieu de l'appeler.
- **Pourquoi c'est bloquant :** un futur réglage de la fusion changerait l'enregistrement sans changer la régénération.
- **Correction, dans la boucle sur « leur » :**
  - section sans base (`b === undefined`) : `m === t` donne « leur », sinon conflit. C'est la seule règle propre à la régénération ;
  - sinon, appelle `mergeMinutesSections([{ key, body: b }], [{ key, body: m }], [{ key, body: t.body }])`. `text` donne le texte
    retenu ; `conflict` ajoute un conflit.
- **Essais :** les essais unitaires restent valables. Ajoute une mutation qui touche `mergeMinutesSections` et fait rougir la
  régénération.

**B2. Ne pas perdre la marque du texte parlé.**
- **Constat :** `drafted_spoken` est écrit d'après la seule nouvelle génération (`service.ts`, environ l. 1616-1624). Or deux protections
  s'appuient sur cette marque :
  - le fichier du projet (`projectfile/select.ts`, environ l. 295-303, `draftCarriesSpoken`) ;
  - la copie d'un invité (`service.ts`, environ l. 1986-1989, `draftWithheldFromGuest`).
- **Scénario :**
  1. Mode transcription : le brouillon contient le texte parlé.
  2. Claire corrige ce texte et enregistre.
  3. Elle passe en mode « notes » et régénère.
  4. Un conflit apparaît ; elle choisit « Garder ma correction ».
  5. La section garde le texte parlé, mais `drafted_spoken` passe à 0. Le fichier du projet emporte alors ce brouillon.
- **À vérifier aussi :** le même chemin après le passage en espace d'équipe, où le mode est forcé à « notes ».
- **Correction :** écris `drafted_spoken` **après** la fusion. Garde 1 si l'ancienne valeur était 1 et que le résultat reprend du texte
  de « mien » (section gardée, fusionnée, ou résolue par `mine` ou `text`). En cas de doute, garde 1 : c'est le choix prudent.
- **Essais :** un cas d'intégration (fichier du projet et copie d'un invité sans le texte parlé gardé) et la mutation qui le fait rougir.

## Non-bloquants à corriger

1. **Bornes du transport tenues à l'origine** (`meetings.ts`, environ l. 545-546 : 200 000 caractères par section, 60 sections).
   - **Scénario :** des notes de point très longues donnent une génération qui réussit, mais une opération captée refusée au rejeu
     (« Paramètres invalides »).
   - **Correction :** refuse clairement à l'origine, avec la même borne. Ajoute un cas d'essai.
2. **Corrections retrouvées non rétablies** (`MinutesPanel.tsx`, bandeau environ l. 144-157 ; `clearLocalCopy` environ l. 111). Tant
   que le bandeau « corrections retrouvées » est là, « Régénérer » est grisé, avec la même raison que pour les corrections non
   enregistrées.
3. **Changements visibles à écrire** dans ta note et dans les phrases du guide 09 :
   - un résumé par une IA, entré dans le brouillon, est maintenant gardé à la régénération (avant : vidé) ;
   - une correction faite en séance est gardée (`meetings.spec.ts`, environ l. 207-211) ;
   - la capture `c05` du guide change : dis-le dans ta note.
4. **Essais plus précis.**
   - « projet clôturé » : vise le code exact (`IMMUTABLE`) ; ajoute « réunion annulée ».
   - e2e : un parcours au clavier seul (Tab jusqu'à « Appliquer », puis Entrée).
5. **Journal du rejeu « effet déjà tenu »** (`service.ts`, environ l. 1764-1767). Il écrit « Brouillon du compte rendu généré » sans les
   nombres, alors que l'origine écrit « Brouillon régénéré : … ». Transporte les nombres du bilan, ou écris la limite dans ta note.
6. **Forme.**
   - Un seul import de `../../components/ui` dans `MinutesPanel.tsx`.
   - Retire le commentaire orphelin (`service.ts`, environ l. 190-193).
   - Le Journal omet les zéros, comme l'écran : pas de « 0 correction gardée ».
7. **Note.**
   - Ajoute à la ligne proposée pour `docs/CONTRACTS.md` le champ `regenerationBase`.
   - Pour le texte de `profiles.ts:446`, ajoute « brouillon ancien sans base : tout est remplacé ».
   - Écris comme choix à confirmer : « Garder » redemandé à chaque régénération ; résolution périmée → `CONFLICT` ; rejeu d'une première
     génération sur un poste qui a déjà un brouillon → `CONFLICT`.
   - Liste les essais qui appellent `generateMinutes` et que tu n'as pas rejoués, puis rejoue-les : `collaboration-l7-preuve`,
     `scr-a2b`, `scr-a3`, `scr-a4`, `scr-a5`, `scr-a5b`, `scr-a6`, `scr-p-pack`, `scr-s1-saisie`, `acces-canaux-reunion`,
     `bao9-piece-smtp`, `conn-m365-piece`, `cf-courriel-suites-piece`, `coord-d267-docx-date`.

## Fin

1. Rejoue, avec l'historique complet :
   - tes essais et ceux du point 7 ;
   - les e2e `meetings`, `scr-seance-compte-rendu`, `cr-modele-export` et `communications` ;
   - les suites `tests/unit/`, `tests/unit-web/` et `tests/integration/`.
2. Lance `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps`.
3. Ajoute à ta note une section « Relance 1 » (B1, B2, puis 1 à 7), avec les commandes et les résultats chiffrés.
4. Pousse ta branche. Termine par un message court : hash complet de la tête et statut.
