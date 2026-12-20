/**
 * Audit du 18/12/2026, chantier S6 (RES-01) : l'empreinte SHA-256 d'un installateur remis est publiée dans la page
 * « v<version> » des publications GitHub du dépôt (écriture réservée au propriétaire), pas seulement dans le paquet des
 * morceaux. Dépôts git jetables (un dépôt nu sert d'« origin ») ; l'API GitHub est simulée : rien n'est publié.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { addLine, installerName, lineOf, newBody, pageOf, publishedHashes, publierEmpreinte } from '../../scripts/empreinte-remise.mjs';
import { SOURCES_REPO } from '../../scripts/publier-sources-tierces.mjs';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const H1 = 'A'.repeat(64);
const H2 = 'b'.repeat(64);

describe('texte de la publication des empreintes', () => {
  it('nom, page, ligne au format sha256sum (majuscules), relecture', () => {
    expect(installerName('0.9.2')).toBe('Project-OS-Setup-0.9.2.exe');
    expect(installerName('0.9.2', 'complet')).toBe('Project-OS-Setup-0.9.2-complet.exe');
    expect(pageOf('0.9.2')).toBe(`https://github.com/${SOURCES_REPO}/releases/tag/v0.9.2`);
    expect(lineOf('x.exe', H2)).toBe(`${'B'.repeat(64)}  x.exe`);
    const body = newBody('0.9.2', 'Project-OS-Setup-0.9.2.exe', H1);
    expect(body).toContain('Get-FileHash');
    expect([...publishedHashes(body)]).toEqual([['Project-OS-Setup-0.9.2.exe', H1]]);
  });

  it('ajout d’un second installateur dans le bloc existant ; même empreinte : rien à écrire ; autre empreinte : conflit', () => {
    const body = newBody('0.9.2', 'Project-OS-Setup-0.9.2.exe', H1);
    const added = addLine(body, 'Project-OS-Setup-0.9.2-complet.exe', H2);
    expect(added.body).not.toBeNull();
    expect([...publishedHashes(added.body)]).toEqual([
      ['Project-OS-Setup-0.9.2.exe', H1],
      ['Project-OS-Setup-0.9.2-complet.exe', H2.toUpperCase()],
    ]);
    expect(added.body!.trimEnd().endsWith('```')).toBe(true);
    expect(addLine(body, 'Project-OS-Setup-0.9.2.exe', H1.toLowerCase())).toEqual({ body: null });
    expect(addLine(body, 'Project-OS-Setup-0.9.2.exe', H2)).toEqual({ conflict: H1 });
    // Même nom écrit deux fois avec deux empreintes (retouche à la main) : conflit, même si la bonne vient en dernier.
    const double = `${body}\n\`\`\`\n${H2.toUpperCase()}  Project-OS-Setup-0.9.2.exe\n${H1}  Project-OS-Setup-0.9.2.exe\n\`\`\`\n`;
    expect(publishedHashes(double).get('Project-OS-Setup-0.9.2.exe')).toBeNull();
    expect(addLine(double, 'Project-OS-Setup-0.9.2.exe', H1)).toEqual({ conflict: 'plusieurs empreintes différentes' });
    // Un autre bloc ajouté après celui des empreintes : la ligne va dans le bloc des empreintes.
    const autre = `${body}\nExemple :\n\`\`\`\nGet-FileHash x\n\`\`\`\n`;
    const ajout = addLine(autre, 'Project-OS-Setup-0.9.2-complet.exe', H2).body!;
    expect(ajout).toContain(`${H1}  Project-OS-Setup-0.9.2.exe\n${H2.toUpperCase()}  Project-OS-Setup-0.9.2-complet.exe\n\`\`\``);
    expect(ajout.endsWith('Get-FileHash x\n```\n')).toBe(true);
    // Texte écrit à la main sans bloc : un bloc neuf est ajouté à la fin.
    const free = addLine('Notes du propriétaire.', 'Project-OS-Setup-0.9.2.exe', H1);
    expect(free.body).toBe(`Notes du propriétaire.\n\n\`\`\`\n${H1}  Project-OS-Setup-0.9.2.exe\n\`\`\`\n`);
  });
});

/** Dépôt de travail, son « origin » nu, un installateur factice et l'étiquette v0.9.2 publiée. */
function setup(opts: { tag?: boolean } = {}) {
  const root = mkdtempSync(join(tmpdir(), 's6-empreinte-'));
  dirs.push(root);
  const bare = join(root, 'origin.git');
  spawnSync('git', ['init', '-q', '--bare', '-b', 'main', bare]);
  const d = join(root, 'travail');
  spawnSync('git', ['clone', '-q', bare, d]);
  const g = (args: string[]) => spawnSync('git', args, { cwd: d, encoding: 'utf8' });
  g(['config', 'user.email', 'essai@example.invalid']);
  g(['config', 'user.name', 'Essai']);
  g(['config', 'commit.gpgsign', 'false']);
  g(['checkout', '-q', '-b', 'main']);
  writeFileSync(join(d, 'package.json'), JSON.stringify({ version: '0.9.2' }));
  writeFileSync(join(d, '.gitignore'), 'release/\n');
  g(['add', '.']);
  g(['commit', '-q', '-m', 'premier']);
  g(['push', '-q', 'origin', 'main']);
  if (opts.tag !== false) {
    g(['tag', 'v0.9.2']);
    g(['push', '-q', 'origin', 'refs/tags/v0.9.2']);
  }
  mkdirSync(join(d, 'release'));
  const installer = Buffer.from('installateur factice');
  writeFileSync(join(d, 'release', 'Project-OS-Setup-0.9.2.exe'), installer);
  writeFileSync(join(d, 'release', 'Project-OS-Setup-0.9.2-complet.exe'), Buffer.from('installateur complet factice'));
  const hash = createHash('sha256').update(installer).digest('hex').toUpperCase();
  return { d, g, hash };
}

