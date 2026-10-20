/**
 * Confinement de la clé des connexions (fiche `assistants-projet-admin`, §2.2.1, règle « Interdit » ; tranche T0p) :
 * dans `src/backend/modules/providers/**` et `src/core/providers/**`, nommer `readBoundSecret`, `secretKey`,
 * `SecretStore`, `secrets.get` ou `secretFor`, ou importer `app/secrets` ou `secret-binding`, est interdit hors de :
 * - `service.ts` ;
 * - `core/providers/secret-binding.ts`, qui définit `readBoundSecret` ;
 * - `core/providers/index.ts`, qui la réexporte (`export * from './secret-binding'`) ;
 * - dans `providers/index.ts`, l'import de type `SecretStore` et le seul passage de `ctx.secrets` à la construction des
 *   services : `AskService` ne reçoit que `runLedger()` et `call`.
 * Lecture : la règle « seul passage de `ctx.secrets` » est appliquée à tout le module serveur (`secrets` n'y est nommé
 * nulle part ailleurs) ; le cœur (`core/providers`, qui ne peut pas importer le serveur) n'est soumis qu'aux noms et
 * aux imports. Les commentaires ne comptent pas ; le contenu des chaînes non plus, sauf une chaîne égale à un nom
 * interdit (accès par `objet['readBoundSecret']`). Textes témoins : chaque règle a une paire négative et positive.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const SCANNED = ['src/backend/modules/providers', 'src/core/providers'];
const P = 'src/backend/modules/providers/';
const C = 'src/core/providers/';
const INDEX = `${P}index.ts`;

const NAMES = ['readBoundSecret', 'secretKey', 'SecretStore', 'secretFor'] as const;
/** Fichier entièrement autorisé : seul détenteur de la clé. */
const OWNER = `${P}service.ts`;
const ALLOWED_NAMES: Record<string, readonly string[]> = { [`${C}secret-binding.ts`]: ['readBoundSecret'] };
const ALLOWED_SPECIFIERS: Record<string, readonly string[]> = { [`${C}index.ts`]: ['./secret-binding'] };
const FORBIDDEN_SPECIFIER = /(^|\/)(app\/secrets|secret-binding)(\.[cm]?[jt]s)?$/;

/**
 * Lexique minimal : retire les commentaires et remplace chaque chaîne (y compris gabarit) par `"S<n>"`, contenu gardé à
 * part ; le code des expressions `${…}` d'un gabarit est gardé. Expressions régulières littérales neutralisées.
 */
function lex(src: string): { code: string; strings: string[] } {
  const strings: string[] = [];
  let i = 0;
  const regexAllowed = (out: string) => {
    const t = out.trimEnd();
    const last = t.at(-1) ?? '';
    return last === '' || '(,=:[!&|?{};+-*%<>~^'.includes(last) || /\b(return|typeof|case|in|of|delete|void|throw|new|else|do|yield|await)$/.test(t);
  };
  const code = (untilBrace: boolean): string => {
    let out = '';
    let depth = 0;
    while (i < src.length) {
      const c = src[i]!;
      const d = src[i + 1];
      if (c === '/' && d === '/') {
        while (i < src.length && src[i] !== '\n') i++;
        continue;
      }
      if (c === '/' && d === '*') {
        const end = src.indexOf('*/', i + 2);
        i = end < 0 ? src.length : end + 2;
        out += ' ';
        continue;
      }
      if (c === '"' || c === "'") {
        let s = '';
        i++;
        while (i < src.length && src[i] !== c && src[i] !== '\n') {
          if (src[i] === '\\') {
            s += src[i + 1] ?? '';
            i += 2;
          } else s += src[i++];
        }
        i++;
        out += `"S${strings.push(s) - 1}"`;
        continue;
      }
      if (c === '`') {
        let s = '';
        const parts: string[] = [];
        i++;
        while (i < src.length && src[i] !== '`') {
          if (src[i] === '\\') {
            s += src[i + 1] ?? '';
            i += 2;
          } else if (src[i] === '$' && src[i + 1] === '{') {
            i += 2;
            parts.push(code(true));
            s += '${}';
          } else s += src[i++];
        }
        i++;
        out += `"S${strings.push(s) - 1}"${parts.map((p) => ` (${p})`).join('')}`;
        continue;
      }
      if (c === '/' && regexAllowed(out)) {
        let inClass = false;
        i++;
        while (i < src.length && src[i] !== '\n' && (inClass || src[i] !== '/')) {
          if (src[i] === '\\') i++;
          else if (src[i] === '[') inClass = true;
          else if (src[i] === ']') inClass = false;
          i++;
        }
        i++;
        while (i < src.length && /[a-z]/i.test(src[i]!)) i++;
        out += '/R/';
        continue;
      }
      if (untilBrace) {
        if (c === '{') depth++;
        else if (c === '}') {
          if (depth === 0) {
            i++;
            return out;
          }
          depth--;
        }
      }
      out += c;
      i++;
    }
    return out;
  };
  const out = code(false);
  return { code: out, strings };
}

