# Consigne de la tranche j3b (mandat D-288, vague 4)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md`. Branche `claude/mandat-j3b`, note
`docs/chantiers/mandat-autonomie/livraisons/j3b.md`. Taille : S à M. Cadrage de la coordination en lecture seule, sur
`ae768fef0`.

## Geste du chef de projet et décision du propriétaire

Décision D-290, Q19 : pas de suivi dans la V1, mais un message prêt à copier pour transmettre le document.

Claire doit demander à Marie Martin de décider du Go MEP. Elle clique sur « Préparer la demande de décision… », copie
le message et le colle dans sa messagerie.

Le message contient :
- le destinataire ;
- le jalon ;
- le document et la version à transmettre ;
- la preuve exigée ;
- ce qui manque.

Aucune écriture, aucun droit nouveau, aucun envoi automatique, aucune trace.

## Lignes couvertes

- EXT-A-5 : demande de décision envoyée par un message à copier, sans trace.
- La ressaisie « demande de décision copiée » du registre.
- S04-c, en partie.

## Fichiers attribués (et seulement ceux-ci)

**Noyau**
- `src/core/communications/decision-request.ts` (nouveau)
- `src/core/communications/index.ts`

**Écran**
- `src/renderer/features/projects/DecisionRequestDialog.tsx` (nouveau)
- `src/renderer/features/projects/PhasesTab.tsx`
- `src/renderer/features/projects/ClosurePanel.tsx`

**Guide**
- `docs/guide/15-communications.md`

**Essais nouveaux**
- `tests/unit/mandat-j3b-message.test.ts`
- `tests/unit-web/mandat-j3b-demande-decision.test.ts`
- `tests/e2e/mandat-j3b-demande-decision.spec.ts`

**Note**
- `docs/chantiers/mandat-autonomie/livraisons/j3b.md` (nouveau)

## Lus seulement (ne pas modifier)

**Communications**
- `src/core/communications/library.ts`, l. 49-64 et 414.
- `src/core/communications/render.ts`, l. 168-194.
- `src/core/communications/model.ts`, l. 13-21 et 50-72.

**Contrat et droits**
- Contrat `communications.ts`, l. 58-66.
- `catalog.ts:1233` : `communications.copy` est une lecture. Aucun droit nouveau.

**Tenus par j2b (importés seulement)**
- `src/renderer/features/projects/ExpectedDocuments.tsx` : importe `expectedDocumentRows`, `whereToProvide` et
  `evidenceWords`. j2b s'engage à ne pas changer leur signature.
- `src/core/domain/obligations.ts`.

**Autres lectures**
- `src/core/contracts/entities.ts`, l. 495-512, 538-561 et 579-591.
- `CommunicationsTab.tsx`, l. 265-267 : modèle de la copie.

**Guide 05**
- Tenu par j2b : ta phrase pour ce guide va dans ta note.

**Branche j2b**
- j2b ajoute à `ExpectedDocuments.tsx` un manque « visa avec réserves » et le nombre de sections « à rédiger ». Ta
  branche ne les voit pas avant l'intégration.
- Écris ton message pour qu'un manque nouveau du noyau s'affiche par son texte, sans liste fermée des genres.

## Consigne d'implémentation

### Le message (fonction pure)

`milestoneDecisionRequest` part du texte standard « Demande de décision » (`standardCommunication('decision')`) :
- l'objet est complété par le nom du jalon ;
- « Bonjour, » devient « Bonjour <décideur>, » ;
- le bloc `{{decisions_attendues}}` est remplacé par les lignes du jalon.

Rendu :
- le rendu passe par `renderCommunication`, avec les seules variables `projet`, `date` et `auteur` ;
- les textes saisis sont neutralisés : `{{` devient `{ {` ;
- aucun standard nouveau (les 17 restent) et aucune variable nouvelle.

### Contenu du message

- **Destinataire** : la personne du rôle décideur. Pour un jalon réservé, les délégataires prévus sont cités.
- **Jalon** : sortie d'étape, point ou clôture.
- **Documents contrôlés à ce jalon**, obtenus par `statusesAt` sur `expectedDocumentRows`. Pour chacun :
  - la référence du porteur ;
  - la version à transmettre : la version courante, lue par `documents.get` ;
  - la version validée, si elle diffère.
- **Preuve exigée** : `evidenceWords`.
- **Ce qui manque** : le texte des prérequis non remplis de `o.checks`, `p.checks` ou de la clôture, tel que le noyau le
  réduit déjà au compte.

### Écran

Le bouton « Préparer la demande de décision… » apparaît :
- sous le jalon (`PhasesTab.tsx`, l. 529-536) ;
- sur chaque point qui a un décideur (l. 506-524) ;
- à la clôture (`ClosurePanel.tsx`, l. 133-139).

Le décideur est `approval.role.person`, ou la personne du rôle décideur (l. 483-499 ; `decider` pour la clôture).

Choix prudent, cohérent avec D-289 Q3 (Go MEP strict : « Nommez le décideur ») : si personne n'est nommé, le bouton
est remplacé par la consigne « Nommez le décideur dans « Rôles du projet » ».

### Fenêtre

Elle montre :
- le destinataire, avec la mention que Project OS ne connaît que son nom : l'adresse se choisit dans la messagerie ;
- le choix du format, et l'aperçu de l'objet et du corps ;
- un bouton « Copier » (`communications.copy`) ;
- un lien « Ouvrir le document » et un rappel de l'export « Exporter une copie (.docx)… » pour joindre la version.

Le texte reste toujours sélectionnable.

### Lecture seule

Rien n'est écrit : aucun appel `phases.*`, `mailsend.*` ni `connectors.*`.

## Recette

### Unitaire

- Message complet : jalon réservé, délégataires, versions, manques.
- Sans décideur : aucun message.
- Neutralisation des `{{`.
- Un document illisible n'est jamais nommé.

### Unit-web

- Seuls `documents.get` et `communications.copy` sont appelés.
- Si la copie échoue, le texte reste affiché.

### E2e : le geste, sur le Go MEP strict de j3

Point de départ : `tests/e2e/mandat-j3-go-mep.spec.ts`.

1. Ouvrir le jalon et préparer la demande.
2. Le message nomme Marie Martin, le PV de recette en version 2, la preuve exigée et le manque « visa manquant sur la
   version 2 ».
3. « Copier » : le presse-papiers est relu.
4. Le Journal n'a aucune ligne de plus.
5. Rôle non nommé : le bouton est remplacé par la consigne.

### Pannes

- Presse-papiers indisponible.
- Version non lisible avec les droits du compte.

### Mutations

- Une écriture d'historique ajoutée.
- Le libellé du rôle mis à la place de la personne.
- Un document non lu inclus.
- La version courante remplacée par la version validée.

### Voisins à rejouer

- `mandat-j3-*`
- `mandat-l2-preuve-jalon`
- les essais de `communications`
- `phase-roles`
- `aud-5`
- `aud-7`

## Contrat et migration

- Aucun contrat, aucune migration, aucun droit nouveau.
- Les 17 textes standards sont inchangés.
