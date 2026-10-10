import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const PLAFOND = Number.parseInt(process.env.DEVIN_RELANCE_MAX || '5', 10) || 5;

function lireStdin() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function journaliser(etatDir, sessionId, decision, n) {
  try {
    const ligne = `${new Date().toISOString()}\tsession=${sessionId || '?'}\tdecision=${decision}\tn=${n}\n`;
    fs.appendFileSync(path.join(etatDir, 'journal.log'), ligne);
  } catch {
    // jamais bloquer sur le journal
  }
}

function main() {
  let payload;
  try {
    payload = JSON.parse(lireStdin());
  } catch {
    return;
  }
  const sessionId = payload.session_id;

  const racine = process.env.DEVIN_PROJECT_DIR || process.cwd();
  const fileAttente = path.join(racine, 'docs', 'coordination', 'FILE_ATTENTE.md');
  if (!fs.existsSync(fileAttente)) return;

  let etatDir;
  try {
    const gitCommonDir = execFileSync('git', ['rev-parse', '--git-common-dir'], {
      cwd: racine,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    etatDir = path.join(path.resolve(racine, gitCommonDir), 'devin-local', 'relance');
  } catch {
    etatDir = path.join(racine, '.git', 'devin-local', 'relance');
  }
  fs.mkdirSync(etatDir, { recursive: true });

  const contenu = fs.readFileSync(fileAttente, 'utf8');
  const lignes = contenu.split(/\r?\n/);

  const aBloque = lignes.some((l) => /^- \[!\]\s/.test(l.trim()));
  const enAttente = lignes
    .filter((l) => /^- \[ \]\s/.test(l.trim()))
    .map((l) => l.trim().replace(/^- \[ \]\s+/, ''));

  const terminer = (decision, n = 0) => journaliser(etatDir, sessionId, decision, n);

  if (fs.existsSync(path.join(etatDir, 'STOP'))) return terminer('stop-manuel');
  if (aBloque) return terminer('bloque-humain');
  if (enAttente.length === 0) return terminer('aucun-lot');
  if (!sessionId) return terminer('sans-session');

  const compteurPath = path.join(etatDir, `${sessionId}.count`);
  let n = 0;
  try {
    n = Number.parseInt(fs.readFileSync(compteurPath, 'utf8').trim(), 10) || 0;
  } catch {
    n = 0;
  }
  if (n >= PLAFOND) return terminer('plafond', n);

  n += 1;
  fs.writeFileSync(compteurPath, String(n));

  const lot = enAttente[0];
  const reason =
    `Relance automatique ${n}/${PLAFOND} (hook Stop). Le lot précédent est considéré clos : ` +
    `vérifie qu'il est consigné dans docs/coordination/SUIVI_LOCAL.md et coche sa ligne \`- [x]\` ` +
    `dans docs/coordination/FILE_ATTENTE.md. Prochain lot en attente : « ${lot} ». ` +
    `Avant de le lancer, applique docs/chantiers/controle/PROCEDURE.md et examine les branches non intégrées. ` +
    `Règles : ne publie rien sur GitHub, ne fusionne aucune branche automatiquement, ne crée pas de tâche planifiée. ` +
    `Si ce lot exige une décision humaine, ou si tu as une question pour le propriétaire, remplace son \`- [ ]\` ` +
    `par \`- [!]\` avec la question en fin de ligne, consigne-la dans SUIVI_LOCAL.md, puis arrête-toi : ` +
    `la relance s'interrompt d'elle-même.`;

  process.stdout.write(JSON.stringify({ decision: 'block', reason }));
  terminer('relance', n);
}

try {
  main();
} catch {
  // jamais bloquer par erreur
}
process.exit(0);
