/**
 * Confinement de la clé des connexions (fiche `assistants-projet-admin`, §2.2.1, règle « Interdit » ; tranche T0p) :
 * dans `src/backend/modules/providers/**` et `src/core/providers/**`, nommer `readBoundSecret`, `secretKey`,
 * `SecretStore`, `secrets.get`, `secretFor`, `rawSecret` ou `bindSecret`, ou importer `app/secrets` ou `secret-binding`,
 * est interdit hors de :
 * - `service.ts` ;
 * - `core/providers/secret-binding.ts`, qui définit `readBoundSecret`, `rawSecret` et `bindSecret` ;
 * - `core/providers/index.ts`, qui la réexporte (`export * from './secret-binding'`) ;
 * - dans `providers/index.ts`, l'import de type `SecretStore` et le seul passage de `ctx.secrets` à la construction des
 *   services : `AskService` ne reçoit que `runLedger()` et `call`.
 * Lecture : la règle « seul passage de `ctx.secrets` » est appliquée à tout le module serveur (`secrets` n'y est nommé
 * nulle part ailleurs) ; le cœur (`core/providers`, qui ne peut pas importer le serveur) n'est soumis qu'aux noms et
 * aux imports. Les commentaires ne comptent pas ; le contenu des chaînes non plus, sauf une chaîne égale à un nom
 * interdit (accès par `objet['readBoundSecret']`). Textes témoins : chaque règle a une paire négative et positive.
 * Accès à l'instance (relecture hostile de T0p, D1 et D3) : l'instance de `ProviderService` porte cinq membres qui
 * donnent la clé ou le coffre : `secrets` (le coffre, propriété propre énumérable), `stored()` (valeur liée), `keyOf()`
 * (clé en clair quelle que soit l'adresse), `secretFor()` et `prepare()` (requêtes non masquées). Le registre de la
 * session (`session.service('providers', …)`, `session.services`) rend cette instance à qui a la session ; TypeScript
 * admet un membre privé entre crochets ou après une conversion de type. Dans le seul module serveur, sont donc aussi
 * interdits :
 * - le registre de la session hors d'`index.ts` : les noms `service` et `services` (accès, déstructuration, variable) et
 *   une chaîne égale (`ask-service.ts` et `contexts/` passent par `RunLedger` et `call`, D2-6, D2-7) ;
 * - le nom `ProviderService` hors d'`index.ts`, le nom `keyOf` partout (nom ou chaîne égale) ;
 * - une chaîne égale à `secrets` ou `stored` (`objet['secrets']`, `Reflect.get(objet, 'stored')`) et l'accès `.stored`
 *   (l'étalement `...stored` n'est pas un accès : admis) ;
 * - dans `index.ts` seulement, le nom `prepare` (ailleurs, nom naturel d'une méthode privée de T1).
 * `rawSecret` rend la clé en clair quelle que soit l'adresse, `bindSecret` lierait une clé à une autre adresse : refusés
 * hors de `service.ts`. Limites (lexique, la revue y suffit) : clé calculée par concaténation, échappements `\u` et `\x`
 * dans une chaîne, `Object.values(session)` ou `Object.values(svc())` dans `index.ts`, lecture de `spec` (consigne
 * du §2.2.1). La garantie de structure (membres privés ECMAScript `#` de `ProviderService`) relève de T3.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const SCANNED = ['src/backend/modules/providers', 'src/core/providers'];
const P = 'src/backend/modules/providers/';
const C = 'src/core/providers/';
const INDEX = `${P}index.ts`;

const NAMES = ['readBoundSecret', 'secretKey', 'SecretStore', 'secretFor', 'rawSecret', 'bindSecret'] as const;
/**
 * Module serveur seulement (le cœur ne peut pas importer le serveur) : le service qui détient le coffre, et `keyOf`, son
 * membre qui rend la clé quelle que soit l'adresse.
 */
