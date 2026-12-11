# Relance 1 de la tranche r3-avant (moment C, CH-358)

Consigne de la coordination, après la relecture indépendante de ta branche `claude/mandat-r3-avant` (tête `612b10b6a`).
Verdict : **prête avec corrections**, aucun point bloquant. Les règles centrales tiennent : un seul juge du lien (`safeRichLink`), refus
avant toute écriture, « Ouvrir le lien » confirmé par le processus principal, note privée dans une table propre au poste, jamais dans
`meetings.get`.

Travaille sur ta branche, dans ta session, avec les règles de `consignes/COMMUN.md` et de `consignes/r3-avant.md`. Commence par
fusionner `origin/claude/mandat-autonomie-cp` dans ta branche (fusion, jamais de réécriture). Un commit par point au moins. Rejoue ce
que chaque point touche, puis tout le § 5 de ta consigne, `npm run lint:boundaries` (conforme attendu) et tout `tests/unit-web/`.

**Extension d'attribution (CH-358)** : `src/renderer/features/recordings/index.tsx` (la seule entrée `meetingPreparationPanels`) ;
`src/renderer/features/recordings/MeetingPreparationChecks.tsx` (nouveau) ; `src/renderer/features/recordings/TranscriptionPanel.tsx`
(export de la règle de la raison « test du micro indisponible » et du droit `prepare`, sans changer leur comportement).

## R0. Frontière des modules d'interface (passage n° 1)

La coordination a choisi un point d'extension plutôt qu'une exception (le script n'a aucune exception pour l'interface) :
`FeatureModule.meetingPreparationPanels?: MeetingPanel[]` (`src/renderer/features/types.ts`) et `meetingPreparationPanels()`
(`src/renderer/features/registry.ts`), même contexte que les panneaux de la réunion (`MeetingPanelContext`).

**À faire.**
- `MeetingPreparationChecks.tsx` (module « recordings ») rend, dans « Avant la séance », ce qui vient de ce module : **Tester le micro**
  (`MicrophoneTest` tel quel), état du moteur (`EngineStatusView`, `engineView`), notice et accord prêts ou non (`meetingRecordingRead`).
  La raison « test du micro indisponible » et le droit `prepare` sont lus de la règle exportée de `TranscriptionPanel.tsx` (passage
  n° 8 : une seule règle des deux côtés).
- `recordings/index.tsx` déclare `meetingPreparationPanels: [{ key: 'recordings-preparation', order: 10, render: (ctx) => … }]`.
- `BeforeSession.tsx` rend `meetingPreparationPanels()` à la place des quatre imports ; le reste du bloc (modalité, lien, rôles, son
  d'essai, mode du compte rendu, Répéter) reste chez toi. Le bloc se lit toujours sans écrire.
- Essais unit-web et e2e repris (micro lancé dans le bloc, bouton « Démarrer l'enregistrement » indisponible puis rendu).

## R1. `setAccess` ne rend plus le détail complet

`setAccess` rend `this.get(...)` (`service.ts:767`) sans la réduction de l'espace d'équipe (`access/service.ts:1518-1525`). Fais-lui
rendre `{ modality, accessLink }` (l'écran n'emploie pas la réponse, `BeforeSession.tsx:175`) ; contrat en ajout seul ajusté. Classe G1
proposée dans ta note : `'other'`.

## R2. « Copier le lien » par le processus principal

`navigator.clipboard` (`BeforeSession.tsx:66-73`) est refusé au rendu (`main.ts:438-451`, `PromoteWizard.tsx:126`). Copie par le pont
existant du processus principal (`shell.copySecret`, qui efface la copie ensuite : convient à un lien qui porte un code), avec la phrase
qui le dit. e2e : lecture du presse-papiers par `app.evaluate` (modèle `mandat-l4-5-releve`).

## R3. Petites corrections

- Guide 09 (l. 93-101) : une note privée non enregistrée est perdue si l'application se ferme (aucune copie de secours) : dis-le dans
  le paragraphe des notes privées, en exception à la phrase générale.
- `MINUTES_MODE_WORDS` (`BeforeSession.tsx:62`) : importe `MODE_LABELS` de `MinutesMode.tsx:14` (CH-12).
- Son d'essai : borne de temps si `onended` n'arrive jamais (poste sans sortie son) ; contexte audio fermé (`BeforeSession.tsx:220-224`).
- Notes privées : lecture « fermée » de l'espace d'équipe (`service.ts:359-365`) au lieu de `isTeamSpace` « ouverte en cas d'erreur »
  (`spoken.ts:22-24`).
- Littéraux `2048` et `100_000` → `RICH_LINK_MAX` et une constante nommée de la borne des notes.
- Commentaire de `before-session.css` : préfixes réels.

## R4. Note de livraison et passages

- Hash complets de tous les commits ; « juste après sa création » à jour ; le commit d'étape 1 contient déjà `BeforeSession.tsx` : dis-le.
- Passage n° 3 complet, **recalculé après la fusion** : `TOTAL`, `read`, `rubrique reunions` (s2b et s2c-liste), s2c-relecture-2b,
  `MEETING_WRITES.size`, instantané de `domains.ts`, classes G1 de chaque méthode.
- Passage n° 4 : ajoute la limite `sync_ops.params` d'une opération déjà envoyée (espace synchronisé, hors V1).
- Passage n° 5 : **lecture de la coordination** : le lien d'accès est retiré du dossier exporté (s36a2, lu par des tiers) et de l'export
  anonymisé, gardé dans le fichier du projet (travail partagé). Rien à faire chez toi.
- Passage n° 6 : ajoute « Trois sortes » → « Quatre sortes » (`export.ts:44`) et la ligne du commentaire de `STATION_ONLY_TABLES`.
- Passages n° 1 et n° 8 : faits par R0.

Fin : note à jour, branche poussée, message court : branche, hash complet de la tête, statut.
