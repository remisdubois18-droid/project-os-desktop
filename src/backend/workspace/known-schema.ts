/**
 * Règles automatiques de la base (déclencheurs) et vues : seulement celles de l'application (D-843). Une sauvegarde restaurée est déjà
 * contrôlée en entier (`modules/backup/schema.ts`) ; un Espace de travail ouvert l'est ici, par le même catalogue tiré des mises à jour de
 * la base, avant toute écriture. Ce que l'application ne connaît pas est retiré, une règle changée est remise ; l'ouverture continue.
 *
 * Une règle attendue mais absente est laissée telle quelle : « Contrôler le Journal » la signale, la remettre ici cacherait ce qui s'est passé.
 *
 * Produire le catalogue prend quelques dixièmes de seconde. Le poste garde donc l'empreinte du dernier relevé conforme (`regles-connues.json`,
 * réglages du poste) : elle ne dit rien de l'Espace de travail, seulement de la version de l'application.
 */
import { readFileSync } from '../util/fs';
import { logTech } from '../app/tech-log';
import { PosError } from '../../core/contracts/errors';
import { appliedMigrations, type ModuleMigrations } from '../db/migrations';
import { quoteIdent, type Db } from '../db/sqlite';
import { expectedSchemaObjects, type SchemaObject } from '../modules/backup/schema';
import { writePrivateFileDurable } from '../util/files';
import { sha256 } from '../util/hash';

export const KNOWN_SCHEMA_FILE = 'regles-connues.json';

const rulesOf = (db: Db): SchemaObject[] => db.all<SchemaObject>("SELECT type, name, sql FROM sqlite_master WHERE type IN ('trigger', 'view') ORDER BY type, name");

function knownDigest(file: string): string | null {
  try {
    const { digest } = JSON.parse(readFileSync(file, 'utf8')) as { digest?: unknown };
    return typeof digest === 'string' ? digest : null;
  } catch {
    return null;
  }
}

/** Relevés déjà trouvés conformes depuis le lancement : passer d'un Espace de travail à l'autre ne refait pas le contrôle entier. */
const conforming = new Set<string>();

/** Rend le nombre de règles retirées ou remises. Hors transaction ; la base n'a encore rien reçu de cette ouverture. */
export function keepKnownRules(db: Db, modules: readonly ModuleMigrations[], file: string): number {
  const applied = appliedMigrations(db).map((m) => m.id);
  const rules = rulesOf(db);
  const digest = sha256(Buffer.from(JSON.stringify([applied, rules]), 'utf8'));
  if (conforming.has(digest) || knownDigest(file) === digest) return 0;
  const expected = expectedSchemaObjects(modules, applied);
  if (expected.error !== null) throw new PosError('WORKSPACE_INVALID', 'Les règles de la base de cet Espace de travail n’ont pas pu être contrôlées : il n’a pas été ouvert.', { message: expected.error });
  const strange = rules.filter((r) => expected.objects.get(`${r.type}:${r.name}`)?.sql !== r.sql);
  if (strange.length === 0) {
    conforming.add(digest);
    try {
      writePrivateFileDurable(file, JSON.stringify({ version: 1, digest }));
    } catch {
      /* mémoire seulement : le contrôle sera refait en entier à la prochaine ouverture */
    }
    return 0;
  }
  db.transaction(() => {
    for (const r of strange) db.exec(`DROP ${r.type === 'view' ? 'VIEW' : 'TRIGGER'} ${quoteIdent(r.name)}`);
    for (const r of strange) {
      const ours = expected.objects.get(`${r.type}:${r.name}`)?.sql;
      if (ours) db.exec(ours);
    }
  });
  logTech({ code: 'SCHEMA_RULES_REMOVED', count: strange.length });
  return strange.length;
}
