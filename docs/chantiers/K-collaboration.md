

### 2026-10-03T21:36Z — Compte rendu MC40 (LIV-20261003-2120-K) : MC40-K-1 à K-3 ; mutations 3/3

**UC** : UC-42. Assemblage `0789d89` fusionné (`41f4df2`). Extraits gelés (« Certificat du point non reconnu », « n’a pas
l’empreinte épinglée sur ce poste », « Rien n’a été envoyé (ni jeton ni donnée). ») : non touchés.

**Fait** :
- **MC40-K-1** : au point, un renvoi d'une opération déjà **refusée** (réponse perdue, branche `duplicate`) retire
  aussi le contenu redéposé avant le renvoi, d'après l'opération gardée au journal du point (`loggedOp`, jamais
  d'après les paramètres renvoyés), même règle que le refus traité maintenant (`removeRefusedPublication` :
  `publishKeys` + `contentReferenced`). Test Y3 : refus, opération remise « à envoyer », redépôt (`PUT`) puis doublon
  refusé → magasin `[]`, `GET` de Lou `404`.
- **MC40-K-2** : test du K37-5 complété : un cycle en échec `503` sur `/v1/ops` (pas un refus du jeton) laisse la copie
  `held`, sans avis ; tue la mutation M5 (`if (true)`).
- **MC40-K-3** (vérité) : la phrase du compte rendu MC38 « un texte redéposé (E1b) puis refusé serait resté au magasin
  jusqu'au balayage suivant » est **inexacte** : au dépôt, KP-7 retire aussitôt un couple qui n'a qu'une ligne non
  active (`goneCode`, `authority.ts`), avant que la publication n'atteigne le point ; la garde `designatedByShare`
  retirée par `976d20e` était donc équivalente en pratique (sans effet sur le comportement, `976d20e` reste conforme au
  §9.1 point 3). Le test « ligne arrêtée … retiré quand même », redondant avec KP-7, est **retiré**.
- MC40-K-4 à K-6 : informations lues, sans suite. MC40-K-7 : après l'intégration commune K×P seulement (non fait).

**Vérifié** :
- `sync-contenus-point.test.ts` : 37 tests réussis (21:23Z).
- Mutations (`mut-mc40.py`, worktree jetable de `4150ab7`, TMPDIR privé, 21:24:28Z → 21:25:13Z) : **3/3 détectées**
  (retrait au doublon refusé, retrait au refus traité maintenant, garde du masquage M5).
- `check-overlaps --chantier K` (21:26:05Z) : **0 bloquant** ; « vérification incomplète » (branches sans base commune,
  comme à MC38).
- `npm run verify` sur `4150ab7`, environnement redirigé (21:26:09Z → 21:36:15Z) : **sortie 1, échec connu seul** ;
  vitest 251 fichiers réussis, 1 ignoré ; 2674 tests réussis, 34 ignorés ; Playwright 96 réussis, 1 ignoré, **1 en échec** :
  `tests/e2e/team-setup.spec.ts:461` (P) attend « Point injoignable » et reçoit « Certificat du point non reconnu
  (DEPTH_ZERO_SELF_SIGNED_CERT) … » (MC40-S-3, consigné, non corrigé par K : alignement par P, intégration commune).

**Limites** : sur cette branche, `tests/e2e/team-setup.spec.ts` (P) échoue tant que P n'est pas intégré (MC40-S-3 :
attente « Point injoignable » ; connu, non corrigé par K). **Reste** : MC40-K-7 après l'intégration commune ; magasin
C5 et `FilesPort` (brouillon prêt, hors dépôt), annonces du point.

**Fichiers** : `src/backend/sync-server/authority.ts`, `tests/integration/sync-contenus-point.test.ts`, cette fiche.

Script des mutations MC40 — lancé depuis la racine du dépôt, `TMPDIR` privé obligatoire :

