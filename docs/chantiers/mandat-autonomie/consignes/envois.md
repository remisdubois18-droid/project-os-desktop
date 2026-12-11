# Consigne de la tranche envois (mandat D-288, envois de la réunion et relais SMTP d'envoi seul, vague 10)

Lis d'abord `docs/chantiers/mandat-autonomie/consignes/COMMUN.md` (§ 6 compris).

- Note : `livraisons/envois.md`. Taille : M (deux étapes, un commit chacune). Registre : CH-383.
- Cadrage : `cadrage/v8-inventaire-lots2.md` (V8-envois, V8-smtp-seul). Cette consigne prévaut.
- Décision : **D-306** (Q7 : « tous » ; relais SMTP avec invitation .ics, puis Microsoft 365, puis Exchange sur site, chacun prouvé avec son
  serveur ou compte de recette). Cette tranche fait la voie SMTP avec des **serveurs simulés** ; la qualification réelle reste Q12.

**Tranches parallèles (vague 10).** x-t-essais (CH-379), s06-versions (CH-380), doc-h2 (CH-381), rd-0e (CH-382), envois (CH-383),
b3-notes (CH-384) : fichiers deux à deux disjoints, sauf `documents/service.ts` partagé par fonctions nommées entre s06-versions et
doc-h2. Ne touche à aucun fichier attribué à une autre tranche (`docs/chantiers/MANDAT-AUTONOMIE.md`, « Vague 10 »). Rappel du
propriétaire (2026-12-10) : Project OS est un logiciel local pour le chef de projet seul, sans serveur ; « backend » désigne la partie
locale de l'application (`src/backend`).

## 1. Gestes et critères

1. **Envois de la réunion (L2bis-E7 ; E5 sans donnée personnelle nouvelle).** Dans la réunion, Claire voit tous ses envois (messagerie du
   projet et Outlook) : destinataires, issue, version du compte rendu envoyée ; elle reprend d'un clic les destinataires d'un envoi précédent.
2. **Relais SMTP d'envoi seul (L2bis-A7).** Claire relie une messagerie d'envoi seul (relais de l'organisation, sans boîte IMAP), même si le
   serveur n'offre que `AUTH LOGIN` ; refus nommés (certificat, authentification, relais refusé).

## 2. Fichiers attribués

- `src/core/contracts/api/connectors.ts` (ajout seul : `MailSendTrace.meetingId`, réglage « envoi seul » ; seule tranche).
- `src/backend/modules/connectors/mail-service.ts`, `mail-wire.ts`, `migrations.ts` (ajout seul au besoin).
- `src/renderer/features/mailsend/MinutesMailPanel.tsx`, `src/renderer/features/connectors/microsoft/MicrosoftMeetingPanel.tsx`,
  `src/renderer/features/connectors/MailPanel.tsx`, `ConnectionForm.tsx`, `src/renderer/components/send-by-mail/`, `src/core/connectors/send-choice.ts`.
- `src/renderer/features/meetings/MeetingView.tsx` : insertion d'un bloc « Envois » seulement.
- `docs/guide/12-connecteurs-assistants.md` ; phrases du guide 15 dans ta note. Essais neufs `mandat-envois*`.

## 3. Règles

- CTRL-5 avec CF-FINALISATION (contrat `connectors.ts`) : vérifie le registre.
- Aucun mot de passe en clair dans la base ni le journal ; aucune adresse nouvelle stockée sur la fiche d'une personne.

## 4. Recette

Intégration avec un serveur SMTP simulé (`AUTH LOGIN` seul, `AUTH PLAIN`, refus, coupure), unitaire du choix d'envoi, e2e : envoyer le CR,
lire l'envoi dans la réunion, reprendre ses destinataires. Voisins : `mail*`, `cf-*`, `connectors*`, `send-by-mail*`, `minutes*`.

## Fin

1. Rejoue la recette, puis `npm run typecheck`, `npm run lint:boundaries`, `npm run lint:overlaps`. Le conteneur a peu de mémoire :
   lance les essais par petits groupes, les e2e l'un après l'autre.
2. Fais relire ton diff par un agent en lecture seule (COMMUN § 3.6).
3. Écris ta note (COMMUN § 5), pousse ta branche, écris le message de fin dans ton fil (COMMUN § 6).
