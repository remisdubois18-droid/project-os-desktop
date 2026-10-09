# REP-20261009-2130-C-PJ-INDISPONIBLE — Pièce jointe connue mais fichier absent : état visible à l'écran

## Constat (code de `5aac9c15`)

Les pièces jointes du produit sont celles des réunions (`meeting_attachments`, seule table `managedFiles`) ;
les documents ont déjà leur état « copie de travail absente » (`DocumentView`, `workingCopy === 'missing'`).
Pour une pièce jointe :

- **affichage / ouverture** : `SessionPanel.tsx` (`Attachments`) liste toutes les lignes et offre toujours
  « Ouvrir » (`shell.openPath`), même sans fichier — l'utilisateur ne l'apprend qu'en cliquant ;
- **lecture** : `MeetingsService.toAttachment` ne regarde jamais le disque ;
- **synchronisation** : seul le bilan dit « fichier(s) joint(s) introuvable(s) » (L4.7b) ou « en attente » ;
- **copie** : sauvegarde/restauration et état réduit portent le fichier s'il existe — une ligne peut revenir
  sans fichier ; **historique** : événements textuels, sans action d'ouverture (rien de trompeur) ;
- **invité** : le document invité porte `{id, fileName, size, sha256}` mais aucun écran ne le montre (traité
  avec l'écran des copies — hors de ce lot).

## Décision (coordination)

### Contrat (`core/contracts/api/meetings.ts`, ajout)

```ts
export type AttachmentFileState = 'available' | 'modified' | 'missing' | 'inaccessible';
export interface Attachment {
  // … champs actuels inchangés …
  /** État du fichier au chemin déclaré sur ce poste, relevé à chaque lecture — jamais stocké ni synchronisé. */
  file: {
    state: AttachmentFileState;
    /** Contenu présent au magasin de ce poste (`files/.contents`) : le fichier peut être rétabli sans réseau. */
    restorable: boolean;
    /** Motif lisible pour `inaccessible`, sinon `null`. */
    detail: string | null;
  };
}
```

Nouvelle méthode `'meetings.restoreAttachmentFile': z.strictObject({ id: idSchema })` → `Attachment` ;
catalogue des capacités : `w('Rétablir le fichier d’une pièce jointe', 'meetings', entity())`.

### Relevé de l'état (`MeetingsService.toAttachment`)

`lstatSync` du chemin déclaré, **sans suivre de lien** :
`ENOENT`/`ENOTDIR` → `missing` ; autre erreur → `inaccessible` (« accès refusé ou fichier verrouillé (CODE) ») ;
lien symbolique → `inaccessible` (« lien : jamais ouvert par Project OS ») ; autre chose qu'un fichier
ordinaire → `inaccessible` (« n'est pas un fichier ordinaire ») ; taille différente de la ligne → `modified` ;
sinon `available`. `restorable` = présence au magasin (`files.has(ref)`, erreur → `false`). Le document
invité garde **exactement** ses champs (`guestAttachmentSchema` inchangé).

### Rétablissement (`meetings.restoreAttachmentFile`)

Seulement si `state === 'missing'` et `restorable` : `files.materialize(ref, relativePath)` (gardes du magasin
inchangées), puis l'`Attachment` relu. Sinon `CONFLICT` au message exact :
- fichier présent : « Le fichier de cette pièce jointe est présent : rien à rétablir. » ;
- contenu absent du magasin : « Le contenu de cette pièce jointe n’est pas sur ce poste : il ne peut pas être
  rétabli ici. » ;
- `inaccessible` : « Un élément occupe le chemin de cette pièce jointe : rétablissement impossible sans
  l’écraser. ».
Aucune écriture en base, donc **aucune opération synchronisée** ; ouvert quel que soit le statut du projet
(réparation locale) ; contrôle d'accès du catalogue en mode équipe.

### Écran (`SessionPanel.tsx`, `Attachments`)

Par ligne, attribut `data-file-state` et :

| État | Marque | Texte | Actions |
|---|---|---|---|
| `available` | — | (inchangé) | Ouvrir, Retirer |
| `modified` | badge avertissement « Modifié sur ce poste » | « Le fichier a été modifié depuis son ajout ; les autres postes gardent la version jointe. » | Ouvrir, Retirer |
| `missing` + `restorable` | badge danger « Fichier indisponible » | « Fichier supprimé du dossier de l’espace ; son contenu est conservé par Project OS. » | **Rétablir le fichier**, Retirer ; Ouvrir désactivé |
| `missing`, non rétablissable, point configuré¹ | badge danger « Fichier indisponible » | « Pas encore reçu sur ce poste : il sera récupéré à la prochaine synchronisation. » | Retirer ; Ouvrir désactivé |
| `missing`, non rétablissable, sans point | badge danger « Fichier indisponible » | « Fichier introuvable : il a été supprimé du dossier de l’espace et son contenu n’est plus sur ce poste. » | Retirer ; Ouvrir désactivé |
| `inaccessible` | badge danger « Fichier inaccessible » | « Fichier inaccessible : {detail}. » | Réessayer (relecture), Retirer ; Ouvrir désactivé |

¹ `sync.status` : `available && point !== null && node.state === 'registered'` (appelé seulement si une ligne
est dans ce cas ; erreur de l'appel → texte « sans point »). « Retirer » reste soumis à `editable.content`.
« Ouvrir » désactivé porte `title` et `aria-disabled` explicites — jamais un bouton actif sans fichier. Titre de
la section : « Pièces jointes (N) » ou « Pièces jointes (N, dont K indisponible(s)) » (indisponible = `missing`
ou `inaccessible`). Le bilan de synchronisation garde son message.

## Fichiers attribués

`src/core/contracts/api/meetings.ts` (ajout), `src/core/access/catalog.ts` (une entrée),
`src/backend/modules/meetings/service.ts`, `src/backend/modules/meetings/index.ts`,
`src/renderer/features/meetings/SessionPanel.tsx`, `src/renderer/features/meetings/meetings.css`,
`tests/**`, fiche du chantier C (entrée datée). Rien d'autre.

## Essais attendus

Intégration : `available` ; supprimé à la main (`missing` + rétablissable) puis rétabli ; jamais reçu (ligne
rejouée sans contenu au magasin : `missing`, non rétablissable) ; contenu ET fichier absents ; dossier au chemin
déclaré (`inaccessible`) ; lien symbolique au chemin (si la plateforme le permet, sinon ignoré avec motif) ;
taille modifiée (`modified`, jamais rétabli par-dessus) ; plusieurs pièces dont certaines manquent ;
`restoreAttachmentFile` : refus exacts, aucune opération captée, compte sans droit refusé en mode équipe ;
historique : l'événement « Pièce jointe ajoutée » existe alors que le fichier manque ; document invité inchangé.
E2E : réunion à deux pièces jointes, un fichier supprimé sur le disque → badge, « Ouvrir » désactivé pour
celle-là seulement, « Rétablir le fichier » → disponible. Régressions : `meetings*`, `access` (nombre de
méthodes du catalogue), `collaboration-l7-preuve`, `sync-fichiers-*`.