```python
#!/usr/bin/env python3
"""Mutations des suites MC40 (retrait au doublon refusé, garde du masquage). Usage : TMPDIR=<dossier privé>
python3 mut-mc40.py [RACINE_DU_DÉPÔT] (défaut : dossier courant).
Travaille sur un worktree jetable du commit HEAD, dans un dossier temporaire privé (sous $TMPDIR, obligatoire), jamais
dans le dépôt donné. Un rapport JSON distinct par mutation, effacé avant le lancement. Une mutation n'est « détectée »
que si au moins un test **échoue** (rapport JSON de vitest ou de Playwright) ; une erreur de chargement, de construction
ou d'environnement sans test en échec est dite « erreur », jamais « détectée ». Parcours Electron (`e2e`) : dossier
temporaire par défaut du système (chemin du socket trop long sous $TMPDIR), créé et retiré par `scripts/run-e2e.mjs`."""
import json, os, shutil, subprocess, sys, tempfile, datetime

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.getcwd())
AUT = 'src/backend/sync-server/authority.ts'
SVC = 'src/backend/modules/sync/service.ts'
T_CP = 'tests/integration/sync-contenus-point.test.ts'
MUTS = [
  ('MC40-K-1 doublon refusé : contenu gardé', AUT,
   "            if (original) this.removeRefusedPublication(original.method, original.params);", '', [T_CP]),
  ('MC40-K-1 refus traité maintenant : contenu gardé', AUT,
   "        if (row.status === 'refused') this.removeRefusedPublication(op.method, op.params);", '', [T_CP]),
  ('MC40-K-2 (M5) masquage sur tout échec du cycle', SVC,
   "      if (PosError.is(e) && e.code === 'FORBIDDEN' && message !== PIN_MISMATCH_MESSAGE) {", '      if (true) {', [T_CP]),
]

if not os.environ.get('TMPDIR'):
    sys.exit('TMPDIR obligatoire : dossier temporaire privé (jamais /tmp par défaut).')
base = tempfile.mkdtemp(prefix='k-mut-', dir=os.environ['TMPDIR'])
os.chmod(base, 0o700)
wt = os.path.join(base, 'wt')
env = dict(os.environ)
home = os.path.join(base, 'home')
env.update(HOME=home, XDG_CONFIG_HOME=home + '/c', XDG_CACHE_HOME=home + '/k', XDG_DATA_HOME=home + '/d', TMPDIR=base, npm_config_cache=home + '/n')
e2e_env = {k: v for k, v in env.items() if k not in ('TMPDIR', 'TMP', 'TEMP')}


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%H:%M:%SZ')


def vitest_failed(report, tests):
    subprocess.run(['npx', 'vitest', 'run', '--reporter=json', f'--outputFile={report}', *tests], cwd=wt, env=env, capture_output=True, text=True)
    data = json.load(open(report))
    return [a['fullName'] for r in data['testResults'] for a in r['assertionResults'] if a['status'] == 'failed'], bool(data.get('numFailedTestSuites'))


def e2e_failed(report, tests):
    b = subprocess.run(['node', 'scripts/build.mjs'], cwd=wt, env=e2e_env, capture_output=True, text=True)
    if b.returncode != 0:
        raise RuntimeError('construction en échec')
    subprocess.run(['node', 'scripts/run-e2e.mjs', '--reporter=json', *tests], cwd=wt, env={**e2e_env, 'PLAYWRIGHT_JSON_OUTPUT_FILE': report}, capture_output=True, text=True)
    data = json.load(open(report))
    out = []

    def walk(suite):
        for s in suite.get('suites', []):
            walk(s)
        for spec in suite.get('specs', []):
            for t in spec.get('tests', []):
                if t.get('status') == 'unexpected':
                    out.append(spec['title'])
    for s in data.get('suites', []):
        walk(s)
    return out, bool(data.get('errors'))


subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
subprocess.run(['git', '-C', ROOT, 'worktree', 'add', '--detach', wt, 'HEAD'], check=True, capture_output=True)
results = []
try:
    os.symlink(os.path.join(ROOT, 'node_modules'), os.path.join(wt, 'node_modules'))
    for i, (name, f, old, new, tests) in enumerate(MUTS):
        t0 = now()
        p = os.path.join(wt, f)
        src = open(p).read()
        if src.count(old) != 1:
            results.append({'mutation': name, 'verdict': 'motif introuvable'})
            print(f'{name}: motif introuvable', flush=True)
            continue
        open(p, 'w').write(src.replace(old, new))
        report = os.path.join(base, f'report-{i}.json')
        if os.path.exists(report):
            os.remove(report)
        failed, broken = [], True
        try:
            failed, broken = e2e_failed(report, tests[1:]) if tests[0] == 'e2e' else vitest_failed(report, tests)
        except Exception:
            pass
        finally:
            open(p, 'w').write(src)
        verdict = 'détectée' if failed else ('erreur (aucun test en échec, rapport illisible ou chargement en échec)' if broken else 'NON détectée')
        results.append({'mutation': name, 'verdict': verdict, 'failed': failed})
        print(f"[{t0} → {now()}] {name}: {verdict}" + (f" — {len(failed)} test(s) en échec, dont « {failed[0]} »" if failed else ''), flush=True)
finally:
    subprocess.run(['git', '-C', ROOT, 'worktree', 'remove', '--force', wt], capture_output=True)
    subprocess.run(['git', '-C', ROOT, 'worktree', 'prune'], capture_output=True)
    shutil.rmtree(base, ignore_errors=True)
print(json.dumps({'detected': sum(r['verdict'] == 'détectée' for r in results), 'total': len(results)}))
sys.exit(0 if all(r['verdict'] == 'détectée' for r in results) else 1)
```