type Release = { id: number; tag_name: string; body: string; draft: boolean };
/** API GitHub simulée : publications en mémoire ; `fail` force un refus de l'écriture. */
function fakeApi(opts: { releases?: Release[]; fail?: 'POST' | 'PATCH' } = {}) {
  const releases = opts.releases ?? [];
  const calls: string[] = [];
  const api = async (method: string, url: string, token: string, body?: any) => {
    calls.push(`${method} ${url.replace(`https://api.github.com/repos/${SOURCES_REPO}`, '')}`);
    expect(token).toBe('jeton-essai');
    if (opts.fail === method) return { ok: false, status: 403 };
    const byTag = /\/releases\/tags\/(.+)$/.exec(url);
    if (method === 'GET' && byTag) {
      const r = releases.find((x) => x.tag_name === byTag[1]);
      return r ? { ok: true, status: 200, json: structuredClone(r) } : { ok: false, status: 404 };
    }
    if (method === 'POST') {
      const r = { id: releases.length + 1, tag_name: body.tag_name, body: body.body, draft: body.draft };
      releases.push(r);
      expect(body.make_latest).toBe('false');
      return { ok: true, status: 201, json: r };
    }
    if (method === 'PATCH') {
      const r = releases.find((x) => url.endsWith(`/releases/${x.id}`))!;
      r.body = body.body;
      return { ok: true, status: 200, json: r };
    }
    return { ok: false, status: 404 };
  };
  return { api, calls, releases };
}

function fx(d: string, g: (args: string[]) => ReturnType<typeof spawnSync>, api: ReturnType<typeof fakeApi>['api'], over: Record<string, unknown> = {}) {
  return {
    edition: 'leger' as const,
    env: {},
    git: (args: string[]) => {
      const r = g(args);
      return { status: r.status, stdout: String(r.stdout ?? ''), error: r.error };
    },
    readFile: (p: string) => readFileSync(join(d, p)),
    writeFile: (p: string, t: string) => writeFileSync(join(d, p), t),
    exists: (p: string) => existsSync(join(d, p)),
    token: () => 'jeton-essai',
    api,
    ...over,
  };
}

describe('publication de l’empreinte après la remise (npm run dist:win)', () => {
  it('crée la publication v<version>, écrit le .sha256 à côté de l’installateur, relit la page', async () => {
    const { d, g, hash } = setup();
    const a = fakeApi();
    const r = await publierEmpreinte(fx(d, g, a.api));
    expect(r.messages.join('\n')).toContain(`Empreinte publiée et relue : ${pageOf('0.9.2')}`);
    expect(r.code).toBe(0);
    expect(readFileSync(join(d, 'release', 'Project-OS-Setup-0.9.2.exe.sha256'), 'utf8')).toBe(`${hash}  Project-OS-Setup-0.9.2.exe\n`);
    expect(a.calls).toEqual(['GET /releases/tags/v0.9.2', 'POST /releases', 'GET /releases/tags/v0.9.2']);
    expect(publishedHashes(a.releases[0]!.body).get('Project-OS-Setup-0.9.2.exe')).toBe(hash);
    // Relancée : rien n'est réécrit.
    const again = await publierEmpreinte(fx(d, g, a.api));
    expect(again.code).toBe(0);
    expect(a.calls.slice(3)).toEqual(['GET /releases/tags/v0.9.2', 'GET /releases/tags/v0.9.2']);
    // Installateur complet de la même version : ajouté à la même page.
    const complet = await publierEmpreinte(fx(d, g, a.api, { edition: 'complet' }));
    expect(complet.code).toBe(0);
    expect([...publishedHashes(a.releases[0]!.body).keys()]).toEqual(['Project-OS-Setup-0.9.2.exe', 'Project-OS-Setup-0.9.2-complet.exe']);
  });

  it('une autre empreinte déjà publiée sous ce nom : refus, rien n’est remplacé', async () => {
    const { d, g } = setup();
    const body = newBody('0.9.2', 'Project-OS-Setup-0.9.2.exe', H1);
    const a = fakeApi({ releases: [{ id: 7, tag_name: 'v0.9.2', body, draft: false }] });
    const r = await publierEmpreinte(fx(d, g, a.api));
    expect(r.code).toBe(1);
    expect(r.messages.join('\n')).toContain(`Une autre empreinte est déjà publiée pour Project-OS-Setup-0.9.2.exe (${H1})`);
    expect(r.messages.join('\n')).toContain('Ne remettez pas cet installateur avant que son empreinte soit publiée');
    expect(a.releases[0]!.body).toBe(body);
  });

  it('sans jeton, écriture refusée, étiquette non publiée : code d’échec et consigne de ne pas remettre', async () => {
    const sansJeton = setup();
    const a = fakeApi();
    const r = await publierEmpreinte(fx(sansJeton.d, sansJeton.g, a.api, { token: () => null }));
    expect(r.code).toBe(1);
    expect(r.messages[0]).toBe(`Empreinte SHA-256 de Project-OS-Setup-0.9.2.exe : ${sansJeton.hash} (écrite dans release/Project-OS-Setup-0.9.2.exe.sha256).`);
    expect(r.messages.join('\n')).toContain('Aucun jeton d’écriture GitHub');
    expect(a.calls).toEqual([]);

    const refus = await publierEmpreinte(fx(sansJeton.d, sansJeton.g, fakeApi({ fail: 'POST' }).api));
    expect(refus.code).toBe(1);
    expect(refus.messages.join('\n')).toContain('Création de la publication v0.9.2 refusée (réponse 403)');

    const sansEtiquette = setup({ tag: false });
    const b = fakeApi();
    const t = await publierEmpreinte(fx(sansEtiquette.d, sansEtiquette.g, b.api));
    expect(t.code).toBe(1);
    expect(t.messages.join('\n')).toContain("L'étiquette v0.9.2 publiée ne désigne pas le commit construit (absente)");
    expect(b.calls).toEqual([]);
  });

  it('paquet de recette, copie de travail modifiée : rien n’est publié ; installateur absent : échec', async () => {
    const { d, g } = setup();
    const a = fakeApi();
    expect(await publierEmpreinte(fx(d, g, a.api, { env: { POS_DIST_RECETTE: '1' } }))).toEqual({ code: 0, messages: ['Paquet de recette : aucune empreinte publiée (il n’est jamais remis).'] });
    writeFileSync(join(d, 'package.json'), JSON.stringify({ version: '0.9.2', modifie: true }));
    const dirty = await publierEmpreinte(fx(d, g, a.api));
    expect(dirty).toMatchObject({ code: 0 });
    expect(dirty.messages[0]).toContain('aucune empreinte publiée');
    g(['checkout', '-q', '--', 'package.json']);
    rmSync(join(d, 'release', 'Project-OS-Setup-0.9.2.exe'));
    expect(await publierEmpreinte(fx(d, g, a.api))).toEqual({ code: 1, messages: ['release/Project-OS-Setup-0.9.2.exe introuvable : aucune empreinte publiée.'] });
    expect(a.calls).toEqual([]);
  });

  it('npm run dist:win et dist:win:complet enchaînent la publication après l’étiquette', () => {
    const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts as Record<string, string>;
    expect(scripts['dist:win']).toMatch(/version-remise\.mjs etiqueter && node scripts\/empreinte-remise\.mjs$/);
    expect(scripts['dist:win:complet']).toMatch(/version-remise\.mjs etiqueter && node scripts\/empreinte-remise\.mjs complet$/);
  });
});
