# Automatisation — développement continu et recette sans intervention

Décision du propriétaire (2026-09-30) : les agents codent sans interruption et le propriétaire n'exécute plus les
recettes. Pas de GitHub Actions ni de service payant.

## Règle de continuité (toutes les sessions)

- Une question **technique** n'arrête jamais une session : l'agent prend le choix réversible le plus sûr, l'écrit dans
  `docs/coordination/REGISTRE_DECISIONS.md` (marqué « choix réversible, à revoir ») et continue.
- Ne remontent au propriétaire que : licence, signature, diffusion, dépense, données réelles, validation finale.
- Une Routine réveille la coordination toutes les heures : intégrer les branches, lancer `npm run verify`, relancer
  les chantiers arrêtés, lire `DERNIER.txt` de la branche `claude/recette-windows` et faire corriger les échecs.

## Vérifications automatiques sous Linux (sessions Cloud)

À ajouter aux parcours e2e : faux micro alimenté par un fichier audio (Chromium
`--use-fake-device-for-media-stream --use-file-for-fake-audio-capture`), fournisseur IA réel local (Ollama), deux
instances et un point de synchronisation réel pour UC-42, ouverture de document avec LibreOffice.

## Recette Windows nocturne (poste du propriétaire)

Installation unique : cloner le dépôt, puis
`powershell -ExecutionPolicy Bypass -File scripts\windows\installer-nuit.ps1`.
Chaque nuit, `nuit.ps1` récupère la branche de coordination, exécute `verifier-windows.ps1` et publie le rapport sur
`claude/recette-windows` (`DERNIER.txt`, `rapports/`). Le poste doit être allumé ou en veille (réveil autorisé).
Retrait : `Unregister-ScheduledTask ProjectOS-Recette`.
**Autorisée par le propriétaire le 2026-10-04 (R-49)** : remplacement répété de l'installation et publication des rapports.
Mise en place par l'agent de la prochaine recette, avec contrôle préalable du nom du compte dans le rapport publié
(`docs/RECETTE_WINDOWS_AGENT.md` §0.3).
**Confidentialité (2026-10-05)** : la recette du 2026-10-05 a bloqué la mise en place, car le rapport brut contenait le
nom du compte (chemin du rapport). Depuis :
- `verifier-windows.ps1` écrit les chemins du profil sous la forme `%USERPROFILE%` ;
- `nuit.ps1` ne publie qu'une copie masquée par `anonymiser.ps1` (dossier de profil, nom du compte et nom du poste) ;
- si le nom du compte subsiste, seul un avis « BLOQUÉ (masquage) » est publié ;
- le commit publié porte l'identité neutre « Recette Windows », jamais celle configurée sur le poste.

Vérifié sous Linux avec PowerShell 7.4 sur des données fictives, dépôt et branche de rapports locaux. Pas encore sous
Windows PowerShell 5.1.

## Limites

Word réel, micro physique et poste d'entreprise verrouillé ne sont pas couverts. Scripts PowerShell non exécutés
sous Windows à leur création (aucun Windows disponible dans le Cloud) : premier essai ce soir par
`Start-ScheduledTask ProjectOS-Recette`. Validation finale humaine (CLAUDE.md).
