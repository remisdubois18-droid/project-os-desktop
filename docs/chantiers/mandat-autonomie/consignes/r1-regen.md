# Consigne de la tranche r1-regen (mandat D-288, réunion à distance, vague 6)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` : historique complet, feuilles de style, méthode.

- Branche : `claude/mandat-r1-regen`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/r1-regen.md`.
- Taille : M.
- Passage au registre : CH-346.
- Cadrage : coordination, en lecture seule, sur `3a8b4169a`. Les numéros de ligne ci-dessous ont été lus sur cette révision :
  revérifie-les.

**Décisions du propriétaire à respecter** (texte dans `docs/DECISIONS.md` et dans le mandat) :
- **D-288, point 3** : « Protéger les corrections manuelles en cas de transcription tardive ou de relance. » Événement de recette
  du mandat : « Le travail de rédaction reprend sans écraser les corrections. »
- **D-288, point 4** (contexte) : un brouillon refait après une coupure de la collecte ne perd pas ce que la personne a écrit.
- **D-289 Q4** : la V1 est un poste Windows pour le chef de projet seul, sans serveur ni comptes. Le rejeu entre postes reste
  possible : ne le casse pas.
- Règle MA48-9 (fusion à trois points du brouillon, `src/core/meetings/merge.ts:46-76`) : réutilisée, jamais réécrite.

**Tranches parallèles.** r1-sources (CH-345) et r1-public (CH-347) avancent en même temps, sur des fichiers disjoints. Ne touche
pas à `src/core/contracts/api/recordings.ts`, `src/backend/modules/recordings/**`, `src/core/recordings/**`,
`src/renderer/features/recordings/**`, `src/main/public-screen.ts`, `src/renderer/public.tsx`,
`src/renderer/features/meetings/SessionConsole.tsx`, `SessionPanel.tsx`. Tu es la seule tranche qui modifie
`src/core/contracts/api/meetings.ts`. Le guide 09 est à r1-sources : écris tes phrases dans ta note.

**Lectures de la coordination, retenues comme choix prudents et réversibles.** Écris-les dans ta note comme « à confirmer ».
- **Conflit.** Rien n'est écrit. La personne tranche section par section. Aucun choix silencieux.
- **Section corrigée que la nouvelle génération ne produit plus** : conflit, avec « Garder » ou « Retirer ».
- **Section nouvelle** : ajoutée.
- **Section « Sondages »** : règle d'aujourd'hui, inchangée (`src/backend/modules/meetings/service.ts:1571-1572`).
- **Corrections non enregistrées à l'écran** : « Régénérer » demande d'abord de les enregistrer.
- **Brouillon ancien, sans base gardée** : comportement d'aujourd'hui (tout est remplacé), avec l'avertissement d'aujourd'hui.
- **Rejeu** : le texte retenu et la nouvelle base sont posés tels que l'opération les transporte ; jamais une nouvelle fusion. Une
  opération ancienne, sans ces paramètres, se rejoue comme aujourd'hui.

## 1. Titre, geste du chef de projet, lignes couvertes

**Titre.** « Régénérer le brouillon du compte rendu sans perdre les corrections ».

**Geste.**
- Dans le brouillon, au point « Recette métier », Claire a corrigé « Déploiement lundi » en « Déploiement jeudi ». Elle a
  enregistré.
- Elle ajoute ensuite une note au point « Planning », puis clique « Régénérer à partir de la réunion ».
- Sa correction reste ; la note arrive. Un message dit « 1 correction gardée, 1 section reprise de la réunion ».
- Autre cas : Marie Martin a changé la même phrase dans les notes du point. Project OS montre les deux textes de cette section.
  Claire choisit « Garder ma correction », « Prendre le nouveau texte », ou écrit le texte, puis confirme.

**Lignes couvertes.** RD-3g. UC-32.

## 2. Fichiers attribués

- `src/core/contracts/api/meetings.ts` (ajout seul).
- `src/backend/modules/meetings/service.ts` : `generateMinutes` (l. 1545-1603) et ses aides seulement.
- `src/backend/modules/meetings/migrations.ts` (une migration ajoutée, après `meetings.0005`, l. 139-166).
- `src/core/meetings/merge.ts` (une fonction ajoutée ; `mergeMinutesSections`, l. 46-76, inchangée).
- `src/renderer/features/meetings/MinutesPanel.tsx` : **`DraftEditor` seulement (l. 38-180)**. La partie export avec modèle
  (l. 182-330) reste à CR-MODELE, en pause. La coordination inscrit ce transfert limité.
- `src/renderer/features/meetings/MinutesRegenerateConflicts.tsx` (neuf).
- `src/renderer/features/meetings/r1-regen.css` (neuve, seulement si une règle de style est nécessaire : garde UI-SOMBRE).
- Essais neufs : `tests/unit/mandat-r1-regen.test.ts`, `tests/integration/mandat-r1-regen.test.ts`,
  `tests/unit-web/mandat-r1-regen-ecrans.test.ts`, `tests/e2e/mandat-r1-regen.spec.ts`.
- Note : `docs/chantiers/mandat-autonomie/livraisons/r1-regen.md`.

## 3. Fichiers en lecture seule et passages à demander

**Lecture seule.**
- `src/core/meetings/minutes.ts` (`buildMinutes`), `fingerprint.ts`, `spoken.ts` : appelés tels quels.
- `saveMinutesDraft` (`service.ts:1617-1733`) : modèle du transport. Le service écrit `mergedSections` dans les paramètres avant
  la capture (l. 1707) ; le rejeu le pose tel quel (l. 1652-1666). Ne change pas cette méthode.
- Mémoire de session des bases (`service.ts:1266-1285`) : elle reste pour `saveMinutesDraft`.
- `generateMinutesOnClosure` (l. 1528-1543) : inchangé. Il ne génère que s'il n'y a ni brouillon ni version.
- `src/backend/modules/meetings/index.ts` (table répliquée `meeting_minutes_drafts`, l. 154) et `spoken.ts` : inchangés.
- `MinutesPanel.tsx`, l. 182-330 (export avec modèle) : CR-MODELE.
- `src/core/access/**`, `src/backend/modules/sync/**` : passages seulement.

**Passages à demander**, avec la valeur exacte dans ta note :
- `src/core/access/profiles.ts:446` : le texte de `meetings.generateMinutes` dit « le texte d'avant n'est gardé qu'en mémoire de
  session ». Il devient faux. Écris le texte exact.
- `src/backend/modules/sync/recovery-fields.ts:154` (`'meetings.generateMinutes': none()`) : dis s'il reste juste.
- Si tu ajoutes une méthode (déconseillé, voir 4.3) : lignes de `catalog.ts`, `domains.ts`, `profiles.ts`, `recovery-fields.ts`,
  et totaux `tests/unit/equipe-droits-*`, avec les nombres. Tu ne touches pas ces fichiers.
- `tests/unit/migrations-frozen.test.ts` : empreintes de ta migration (`INTEGRATED`, `INTEGRATED_SOURCES`).
- `tests/integration/sav-anon-inventaire.test.ts` et `src/backend/modules/backup/anonymize.ts` : classement de la colonne neuve
  (texte libre, comme `sections`).
- `tests/unit/f1a-classement-tables.test.ts` : aucun changement attendu (pas de table neuve) ; dis-le.
- `docs/CONTRACTS.md` § 8 : la ligne proposée.
- **Phrases du guide pour la coordination** : `docs/guide/09-reunions-enregistrements.md`, l. 150-151 (« les corrections faites à
  la main dans le brouillon sont alors remplacées ») et l. 186-188. Texte mot pour mot.
- Tout autre essai existant qui devient faux : n'y touche pas ; écris fichier, ligne, attente et raison.

## 4. Instructions d'implémentation

### 4.1 Ce qui existe (lu sur la base)

- La régénération remplace tout le brouillon, sauf la section « Sondages » (`service.ts:1545-1603`, écriture l. 1573-1595).
- La base d'une fusion n'est gardée qu'en mémoire, huit révisions (`service.ts:1266-1285`) : elle se perd à la fermeture.
- L'écran prévient : « Les corrections faites dans le brouillon seront remplacées » (`MinutesPanel.tsx:141`).
- `mergeMinutesSections` ne rend que le premier conflit (`merge.ts:59`, `72`).

### 4.2 Base durable

Migration `meetings.0006_minutes_generated_base`, ajout seul :

```sql
ALTER TABLE meeting_minutes_drafts ADD COLUMN generated_sections TEXT;  -- texte de la dernière génération ; NULL : brouillon ancien
```

- Écrite à chaque génération, dans la même transaction, avec le texte généré, avant toute correction.
- La table est répliquée (`index.ts:154`) : la valeur voyage avec l'opération (4.5).
- Modèle d'ajout de colonne : `meetings.0004_minutes_source_fingerprint` (`migrations.ts:128-138`).

### 4.3 Fusion de régénération (`merge.ts`, fonction ajoutée)

Par section (clé) : la base est `generated_sections`, « mien » est le brouillon courant, « leur » est la nouvelle génération.
- mien = base → leur (section reprise) ;
- leur = base → mien (correction gardée) ;
- mien = leur → ce texte ;
- les deux ont changé sans se recouvrir → fusion `node-diff3` ligne à ligne, même réglage que la l. 71 ;
- recouvrement → conflit ;
- section nouvelle dans leur → ajoutée ;
- section absente de leur : mien = base → retirée ; mien corrigé → conflit « Garder / Retirer ».

Elle rend **toutes** les sections et **tous** les conflits. L'ordre et les titres sont ceux de « leur », puis les sections
gardées. La section `_sondages` n'entre pas dans la fusion.

### 4.4 Contrat et service (ajout seul, aucune méthode nouvelle)

`meetings.generateMinutes` (`meetings.ts:500`) reçoit, facultatifs :
- `expectedRev` : la révision du brouillon lue par l'écran ;
- `resolutions` : `{ key, choice: 'mine' | 'theirs' | 'remove' | 'text', body? }[]` ;
- `mergedSections` et `generatedSections` : écrits par le service seulement. À l'origine, venus de l'appelant : refus.

Comportement :
- Brouillon existant avec base : fusion.
- Conflit sans résolution : `CONFLICT`, rien n'est écrit. `details.sections` liste chaque conflit `{ key, title, mine, theirs,
  base }` ; `details.rev` donne la révision.
- `expectedRev` différente de la révision : `CONFLICT`, « Le brouillon a été modifié entre-temps. »
- Sans conflit, ou toutes résolues : écriture. Journal : action `minutes_generated` (elle existe), résumé « Brouillon régénéré :
  2 corrections gardées, 1 section reprise », nombres en donnée.
- Résultat : `MinutesDraft` (`meetings.ts:196-208`) avec, facultatif, `regeneration?: { kept: string[]; merged: string[];
  taken: string[]; added: string[]; removed: string[] }` (des clés).
- Sans base (brouillon ancien) : comportement d'aujourd'hui.
- Projet clôturé, réunion annulée : refus d'aujourd'hui (`assertContentWritable`).
- Empreinte de la source : comme aujourd'hui (la publication reste refusée tant que les données ont changé).

### 4.5 Rejeu

Comme `saveMinutesDraft` :
- avant la capture, le service écrit dans les paramètres le texte retenu et la nouvelle base ;
- au rejeu, il les pose tels quels si la révision concorde ; sinon `CONFLICT` ;
- jamais une nouvelle fusion ni une nouvelle génération ;
- opération ancienne, sans ces paramètres : régénération comme aujourd'hui.

En V1, sur un poste seul, il n'y a pas de rejeu reçu. Un essai simulé le prouve quand même.

### 4.6 Écran (`DraftEditor` seulement)

- « Régénérer à partir de la réunion » est grisé, avec « Enregistrez d'abord vos corrections », quand des corrections ne sont pas
  enregistrées (`changed.length > 0`).
- La confirmation (aujourd'hui l. 140-147) dit, quand la base existe : « Vos corrections enregistrées seront gardées quand c'est
  possible. En cas de doute, Project OS vous demandera. » Sans base : le texte d'aujourd'hui.
- Conflit : `MinutesRegenerateConflicts.tsx`.
  - Une ligne par section en conflit, les deux textes côte à côte.
  - Trois choix : garder ma correction, prendre le nouveau texte, écrire le texte. « Retirer » pour une section absente.
  - « Appliquer » envoie `generateMinutes` avec `expectedRev` et `resolutions`. « Annuler » ne fait rien.
  - Clavier seul possible ; le focus revient au bouton d'origine.
- Après un succès : phrase d'état, par exemple « 2 corrections gardées, 1 section reprise de la réunion ».

## 5. Recette

**Essais rouges d'abord**, sur la base, avec les seuls fichiers d'essai neufs.

**Unitaire** `tests/unit/mandat-r1-regen.test.ts` : chaque cas du 4.3, un par un ; ordre des sections ; plusieurs conflits
rendus ensemble ; `_sondages` hors fusion.

**Intégration** `tests/integration/mandat-r1-regen.test.ts`, par les appels publics :
- correction enregistrée, note ajoutée, régénération : correction gardée, note reprise ;
- conflit : `CONFLICT`, rien n'est écrit (brouillon et révision identiques), liste complète ; puis résolutions : écriture ;
- `expectedRev` dépassée : `CONFLICT` ;
- fermeture puis réouverture de l'espace entre la correction et la régénération : la base est relue, la correction gardée ;
- brouillon ancien sans base : comportement d'aujourd'hui ;
- type de réunion changé (sections différentes) ; section « Sondages » gardée ;
- rejeu simulé de l'opération capturée (forme de `tests/integration/meetings-merge.test.ts`) : texte posé tel quel ; opération
  ancienne sans paramètres transportés : régénération comme avant ;
- paramètres transportés envoyés par l'appelant à l'origine : refus ;
- projet clôturé : refus.

**Écrans (unit-web)** `tests/unit-web/mandat-r1-regen-ecrans.test.ts` : bouton grisé avec des corrections non enregistrées ;
fenêtre de conflit (trois choix, « Retirer ») ; phrase de confirmation selon la base.

**e2e** `tests/e2e/mandat-r1-regen.spec.ts` :
- (a) Le geste du § 1 : correction gardée, note reprise.
- (b) Conflit : même phrase changée des deux côtés ; « Garder ma correction » ; puis publication de la version 1.
- (c) Panne et réouverture : fermer l'application après une correction enregistrée, rouvrir, régénérer : la correction est
  gardée.
- (d) « Annuler » dans la fenêtre de conflit : rien ne change.

**Mutations**, une à une : base non écrite à la génération ; base lue en mémoire seulement ; premier conflit seulement ; « mien =
base » traité comme une correction ; rejeu qui refusionne ; écriture malgré un conflit.

**Essais voisins à rejouer.**
- unit : `meetings-merge`, `minutes-*`, `c1-texte-parle`, `migrations-frozen` (rouge attendu : passage).
- unit-web : `minutes-motif`, `c1-compte-rendu-choix`.
- intégration : `meetings*`, `c1-*`, `sondages-reunion*`, `cr-modele-export`, `cr-modele-rendu`, `essai-saisie-seance`, `f1a-*`,
  `sav-anon-*`, `f3b-garde-inventaire`, `equipe-droits-g1a-sens-inchange`.
- e2e : les tiens, `scr-seance-compte-rendu`, `c1-compte-rendu-choix`, `sondages-reunion`, `meetings`, `bao9-compte-rendu-smtp`,
  `mandat-b4-dossier-seance`.

## 6. Contrat, migration, droit, taille

- **Contrat** `meetings.ts`, ajout seul : paramètres facultatifs de `meetings.generateMinutes` ; `MinutesDraft.regeneration?`.
- **Migration** : une, `meetings.0006_minutes_generated_base`, colonne ajoutée sur une table répliquée. Empreintes dans ta note.
- **Droit** : aucun. Aucune méthode nouvelle.
- **Taille : M.**

## Fin

1. Rejoue tout ce que demande le § 5, avec l'historique complet.
2. Lance `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps`.
3. Écris ta note : lignes couvertes, fichiers, commandes et résultats, choix à confirmer, passages, phrases du guide, limites.
4. Pousse ta branche.
5. Termine par un message court : branche, hash complet de la tête, statut.