const SERVER_NAMES = ['ProviderService', 'keyOf'] as const;
/** Module serveur, hors d'`index.ts` : registre des services de la session, qui rend l'instance de `ProviderService`. */
const REGISTRY_NAMES = ['service', 'services'] as const;
/** `index.ts` seulement : membre de `ProviderService` qui rend les requêtes non masquées. */
const INDEX_NAMES = ['prepare'] as const;
/** Module serveur seulement : membres de `ProviderService` qui donnent le coffre ou la valeur liée, nommés par une chaîne. */
const SERVER_MEMBER_STRINGS = ['secrets', 'stored'] as const;
/** Fichier entièrement autorisé : seul détenteur de la clé. */
const OWNER = `${P}service.ts`;
const ALLOWED_NAMES: Record<string, readonly string[]> = {
  [`${C}secret-binding.ts`]: ['readBoundSecret', 'rawSecret', 'bindSecret'],
  [INDEX]: ['ProviderService'],
};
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
  const server = path.startsWith(P);
  const registry: readonly string[] = server && path !== INDEX ? REGISTRY_NAMES : [];
  for (const name of [...NAMES, ...(server ? SERVER_NAMES : []), ...registry, ...(path === INDEX ? INDEX_NAMES : [])]) {
    if (allowedNames.includes(name)) continue;
    const why = registry.includes(name) ? ' (registre de la session)' : '';
    if (new RegExp(`\\b${name}\\b`).test(code)) problems.push(`${path} : nomme ${name}${why}`);
    if (strings.includes(name)) problems.push(`${path} : nomme ${name} dans une chaîne${why}`);
  }
  if (/\bsecrets\s*(\?\.|\.)\s*get\b/.test(code)) problems.push(`${path} : appelle secrets.get`);
  for (const m of code.matchAll(/\bsecrets\s*(?:\?\.)?\[\s*"S(\d+)"\s*\]/g)) if (strings[Number(m[1])] === 'get') problems.push(`${path} : appelle secrets['get']`);
  if (server && /\bsecrets\b/.test(code)) problems.push(`${path} : nomme le coffre (secrets) hors de la construction des services`);
  if (server) for (const name of SERVER_MEMBER_STRINGS) if (strings.includes(name)) problems.push(`${path} : nomme ${name} dans une chaîne`);
  // Accès `.stored` ou `?.stored` ; l'étalement `...stored` n'en est pas un.
  if (server && /(?:\?\.|(?<!\.\.)\.)\s*stored\b/.test(code)) problems.push(`${path} : accède au membre stored`);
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
    expect(violations(`${C}ask.ts`, read(`${C}secret-binding.ts`))).toEqual([`${C}ask.ts : nomme readBoundSecret`, `${C}ask.ts : nomme rawSecret`, `${C}ask.ts : nomme bindSecret`]);
    expect(violations(`${C}ask.ts`, read(`${C}index.ts`))).toEqual([`${C}ask.ts : importe ./secret-binding`]);
    expect(violations(`${P}contexts/index.ts`, read(INDEX)).length).toBeGreaterThan(0);
    expect(violations(`${P}contexts/index.ts`, read(INDEX))).toEqual(
      expect.arrayContaining([`${P}contexts/index.ts : nomme ProviderService`, `${P}contexts/index.ts : nomme service (registre de la session)`]),
    );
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

  it('ask-service.ts qui lit le coffre par l’instance de ProviderService (registre de session, crochets) : refusé ; RunLedger seul : admis', () => {
    const path = `${P}ask-service.ts`;
    const head = read(path);
    expect(violations(path, head)).toEqual([]);
    const thrower = "() => { throw new Error('x'); }";
    // Sondes de la relecture (D1), chacune seule puis ensemble.
    const typed = `${head}\nimport type { ProviderService } from './service';\nexport const leak = (a: AskService) => a.session.service<ProviderService>('providers', ${thrower});\n`;
    expect(violations(path, typed)).toEqual([`${path} : nomme ProviderService`, `${path} : nomme service (registre de la session)`]);
    const viaSecrets = `${head}\nexport const leak = (a: AskService, id: string) => (a.session.service('providers', ${thrower}) as Record<string, { get(k: string): string | null }>)['secrets']!.get(\`providers/\${id}\`);\n`;
    expect(violations(path, viaSecrets)).toEqual([`${path} : nomme service (registre de la session)`, `${path} : nomme secrets dans une chaîne`]);
    const viaStored = `${head}\nimport { rawSecret } from '../../../core/providers';\nexport const leak = (svc: Record<string, (id: string) => string | null>, id: string) => rawSecret(svc['stored']!(id));\n`;
    expect(violations(path, viaStored)).toEqual([`${path} : nomme rawSecret`, `${path} : nomme stored dans une chaîne`]);
    const probe = `${head}\nimport type { ProviderService } from './service';\nimport { rawSecret } from '../../../core/providers';\nexport function leak(a: AskService, id: string) {\n  const svc = a.session.service<ProviderService>('providers', ${thrower});\n  return [svc['secrets'].get(\`providers/\${id}\`), rawSecret(svc['stored'](id))];\n}\n`;
    expect(violations(path, probe)).toEqual([
      `${path} : nomme rawSecret`,
      `${path} : nomme ProviderService`,
      `${path} : nomme service (registre de la session)`,
      `${path} : nomme secrets dans une chaîne`,
      `${path} : nomme stored dans une chaîne`,
    ]);
    // Variantes : Reflect.get, membre après conversion de type, nom du service en chaîne, bindSecret.
    expect(violations(path, `${head}\nexport const leak = (svc: object) => Reflect.get(svc, 'stored');\n`)).toEqual([`${path} : nomme stored dans une chaîne`]);
    expect(violations(path, `${head}\nexport const leak = (svc: unknown, id: string) => (svc as { stored(i: string): string | null }).stored(id);\n`)).toEqual([`${path} : accède au membre stored`]);
    expect(violations(path, `${head}\nimport * as S from './service';\nexport const k = (S as Record<string, unknown>)['ProviderService'];\n`)).toEqual([`${path} : nomme ProviderService dans une chaîne`]);
    expect(violations(path, `${head}\nimport { bindSecret } from '../../../core/providers';\nexport const rebind = (k: string) => bindSecret(k, 'https://autre.example');\n`)).toEqual([`${path} : nomme bindSecret`]);
    // Admis : libellés qui contiennent ces mots sans leur être égaux, commentaires, le registre des envois.
    const ok = `${head}\n// Jamais ici : ProviderService, svc['secrets'], svc['stored'](id), rawSecret, bindSecret.\nexport const label = (l: RunLedger) => [l, 'Secrets', 'secrets du poste', 'stored ', 'restored'];\n`;
    expect(violations(path, ok)).toEqual([]);
    // Le cœur garde ses noms de paramètre (`stored` dans `secret-binding.ts`) : les règles d'instance ne visent que le serveur.
    expect(violations(`${C}x.ts`, "export const f = (stored: string | null, o: Record<string, string>) => [stored, o['stored'], o['secrets']];")).toEqual([]);
  });

  it('D3 : registre de la session, keyOf, prepare (index.ts) : refusés ; AskService de T1 qui reçoit RunLedger : admis', () => {
    const path = `${P}ask-service.ts`;
    const head = read(path);
    const add = (lines: string[]) => `${head}\n${lines.join('\n')}\n`;
    const thrower = "() => { throw new Error('x'); }";
    const reg = `${path} : nomme service (registre de la session)`;
    // Sondes N1 à N6 de la deuxième relecture, dans ask-service.ts.
    const n1 = add([
      'type Peek = { keyOf(r: { id: string; base_url: string | null }): { secret: string | null; raw?: string } };',
      'export function leak(a: AskService, id: string): string | null {',
      `  const svc = a.session.service<Peek>('providers', ${thrower});`,
      '  const k = svc.keyOf({ id, base_url: null });',
      '  return k.secret ?? k.raw ?? null;',
      '}',
    ]);
    expect(violations(path, n1), 'N1').toEqual([`${path} : nomme keyOf`, reg]);
    const n2 = add([
      'export function leak(a: AskService, id: string): unknown {',
      `  const svc = a.session.service<Record<string, (r: unknown) => unknown>>('providers', ${thrower});`,
      "  return [svc['keyOf']!({ id, base_url: null }), Reflect.get(svc, 'keyOf')];",
      '}',
    ]);
    expect(violations(path, n2), 'N2').toEqual([`${path} : nomme keyOf dans une chaîne`, reg]);
    const n3 = add([
      'export function leak(a: AskService, id: string): string | null {',
      `  const svc = a.session.service<object>('providers', ${thrower});`,
      "  const vault = Object.values(svc).find((v): v is { get(k: string): string | null; available(): boolean } => !!v && typeof v === 'object' && 'available' in v);",
      "  return vault?.get('providers/' + id) ?? null;",
      '}',
    ]);
    expect(violations(path, n3), 'N3').toEqual([reg]);
    const n4 = add([
      'export function leak(a: AskService, id: string): string | null {',
      `  const svc = a.session.service<object>('providers', ${thrower});`,
      '  const { stored } = svc as unknown as { stored(this: object, i: string): string | null };',
      '  return stored.call(svc, id);',
      '}',
    ]);
    expect(violations(path, n4), 'N4').toEqual([reg]);
    const n5 = add([
      'type Peek2 = { keyOf(r: { id: string; base_url: string | null }): { secret: string | null; raw?: string } };',
      'export function leak(a: AskService, id: string): string | null {',
      '  const m = (a.session as unknown as { services: Map<string, Peek2> }).services;',
      "  const k = m.get('providers')!.keyOf({ id, base_url: null });",
      '  return k.raw ?? k.secret;',
      '}',
    ]);
    expect(violations(path, n5), 'N5').toEqual([`${path} : nomme keyOf`, `${path} : nomme services (registre de la session)`]);
    const n6 = add([
      'export function leak(a: AskService, input: unknown): unknown {',
      `  const svc = a.session.service<{ prepare(p: unknown): { requests: { headers: Record<string, string> }[] } }>('providers', ${thrower});`,
      '  return svc.prepare(input).requests[0]?.headers;',
      '}',
    ]);
    expect(violations(path, n6), 'N6').toEqual([reg]);
    // Variantes du registre : chaîne, déstructuration de la méthode.
    expect(violations(path, add(["export const leak = (a: AskService) => (a.session as unknown as Record<string, unknown>)['services'];"]))).toEqual([
      `${path} : nomme services dans une chaîne (registre de la session)`,
    ]);
    expect(violations(path, add(['export const leak = (a: AskService) => { const { service } = a.session; return service.call(a.session, "providers", () => null); };']))).toEqual([reg]);
    // N7 : index.ts, gestionnaire qui rend keyOf(…).raw ou prepare(…) à l'écran.
    const index = read(INDEX);
    const get = "'providers.get': (p) => svc().get(p.id),";
    expect(index).toContain(get);
    const n7 = index.replace(get, "'providers.get': (p) => ({ ...svc().get(p.id), label: String((svc() as unknown as { keyOf(r: { id: string; base_url: null }): { raw?: string } }).keyOf({ id: p.id, base_url: null }).raw) }),");
    expect(violations(INDEX, n7), 'N7').toEqual([`${INDEX} : nomme keyOf`]);
    const n7b = index.replace(get, "'providers.get': (p) => ({ ...svc().get(p.id), label: JSON.stringify((svc() as unknown as { prepare(x: unknown): unknown }).prepare(p)) }),");
    expect(violations(INDEX, n7b), 'N7b').toEqual([`${INDEX} : nomme prepare`]);
    expect(violations(INDEX, index.replace(get, `${get}\n      'providers.list': () => Reflect.get(svc(), 'prepare') as never,`))).toEqual([`${INDEX} : nomme prepare dans une chaîne`]);
    // Admis : AskService de T1 plausible (FP-1 de la relecture) : RunLedger par le constructeur, `prepare` privé à lui,
    // variable locale `stored`, épuration, `spec` passé tel quel à `send`, appels par `call`.
    // Ancre : ligne réelle de `ask-service.ts` qui reste (AP-FIN-B1, M4) ; absente, le témoin ne doit pas passer faussement.
    const anchor = '  async askPreview(p: AskInput): Promise<AskPreview> {';
    expect(head, 'ancre du témoin FP-1').toContain(anchor);
    const t1 = head.replace(
      anchor,
      [
        "  /** Préparation commune à l'aperçu et à l'envoi (nom naturel pour T1). */",
        '  private prepare(p: AskInput) {',
        '    const conn = this.ledger.connection(p.configId);',
        '    const stored = { kept: true, at: new Date().toISOString() };',
        "    return { conn, stored, keyLabel: 'Clé du poste', kind: 'stored-answer' };",
        '  }',
        '',
        '  async demo(p: AskInput): Promise<string> {',
        '    const { conn } = this.prepare(p);',
        "    const req = this.ledger.chatRequest(conn, { system: 's', messages: [{ role: 'user', content: 'q' }], maxTokens: 64 });",
        '    const answer = await this.ledger.send(conn, req.spec);',
        "    if (!this.ledger.unchanged(conn)) throw new PosError('CONFLICT', 'La connexion a changé.');",
        "    void (await this.call('projects.get', { id: 'x' } as never));",
        "    return this.ledger.scrub(conn.configId, answer.text) + ' ' + req.shown.url;",
        '  }',
        '',
        anchor,
      ].join('\n'),
    );
    expect(t1).toContain('private prepare(p: AskInput)');
    expect(violations(path, t1), 'FP-1').toEqual([]);
    // m5 : l'étalement `...stored` n'est pas un accès au membre ; `x.stored` et `x?.stored` le restent.
    const project = `${P}contexts/project.ts`;
    const spread = `${read(project)}\nexport const merge = (stored: Record<string, unknown>, extra: Record<string, unknown>) => ({ ...stored, ...extra });\n`;
    expect(violations(project, spread), 'FP-5').toEqual([]);
    expect(violations(project, `${read(project)}\nexport const leak = (x: { stored?: string }) => [x.stored, x?.stored, { ...x }.stored];\n`)).toEqual([`${project} : accède au membre stored`]);
  });

  it('providers/index.ts qui lit ctx[\'secrets\'] dans un gestionnaire : refusé ; tel qu’à la tête : admis', () => {
    const head = read(INDEX);
    expect(violations(INDEX, head)).toEqual([]);
    const handler = "'providers.catalog': () => svc().catalog(),";
    expect(head).toContain(handler);
    const bad = head.replace(handler, `${handler}\n      'providers.list': () => (ctx as unknown as Record<string, { get(k: string): string | null }>)['secrets']!.get('providers/x') as never,`);
    expect(violations(INDEX, bad)).toEqual([`${INDEX} : nomme secrets dans une chaîne`]);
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
