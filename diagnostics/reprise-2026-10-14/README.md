# Reprise ProjectOS — 14 octobre 2026

## Travaux réellement effectués

Six branches isolées et six issues ont été créées dans le dépôt privé. Aucun agent Codex, aucune session autonome et aucun nouveau job GitHub Actions n'ont été lancés. La création d'une issue ne signifie pas qu'un agent travaille dessus en arrière-plan.

| Issue | Lot | Branche | État à la fin de cette passe |
|---|---|---|---|
| #4 | Préparation ONE / compte standard | reprise/2026-10-14-one | Diagnostic source engagé ; correction non appliquée |
| #5 | Démarrage Node/Electron / isolation native | reprise/2026-10-14-windows-x4 | Lanceur relu ; cause racine et dix opérations natives non résolues |
| #6 | Formats ONE/XLSB Windows | reprise/2026-10-14-formats-windows | Ouvert ; dépend de #4 et #5 ; tests non exécutés |
| #7 | Polices ODB / non-régression | reprise/2026-10-14-odb-nonregression | Ouvert ; correction locale interrompue non récupérée |
| #8 | Installateur / audio | reprise/2026-10-14-installateur-audio | Ouvert ; recettes à qualifier ; microphone réel et Windows 11 non vérifiés |
| #9 | Preuves / coordination | reprise/2026-10-14-preuves | Inspecteur hors ligne développé, 45 tests réussis et deux archives réellement relues |

Toutes les branches partent de 132e18f3004fd6b19712db7f6cad5f50e7263595, sauf X4 qui conserve 848c76ff537f9cdf6d057f8c63d52bb28d4cd4ce. Les historiques divergents ne sont pas fusionnés. Aucune écriture dans main ou dans les anciennes branches, aucun changement des protections, versions ou licences applicatives.

## Livrable de diagnostic

`tools/inspect_windows_evidence.py` est un nouvel outil hors ligne indépendant, pas une reconstruction à l'identique du dernier `actions_collect.py` de Codex. Il est limité aux schémas d'échec effectivement récupérés. Il n'est ni un téléchargeur, ni un collecteur générique de logs, ni un validateur de qualification Windows complète.

Lecture en mémoire, sans extraction, sans réseau et sans processus Windows. Bornes de taille, noms de membres fermés, refus des doublons ZIP/JSON, liens, schémas inconnus, SHA et reçus contradictoires. Aucune donnée brute non validée n'est renvoyée dans les messages d'erreur. Les empreintes ne prouvent pas à elles seules l'authenticité d'un artefact GitHub ; la sortie le signale explicitement.

Exécution depuis ce répertoire :

```sh
python3 -m unittest discover -s tests -v
python3 tools/inspect_windows_evidence.py one ARCHIVE_ONE.zip --source-sha 132e18f3004fd6b19712db7f6cad5f50e7263595
python3 tools/inspect_windows_evidence.py extensions ARCHIVE_X4.zip --source-sha 848c76ff537f9cdf6d057f8c63d52bb28d4cd4ce
```

Codes CLI : 2 = diagnostic valide mais qualification non démontrée ; 3 = preuve absente, invalide ou schéma non pris en charge. Jamais de code 0 attestant une qualification produit. Les codes 2 des deux archives réelles sont attendus, pas des tests unitaires échoués.

Résultats réellement exécutés ici :
- Compilation Python : réussite.
- Tests : 45 réussis, 0 échoué, 0 ignoré. La synthèse est dans `results/tests-summary.json` ; le journal brut est conservé dans l'archive de travail jointe à la conversation.
- ONE : échec de préparation OFFICIAL_ARCHIVES, cause racine non déterminée, qualification Windows non prouvée.
- X4 : sortie enfant 1, marqueur de démarrage non récupéré, REPORT_READ_FAILED, attestation du compte enfant manquante, opérations natives NOT_TESTED ; nettoyage rapporté réussi.

## Limites et contrôle de changement

L'ancien environnement Codex et ses derniers fichiers non publiés restent inaccessibles. Les résultats 4 366/36/1 de l'ancien assemblage sont des déclarations du journal, non une suite exécutée ici.

Le terminal actuel ne résout pas github.com ; le clone complet et `git fetch --all --prune` n'ont pas abouti. Le connecteur GitHub permet les lectures et écritures isolées. Windows, PowerShell et une session de revue indépendante ne sont pas disponibles dans ce terminal. Le contrôle multi-branches et les revues A/B/C prescrites par le projet restent incomplets : aucune attribution de fichiers applicatifs communs, correction produit ou intégration n'est validée par cette passe. Le livrable est un diagnostic externe isolé et doit être revu avant adoption.

FONC-002 demeure partielle ; FONC-004 demeure ouverte. Pas d'augmentation de timeout pour masquer un défaut ; pas d'activation des extensions Windows ; limites ODB/MPP conservées. Les prochaines qualifications devront conserver les résultats négatifs, rester bornées et ne pas introduire de coût supplémentaire non autorisé.

Références techniques consultées : documentation officielle Python `zipfile` (risques de décompression), Microsoft PowerShell `Invoke-WebRequest`, Microsoft Win32 `Process Handles and Identifiers`. Leur consultation n'est pas une revue indépendante du code.