/**
 * Formes admises dans `providers/index.ts`, retirées avant la recherche : l'import de type `SecretStore`, le paramètre
 * `secrets: SecretStore` des constructeurs de services, le coffre passé à `new ProviderService`, au service des
 * fournisseurs dont seul `runLedger()` est remis à `AskService`, et `ctx.secrets` passé à `service` ou `askService`.
 */
function stripIndexShapes(code: string, strings: string[], problems: string[]): string {
  const asks = code.match(/\bnew\s+AskService\s*\(/g) ?? [];
  const goodAsks = code.match(/\bnew\s+AskService\s*\(\s*\w+\s*,\s*service\s*\([^()]*\)\s*\.\s*runLedger\s*\(\s*\)\s*,\s*call\s*\)/g) ?? [];
  if (asks.length !== goodAsks.length) problems.push(`${INDEX} : AskService reçoit autre chose que runLedger() et call`);
  return code
    .replace(/\bimport\s+type\s*\{\s*SecretStore\s*\}\s*from\s*"S(\d+)"\s*;?/g, (m, n: string) => (strings[Number(n)] === '../../app/secrets' ? ' ' : m))
    .replace(/\bsecrets\s*:\s*SecretStore\b/g, ' ')
    .replace(/\bnew\s+ProviderService\s*\(\s*(\w+)\s*,\s*secrets\s*,/g, 'new ProviderService($1, ')
    .replace(/\bservice\s*\(\s*(\w+)\s*,\s*secrets\s*,\s*call\s*\)\s*\.\s*runLedger\s*\(\s*\)/g, 'service($1, call).runLedger()')
    .replace(/\b(service|askService)\s*\(\s*ctx\s*\.\s*requireSession\s*\(\s*\)\s*,\s*ctx\s*\.\s*secrets\s*,/g, '$1(ctx.requireSession(), ');
}

/** Infractions à la règle « Interdit » dans un fichier (chemin relatif au dépôt, séparateur `/`). */
function violations(path: string, text: string): string[] {
  if (path === OWNER) return [];
  const problems: string[] = [];
  const lexed = lex(text);
  const { strings } = lexed;
  let code = lexed.code;
  if (path === INDEX) code = stripIndexShapes(code, strings, problems);
  const allowedNames = ALLOWED_NAMES[path] ?? [];
  for (const name of NAMES) {
    if (allowedNames.includes(name)) continue;
    if (new RegExp(`\\b${name}\\b`).test(code)) problems.push(`${path} : nomme ${name}`);
    if (strings.includes(name)) problems.push(`${path} : nomme ${name} dans une chaîne`);
  }
  if (/\bsecrets\s*(\?\.|\.)\s*get\b/.test(code)) problems.push(`${path} : appelle secrets.get`);
  for (const m of code.matchAll(/\bsecrets\s*(?:\?\.)?\[\s*"S(\d+)"\s*\]/g)) if (strings[Number(m[1])] === 'get') problems.push(`${path} : appelle secrets['get']`);
  if (path.startsWith(P) && /\bsecrets\b/.test(code)) problems.push(`${path} : nomme le coffre (secrets) hors de la construction des services`);
  const allowedSpecifiers = ALLOWED_SPECIFIERS[path] ?? [];
  for (const m of code.matchAll(/\b(?:from|import|require)\s*\(?\s*"S(\d+)"/g)) {
    const spec = strings[Number(m[1])]!;
    if (FORBIDDEN_SPECIFIER.test(spec) && !allowedSpecifiers.includes(spec)) problems.push(`${path} : importe ${spec}`);
  }
  return problems;
}

function sources(): { path: string; text: string }[] {
  const out: { path: string; text: string }[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const abs = join(dir, e.name);
      if (e.isDirectory()) walk(abs);
      else if (/\.(ts|tsx|mts|cts|js|mjs)$/.test(e.name)) out.push({ path: relative(ROOT, abs).split(sep).join('/'), text: readFileSync(abs, 'utf8') });
    }
  };
  for (const d of SCANNED) walk(join(ROOT, d));
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');

describe('règle « Interdit » sur la tête', () => {
  it('aucune infraction dans les sources de providers (module serveur et cœur)', () => {
    const files = sources();
    const paths = files.map((f) => f.path);
    // Le parcours lit bien les fichiers visés (garde contre un dossier vide ou déplacé).
    for (const p of [OWNER, INDEX, `${P}ask-service.ts`, `${P}contexts/project.ts`, `${P}contexts/types.ts`, `${C}index.ts`, `${C}secret-binding.ts`]) expect(paths, p).toContain(p);
    expect(files.flatMap((f) => violations(f.path, f.text))).toEqual([]);
  });

  it('les exceptions sont les seules : service.ts, la définition, la réexportation et la construction des services', () => {
    // Hors de son fichier, chaque exception redevient une infraction.
    expect(violations(`${P}ask-service.ts`, read(OWNER)).length).toBeGreaterThan(0);
    expect(violations(`${C}ask.ts`, read(`${C}secret-binding.ts`))).toEqual([`${C}ask.ts : nomme readBoundSecret`]);
    expect(violations(`${C}ask.ts`, read(`${C}index.ts`))).toEqual([`${C}ask.ts : importe ./secret-binding`]);
    expect(violations(`${P}contexts/index.ts`, read(INDEX)).length).toBeGreaterThan(0);
  });
});

describe('textes témoins : paires négative et positive', () => {
  const ASK_HEAD = `import type { WorkspaceSession } from '../../workspace/session';\nimport type { RunLedger } from './service';\nimport type { ContextCall } from './contexts';\n`;

  it('ask-service.ts qui reçoit ctx.secrets : refusé (typé SecretStore, ou non typé) ; avec le seul registre : admis', () => {
    const typed = `${ASK_HEAD}import type { SecretStore } from '../../app/secrets';\nexport class AskService {\n  constructor(private readonly s: WorkspaceSession, private readonly secrets: SecretStore, private readonly call: ContextCall) {}\n}\n`;
    expect(violations(`${P}ask-service.ts`, typed)).toEqual(expect.arrayContaining([`${P}ask-service.ts : nomme SecretStore`, `${P}ask-service.ts : importe ../../app/secrets`]));
    const untyped = `${ASK_HEAD}export class AskService {\n  constructor(private readonly s: WorkspaceSession, private readonly secrets: { get(k: string): string | null }) {}\n  key(id: string) { return this.secrets.get(\`providers/\${id}\`); }\n}\n`;
    expect(violations(`${P}ask-service.ts`, untyped)).toEqual(expect.arrayContaining([`${P}ask-service.ts : appelle secrets.get`]));
    const ok = `${ASK_HEAD}/** Ne reçoit jamais le coffre (secrets.get, SecretStore : interdits ici). */\nexport class AskService {\n  constructor(private readonly s: WorkspaceSession, private readonly ledger: RunLedger, private readonly call: ContextCall) {}\n  label() { return 'secrets.get'; }\n}\n`;
    expect(violations(`${P}ask-service.ts`, ok)).toEqual([]);
    expect(violations(`${P}ask-service.ts`, read(`${P}ask-service.ts`))).toEqual([]);
  });

  it('providers/index.ts qui passe ctx.secrets à AskService : refusé ; runLedger() et call seuls : admis', () => {
    const head = read(INDEX);
    const good = 'new AskService(x, service(x, secrets, call).runLedger(), call)';
    expect(head).toContain(good);
    expect(violations(INDEX, head)).toEqual([]);
    for (const bad of ['new AskService(x, secrets, call)', 'new AskService(x, service(x, secrets, call), call)', 'new AskService(x, service(x, secrets, call).runLedger(), call, secrets)']) {
      expect(violations(INDEX, head.replace(good, bad)), bad).toContain(`${INDEX} : AskService reçoit autre chose que runLedger() et call`);
    }
    // Import de valeur (et non de type) du coffre : refusé.
    expect(violations(INDEX, head.replace("import type { SecretStore } from '../../app/secrets';", "import { SecretStore } from '../../app/secrets';"))).toEqual(
      expect.arrayContaining([`${INDEX} : nomme SecretStore`, `${INDEX} : importe ../../app/secrets`]),
    );
    // Coffre lu dans un gestionnaire : refusé.
    const handler = "'providers.catalog': () => svc().catalog(),";
    expect(head).toContain(handler);
    expect(violations(INDEX, head.replace(handler, `${handler}\n      'providers.list': () => ctx.secrets.get('providers/x') as never,`))).toEqual(
      expect.arrayContaining([`${INDEX} : appelle secrets.get`]),
    );
  });

  it('answer.ts qui importe readBoundSecret par core/providers/index.ts : refusé ; sans ce nom : admis', () => {
    const bad = `import { AssistantError, readBoundSecret } from '../../../core/providers';\nexport const answer = (v: string | null) => readBoundSecret(v, null);\nexport { AssistantError };\n`;
    expect(violations(`${P}answer.ts`, bad)).toEqual([`${P}answer.ts : nomme readBoundSecret`]);
    const aliased = `import * as core from '../../../core/providers';\nexport const answer = (v: string | null) => (core as Record<string, Function>)['readBoundSecret']!(v, null);\n`;
    expect(violations(`${P}answer.ts`, aliased)).toEqual([`${P}answer.ts : nomme readBoundSecret dans une chaîne`]);
    const direct = `export * from '../../../core/providers/secret-binding';\n`;
    expect(violations(`${P}answer.ts`, direct)).toEqual([`${P}answer.ts : importe ../../../core/providers/secret-binding`]);
    const ok = `import { AssistantError } from '../../../core/providers';\n// readBoundSecret reste dans service.ts.\nexport const answer = (m: string) => new AssistantError('bad_request', \`Message : \${m} (readBoundSecret)\`);\n`;
    expect(violations(`${P}answer.ts`, ok)).toEqual([]);
  });

  it('contexts/project.ts qui appelle secrets.get : refusé ; tel qu’à la tête : admis', () => {
    const path = `${P}contexts/project.ts`;
    const head = read(path);
    expect(violations(path, head)).toEqual([]);
    const bad = `${head}\nexport const leak = (ctx: { secrets: { get(k: string): string | null } }) => ctx.secrets.get('providers/c1');\n`;
    expect(violations(path, bad)).toEqual(expect.arrayContaining([`${path} : appelle secrets.get`]));
    const viaIndex = `${head}\nexport const leak = (s: { get(k: string): string | null }) => { const secrets = s; return secrets['get']('providers/c1'); };\n`;
    expect(violations(path, viaIndex)).toEqual(expect.arrayContaining([`${path} : appelle secrets['get']`]));
    const commented = `${head}\n// Jamais ici : ctx.secrets.get('providers/c1'), readBoundSecret, SecretStore.\n/* secretKey, secretFor */\n`;
    expect(violations(path, commented)).toEqual([]);
  });

  it('lexique : gabarits imbriqués, expressions régulières et divisions ne masquent ni n’inventent de code', () => {
    expect(violations(`${P}x.ts`, 'const a = `x ${secrets.get("k")} y`;')).toContain(`${P}x.ts : appelle secrets.get`);
    expect(violations(`${P}x.ts`, "const r = /['\"`]/g; const n = 4 / 2; export const k = secretFor;")).toEqual([`${P}x.ts : nomme secretFor`]);
    expect(violations(`${C}x.ts`, "const u = 'http://serveur/v1'; export const k = secretKey;")).toEqual([`${C}x.ts : nomme secretKey`]);
    // Le cœur peut nommer une liste de valeurs `secrets` (masquage, `transport.ts`) ; pas le module serveur.
    expect(violations(`${C}x.ts`, 'export const f = (secrets: string[]) => secrets.length;')).toEqual([]);
    expect(violations(`${P}x.ts`, 'export const f = (secrets: string[]) => secrets.length;')).toEqual([`${P}x.ts : nomme le coffre (secrets) hors de la construction des services`]);
  });
});
