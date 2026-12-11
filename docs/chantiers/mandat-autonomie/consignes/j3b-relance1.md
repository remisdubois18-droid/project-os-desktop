# Relance 1 de la tranche j3b (moment C de la vague 4)

**Relecture.** La coordination a fait une relecture indépendante, en lecture seule, de la tête
`f53d6ca978472f31a3a8bdb4155659bdf4b15b76`. Verdict : « prête avec corrections ».

**Assemblage vérifié par la coordination.** Ta branche, fusionnée avec doc-g et j2b, n'a aucun conflit. Sur cet
assemblage, tout est vert :
- typecheck ;
- essais de la tranche et voisins : 1 212 ;
- e2e : 15 sur 15.

**Règles.** Tu restes sur ta branche `claude/mandat-j3b`, avec les mêmes fichiers attribués et les mêmes règles
(`consignes/COMMUN.md`).

## À corriger (bloquant)

**B1. Clôture : le message dit « rien ne manque » alors que la clôture serait refusée.**

- Où :
  - `src/renderer/features/projects/ClosurePanel.tsx`, environ l. 195-206 : la cible ne transmet que `checks: o.checks` ;
  - `src/core/communications/decision-request.ts`, environ l. 111 : le message écrit alors « Aucun prérequis non rempli
    à ce jour. ».
- Cause : l'achèvement des étapes n'est pas dans `checks`. C'est le champ `phasesComplete` du noyau :
  - `canClose` l'exige (`phases.ts`, environ l. 1046) ;
  - `close()` refuse avec « Toutes les étapes doivent avoir passé leur jalon. ».
- Correction :
  - Quand `!o.phasesComplete`, ajoute une ligne de manque au message. Par exemple un champ facultatif
    `extraMissing?: string[]`, lu par `missingTexts`, comme `missingPoints` pour la sortie d'étape.
  - Reprends la phrase du noyau ou `PHASES_FIRST_NOTE`, sans la récrire (CH-12).
  - Ajoute un essai unit-web et une mutation.

## À corriger aussi (défauts de la tranche, non bloquants)

1. **Fenêtre de clôture montée deux fois (N2).**
   - Au clic, `expected.loading` vaut encore `false`. La fenêtre se monte avec `views` vide, se démonte, puis se
     remonte. Un avis `data.changed` du projet la démonte aussi : le format choisi et l'erreur affichée sont perdus.
   - Décide l'affichage d'après la présence d'une donnée de la requête ouverte, et non d'après `loading`.
   - Un avis du projet ne doit pas faire perdre le format choisi.
2. **Même porteur que « Documents à fournir » (N3, CH-12).**
   - `DecisionRequestDialog.tsx`, environ l. 86, lit les statuts sans les faits des pièces. Il prend donc le premier
     porteur « fait », alors que l'écran prend `providedIds[0] ?? openCarrierIds[0]` avec les faits.
   - Exemple : PV-1 validé en V1 sans visa, PV-4 validé en V2 avec visa. Le message cite PV-1 en version 1.
   - Pour corriger :
     - n'écris pas de seconde règle ;
     - si `ExpectedDocuments.tsx` ou `obligations.ts` (tenus par j2b) exportent déjà ce qu'il faut, réutilise-le ;
     - sinon, décris le passage exact dans ta note (fonction à exporter, signature), et la coordination le fera à
       l'intégration ;
     - en attendant, quand le document exige une pièce, une version ou des visas, ne cite pas de porteur choisi sans
       les faits ; dis seulement la référence du document attendu.
   - Corrige aussi le titre de l'essai unit-web « le même que l'écran ».
3. **Phrase écrite deux fois (N5).** « Points obligatoires à décider avant le passage : … » figure dans
   `PhasesTab.tsx`, environ l. 561, et dans `DecisionRequestDialog.tsx`, environ l. 58. Garde une seule source.
4. **Nom du bouton d'export (N6).**
   - Le vrai bouton s'appelle `Exporter une copie (<extension>)…` et n'existe que pour une version intacte.
   - Cite l'extension de la version à transmettre.
   - S'il n'y a pas de version intacte, ne cite pas le bouton.
   - Mets le guide 15 à jour.
5. **Aperçu fidèle au texte copié (N7).** N'affiche la ligne « Objet : … » que pour le format mail, comme
   `CommunicationsTab`.
6. **Document illisible et panne (N9).**
   - Le guide 15 (environ l. 78, « jamais cité ») est trop absolu. Dis exactement ce qui est caché : la référence et
     la version.
   - Une panne de `documents.get` ne doit pas être présentée comme « pas lisible avec vos droits ». Distingue le refus
     et la panne.
7. **Signature « à compléter » (N10).** Montre `rendered.missing` comme `CommunicationsTab` (« À compléter dans le
   texte copié »).
8. **Lectures (N1).**
   - La coordination confirme :
     - `phases.overview`, `access.status` et `profile.get` sont des lectures permises ;
     - la consigne « aucun appel `phases.*` » visait les écritures.
   - Étends l'essai « aucune écriture » à `ClosurePanel.tsx`, à `PhasesTab.tsx` et au crochet de la personne courante.
   - Fais dire au titre de l'essai ce qu'il prouve.
9. **Note (N4).** Les sections « à rédiger » de j2b ne viennent que de l'écran, pas des prérequis du noyau. Le message
   ne les reprendra donc pas. Corrige la section « Limites » de ta note.
10. **Nom exporté (N11, facultatif).** `neutralize`, exporté par la barrière `communications`, a un nom trop
    générique. Renomme-le, par exemple `neutralizeBraces`, si cela ne touche que tes fichiers.

Le point N8 (document dont la sorte a perdu le trait « document ») reste une limite à écrire, sans code.

## Fin

1. Rejoue :
   - tes essais et les voisins de ta consigne ;
   - `npm run typecheck`, `npm run lint:boundaries` et `npm run lint:overlaps` ;
   - ton e2e. Ajoute si possible le parcours de clôture : étape non passée, message qui le dit.
2. Mets ta note à jour (section « Relance 1 » : commandes, résultats chiffrés, commits).
3. Pousse ta branche.
4. Termine par un message court : branche, hash complet de la tête, statut, et ce qui reste ouvert.
