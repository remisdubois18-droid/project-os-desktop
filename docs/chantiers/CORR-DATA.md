# Correction DATA — Intégrité et récupération

- **Branche** : `codex/corrections-donnees`
- **UC** : UC-02, UC-03, UC-16, UC-27
- **État** : actif, moment A du 12 octobre 2026
- **Mission** : corriger ARCH-001, ARCH-002, ARCH-003, ARCH-004 du registre d’audit indépendant, demande explicite du propriétaire après audit.

## Fichiers attribués (seuls modifiables)

- `src/backend/workspace/session.ts`
- `src/backend/workspace/manager.ts`
- `src/backend/workspace/lock.ts`
- `src/backend/workspace/integrity.ts`
- `src/backend/util/json.ts`
- `src/backend/modules/core/items.ts`
- `tests/unit/workspace-lock.test.ts`
- `tests/integration/workspace-lock.test.ts`
- `tests/unit/audit-data*.test.ts`
- `tests/integration/audit-data*.test.ts`
- `src/backend/modules/backup/archive.ts`
- `src/backend/modules/backup/index.ts`
- `src/backend/modules/backup/integrity.ts`
- `docs/chantiers/CORR-DATA.md`

## Contrats et limites

Réutiliser les services et protections existants. La coordination conserve les contrats publics `src/core/contracts/**`, `src/backend/modules/types.ts`, `src/backend/app/backend-app.ts`, main/preload et dépendances. Proposer toute évolution de port avant de modifier ses appelants. Aucun accès aux profils personnels, aucune publication ; les sources et preuves de l’audit initial restent immuables.

## Validation

Reproductions indépendantes du dossier d’audit, cas nominaux témoins et tests ciblés de non-régression ; typage puis campagne de l’assemblage par la coordination. Pas de suppression d’assertion ou de protection. Les essais Windows matériels restent distincts.

## Journal

2026-10-12 — Attribution proposée avant code. Sources antérieures : révision 6d2fb072 ; aucune autre branche applicative concurrente hors ascendance identifiée par la revue indépendante.

2026-10-12 — Lancement autorisé après revue indépendante : aucun chevauchement trouvé ; attribution statique vérifiée. Les corrections ne sont pas encore intégrées ni validées.

2026-10-12 — Élargissement approuvé par coordination après revue indépendante : adaptation des deux tests historiques workspace-lock au protocole atomique et au refus conservateur des verrous incomplets.

## Livraison locale du 12 octobre 2026 — corrigé sur branche

- ARCH-001 : `foreign_key_check` et contrôle JSON du noyau avant ouverture ; fichiers locaux conservés vérifiés (versions documentaires, modèles, audio non purgé, sources d’import conservées, archives d’extension). Création, inspection, restauration et liste des sauvegardes automatiques ne déclarent plus intègre un ensemble dont les références ou empreintes sont incohérentes. L’archive et les données originales restent intactes ; diagnostic de copie pour récupération, sans prétendre produire une sauvegarde partielle validée. Les contenus distants matérialisés à la demande et audio déjà purgé ne deviennent pas obligatoires.
- ARCH-002 : le COMMIT et ses compteurs de capture sont séparés des notifications ; chaque écouteur de session est isolé. Un écouteur fautif ne déclenche plus la compensation documentaire ni un faux échec de transaction. La coordination complète l’isolation des écouteurs de BackendApp dans son propre fichier.
- ARCH-003 : répertoire de verrou déjà rempli publié par renommage atomique, nonce unique et retrait du seul fichier de cette génération, puis `rmdir` non récursif. Verrou incomplet conservé ; même PID vivant refusé ; anciennes générations fichiers reconnues. Tests historiques adaptés sans retirer leurs cas de reprise distante et de processus vivant.
- ARCH-004 : `parseJson` distingue absence optionnelle et données illisibles/de forme incorrecte ; champs d’items contrôlés avant lecture/écriture selon la méthode, valeurs originales préservées sur refus. La méthode est résolue une fois par liste pour éviter une relecture par élément.

### Vérifications exécutées dans le clone isolé

Preuves sous `/workspace/corrections-project-os-2026-10-12/preuves/` :

| Commande / preuve | Résultat |
|---|---|
| `data-historic-first` : espace, verrou, sauvegarde, fermeture, transactions, migration de projet | 41 tests réussis |
| `data-module-compatibility` : documents, enregistrements, imports, extensions, copies partielles, capture, contenus synchronisés, connecteurs | 252 tests réussis |
| `data-final-regressions` : nouvelles régressions + tests historiques verrou et sauvegarde | 52 tests réussis, dont 28 nouveaux cas (aucun ignoré) |
| `data-final-check` : `npm run typecheck` | réussi |
| `data-boundaries` : `npm run lint:boundaries` | réussi |
| `data-attributions-corrige` : contrôle statique DATA | bloqué uniquement par 9 états `actif` dans le registre hérité ; coordination les a corrigés dans `6162e1ce`, registre de cette branche laissé intact |

Les tests de verrou comprennent deux vrais processus, arrêt brutal/reprise et deux repreneurs suspendus à une barrière entre lecture et retrait : le retardataire ne retire pas le gagnant. Les archives adversariales ont leurs propres SHA-256 recalculés pour tester les références métier, et non seulement l’empreinte du manifeste. Témoins nominaux : restauration complète, fichiers identiques, SQL intact, contenus distants et audio purgé admis.

### Limites et intégration

321 cas distincts ciblés exécutés ; aucune campagne globale ni recette Electron/Windows/SMB n’est revendiquée par ce lot. Les contrôles de fichiers à l’ouverture et la vérification complète de la liste automatique lisent davantage de données qu’auparavant ; campagne de performance sur grand espace à compléter si nécessaire. Le catalogue de fichiers obligatoires est explicite ; ce n’est pas une validation du contenu métier de chaque module. Les sources et preuves de l’audit initial restent immuables. Revue indépendante et campagne de l’assemblage sous responsabilité COORD avant statut intégré/vérifié.
