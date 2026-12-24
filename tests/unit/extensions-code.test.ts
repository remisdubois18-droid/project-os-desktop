/**
 * Extensions à code (R-17, R-29 ; lot X2 du chantier N) : logique pure — manifeste additif, catalogue et portée des
 * permissions, format de signature — et sonde de l'isolation du processus principal (lecture de `/proc` simulée).
 */
import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { signExtensionManifest, verifyExtensionSignature } from '../../src/backend/modules/extensions/signature';
import * as extensionsCore from '../../src/core/extensions';
import { capabilityPermission, checkArchive, formatFingerprint, parseManifest, parseSignatureFile } from '../../src/core/extensions';
import { PLATFORM_ACTIVATION, WEAKENING_SWITCHES, linuxChecks, parseProcStatus, platformStatus, report, windowsChecks } from '../../src/main/extension-host/probe';

const SHA = 'b'.repeat(64);
const base = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    format: 'project-os/extension',
    formatVersion: 1,
    id: 'exemple.code',
    name: 'Code',
    version: '1.0.0',
    compatibility: { minAppVersion: '0.0.0', formats: {} },
    permissions: ['data.read'],
    contributions: [],
    execution: { entry: 'code/main.js', sha256: SHA, api: 1 },
    ...extra,
  });
const blocking = (text: string) => parseManifest(text).findings.filter((f) => f.severity === 'blocking').map((f) => f.code);

describe('manifeste additif', () => {
  it('extension à code valide : `execution` conservé, aucune alerte « vide », permission du catalogue acceptée', () => {
    const { manifest, findings } = parseManifest(base());
    expect(findings).toEqual([]);
    expect(manifest.execution).toEqual({ entry: 'code/main.js', sha256: SHA, api: 1 });
  });

  it('déclaration du code invalide ou d’une interface plus récente : refus', () => {
    expect(blocking(base({ execution: { entry: 'code/../main.js', sha256: SHA, api: 1 } }))).toEqual(['execution']);
    expect(blocking(base({ execution: { entry: 'main.js', sha256: SHA, api: 1 } }))).toEqual(['execution']);
    expect(blocking(base({ execution: { entry: 'code/main.js', sha256: 'x', api: 1 } }))).toEqual(['execution']);
    expect(blocking(base({ execution: { entry: 'code/main.js', sha256: SHA, api: 1, main: 'x' } }))).toEqual(['execution']);
    expect(blocking(base({ execution: { entry: 'code/main.js', sha256: SHA, api: 2 } }))).toEqual(['compatibility']);
  });

  it('archive : seul le fichier de code déclaré et `extension.sig` sont admis ; code altéré ou absent refusé', () => {
    const { manifest } = parseManifest(base());
    const entry = (name: string, sha: string | null = SHA) => ({ name, size: 1, sha256: sha });
    expect(checkArchive(manifest, [entry('extension.json'), entry('code/main.js'), entry('extension.sig')])).toEqual([]);
    expect(checkArchive(manifest, [entry('extension.json'), entry('code/main.js', 'c'.repeat(64))]).map((f) => f.code)).toEqual(['checksum']);
    expect(checkArchive(manifest, [entry('extension.json')]).map((f) => f.code)).toEqual(['missing_file']);
    expect(checkArchive(manifest, [entry('extension.json'), entry('code/main.js'), entry('code/autre.js')]).map((f) => f.code)).toEqual(['executable']);
    // Extension déclarative : un `.js` reste refusé.
    const { manifest: decl } = parseManifest(base({ execution: undefined, permissions: [] }));
    expect(checkArchive(decl, [entry('extension.json'), entry('code/main.js')]).map((f) => f.code)).toEqual(['executable']);
  });
});

describe('catalogue et portée des permissions', () => {
  it('capacités de lecture seulement ; toute autre capacité inconnue', () => {
    expect(capabilityPermission('items.list')).toBe('data.read');
    expect(capabilityPermission('items.create')).toBeNull();
    expect(capabilityPermission('toString')).toBeNull();
    expect(capabilityPermission('__proto__')).toBeNull();
  });

  it('aucun second modèle de portée : le module Extensions n’exporte plus le sien (CH-35)', () => {
    for (const name of ['scopeAllows', 'allowedTypes', 'scopeText', 'GrantScopeFacts']) expect(extensionsCore).not.toHaveProperty(name);
  });
});

describe('signature', () => {
  it('format lu strictement ; empreinte groupée', () => {
    expect('error' in parseSignatureFile('pas du json')).toBe(true);
    expect('error' in parseSignatureFile('{"format":"project-os/extension-signature","formatVersion":1,"algorithm":"rsa"}')).toBe(true);
    expect(formatFingerprint('ab12cd34')).toBe('AB12 CD34');
  });

  it('Ed25519 : valide, octet modifié, autre clé, clé non Ed25519', () => {
    const { privateKey } = generateKeyPairSync('ed25519');
    const bytes = Buffer.from(base(), 'utf8');
    const sig = signExtensionManifest(bytes, privateKey, 'Éditeur');
    expect(verifyExtensionSignature(bytes, sig)).toMatchObject({ status: 'valid', publisher: 'Éditeur' });
    const altered = Buffer.from(bytes);
    altered[10] = altered[10]! ^ 1;
    expect(verifyExtensionSignature(altered, sig).status).toBe('invalid');
    const other = JSON.parse(sig);
    other.publicKey = Buffer.from(generateKeyPairSync('ed25519').publicKey.export({ format: 'der', type: 'spki' })).toString('base64');
    expect(verifyExtensionSignature(bytes, JSON.stringify(other)).status).toBe('invalid');
    const rsa = JSON.parse(sig);
    rsa.publicKey = Buffer.from(generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey.export({ format: 'der', type: 'spki' })).toString('base64');
    expect(verifyExtensionSignature(bytes, JSON.stringify(rsa))).toMatchObject({ status: 'invalid', message: expect.stringContaining('Ed25519') });
    expect(verifyExtensionSignature(bytes, null).status).toBe('unsigned');
  });
});

describe('sonde de l’isolation (processus principal)', () => {
  const env = { platform: 'linux', noSandboxSwitch: false, uid: 1001 };

  it('disponibilité : plateformes non activées, --no-sandbox, root → indisponible, sans repli', () => {
    expect(platformStatus(env).available).toBe(true);
    expect(platformStatus({ ...env, noSandboxSwitch: true })).toMatchObject({ available: false, reason: expect.stringContaining('--no-sandbox') });
    expect(platformStatus({ ...env, uid: 0 })).toMatchObject({ available: false, reason: expect.stringContaining('root') });
    expect(platformStatus({ ...env, platform: 'win32', uid: undefined })).toMatchObject({ available: false, reason: expect.stringContaining('recette Windows') });
    expect(platformStatus({ ...env, platform: 'darwin' }).available).toBe(false);
    expect(platformStatus({ ...env, platform: 'freebsd' }).available).toBe(false);
    // Toute option qui affaiblit le bac à sable rend l'exécution indisponible.
    for (const sw of WEAKENING_SWITCHES.filter((x) => x !== 'no-sandbox')) {
      expect(platformStatus({ ...env, weakeningSwitches: [sw] }), sw).toMatchObject({ available: false, reason: expect.stringContaining(`--${sw}`) });
    }
    expect(PLATFORM_ACTIVATION.win32!.active).toBe(false);
  });

  it('description de « Proposer des écritures » : dit que la révision doit avoir été lue pendant l’exécution (LN3-1, LN4-5)', async () => {
    const { permissionDef } = await import('../../src/core/extensions/permissions');
    expect(permissionDef('data.write')!.description).toMatch(/révision de l’élément lue par l’extension pendant l’exécution.*« Lire des données »/);
  });

  it('raison d’indisponibilité par plateforme : toujours « aucun repli » (recette Windows et macOS, e2e « Exécution impossible : … aucun repli »)', () => {
    const cases = [
      { ...env, platform: 'win32', uid: undefined },
      { ...env, platform: 'darwin', uid: 501 },
      { ...env, platform: 'freebsd' },
      { ...env, noSandboxSwitch: true },
      { ...env, uid: 0 },
      ...WEAKENING_SWITCHES.filter((x) => x !== 'no-sandbox').map((sw) => ({ ...env, weakeningSwitches: [sw] })),
    ];
    for (const c of cases) {
      const status = platformStatus(c);
      expect(status.available, c.platform).toBe(false);
      // Message rendu par le service : « Exécution impossible : <raison> » (assertions des e2e sur toutes les plateformes).
      expect(`Exécution impossible : ${status.reason}`, JSON.stringify(c)).toMatch(/^Exécution impossible : .*aucun repli/);
    }
    for (const [platform, a] of Object.entries(PLATFORM_ACTIVATION)) if (!a.active) expect(a.reason, platform).toMatch(/aucun repli/);
  });

  it('Linux : comparé au processus principal ; bac à sable actif (valeurs mesurées) vérifié ; --no-sandbox non vérifié', () => {
    const SELF_STATUS = 'Uid:\t1001\nNSpid:\t800\nNoNewPrivs:\t0\nSeccomp:\t0\nSeccomp_filters:\t0\n';
    const SELF_NS: Record<string, string> = { pid: 'pid:[1]', user: 'user:[2]', net: 'net:[4026531833]', root: '/' };
    const io = (status: string, ns: Record<string, string>, self = SELF_STATUS) => ({
      read: (p: string) => (p === '/proc/self/status' ? self : status),
      link: (p: string) => {
        const [, who, kind] = /^\/proc\/([^/]+)\/(?:ns\/)?(\w+)$/.exec(p)!;
        return who === 'self' ? SELF_NS[kind!]! : ns[kind!]!;
      },
    });
    // Valeurs mesurées (utilisateur non root) : espaces pid, user, net propres ; racine = dossier vide (chroot).
    const isolatedNs = { pid: 'pid:[4026532262]', user: 'user:[4026532317]', net: 'net:[4026532266]', root: '/proc/1476/fdinfo' };
    const sandboxed = linuxChecks(855, io('NSpid:\t855\t4\t1\nNoNewPrivs:\t1\nSeccomp:\t2\nSeccomp_filters:\t1\n', isolatedNs));
    expect(report('linux', sandboxed).verified).toBe(true);
    const open = linuxChecks(763, io('NSpid:\t763\nNoNewPrivs:\t1\nSeccomp:\t0\nSeccomp_filters:\t0\n', SELF_NS));
    expect(report('linux', open).verified).toBe(false);
    // Filtres seccomp hérités du processus principal (pas plus) : non vérifié, même avec Seccomp 2.
    const inherited = linuxChecks(9, io('NSpid:\t9\t2\nNoNewPrivs:\t1\nSeccomp:\t2\nSeccomp_filters:\t1\n', isolatedNs, 'Seccomp:\t2\nSeccomp_filters:\t1\n'));
    expect(inherited.find((c) => c.name === 'Filtres seccomp propres au processus isolé')!.ok).toBe(false);
    // Un seul espace partagé (utilisateur) ou la racine du poste suffit à refuser.
    const sharedUser = linuxChecks(9, io('NSpid:\t9\t2\nNoNewPrivs:\t1\nSeccomp:\t2\nSeccomp_filters:\t1\n', { ...isolatedNs, user: SELF_NS.user! }));
    expect(sharedUser.filter((c) => !c.ok).map((c) => c.name)).toEqual(['Espace de noms utilisateur distinct']);
    const hostRoot = linuxChecks(9, io('NSpid:\t9\t2\nNoNewPrivs:\t1\nSeccomp:\t2\nSeccomp_filters:\t1\n', { ...isolatedNs, root: '/' }));
    expect(hostRoot.filter((c) => !c.ok).map((c) => c.name)).toEqual(['Racine de fichiers isolée (chroot, aucun fichier du poste)']);
    // Illisible : non vérifié.
    const unreadable = linuxChecks(1, { read: () => { throw new Error('EACCES'); }, link: () => '' });
    expect(report('linux', unreadable).verified).toBe(false);
    expect(parseProcStatus('Seccomp:\t2\nSeccomp_filters:\t3\n')).toEqual({ seccomp: '2', seccompFilters: 3, noNewPrivs: null, nspid: [] });
  });

  it('Windows : bac à sable et niveau d’intégrité exigés', () => {
    expect(report('win32', windowsChecks({ sandboxed: true, integrityLevel: 'untrusted' })).verified).toBe(true);
    expect(report('win32', windowsChecks({ sandboxed: false, integrityLevel: 'medium' })).verified).toBe(false);
    expect(report('win32', windowsChecks(undefined)).verified).toBe(false);
    expect(report('win32', []).verified).toBe(false);
  });
});

describe('classification des adresses résolues (network.hosts, fichier unique)', () => {
  it('publique, locale, interdite ; IPv4 incorporée dans IPv6 ; illisible refusée', async () => {
    const { classifyAddress, addressRefusal } = await import('../../src/core/extensions/addresses');
    const cases: [string, string | null][] = [
      ['93.184.216.34', 'public'],
      ['127.0.0.1', 'loopback'],
      ['10.1.2.3', 'private'],
      ['172.16.0.1', 'private'],
      ['172.32.0.1', 'public'],
      ['192.168.1.1', 'private'],
      ['169.254.169.254', 'link_local'],
      ['100.64.0.1', 'shared'],
      ['0.0.0.0', 'forbidden'],
      ['224.0.0.1', 'forbidden'],
      ['255.255.255.255', 'forbidden'],
      ['::1', 'loopback'],
      ['::', 'forbidden'],
      ['fd12:3456::1', 'private'],
      ['fe80::1%eth0', 'link_local'],
      ['::ffff:10.0.0.1', 'private'],
      ['::ffff:169.254.169.254', 'link_local'],
      ['64:ff9b::7f00:1', 'loopback'],
      ['2002:0a00:0001::1', 'private'],
      ['2606:4700:4700::1111', 'public'],
      ['[::1]', 'loopback'],
      ['example.org', null],
      ['1.2.3', null],
    ];
    for (const [a, c] of cases) expect(classifyAddress(a), a).toBe(c);
    // M2-N-7 : formes qui portent une IPv4 locale, préfixes propres au réseau et tunnels : jamais « public ».
    const m2n7: [string, string][] = [
      ['::ffff:0:7f00:1', 'loopback'], // IPv4 traduite (RFC 2765)
      ['::ffff:0:10.0.0.1', 'private'],
      ['::ffff:0:a9fe:a9fe', 'link_local'],
      ['64:ff9b::a9fe:a9fe', 'link_local'], // NAT64 bien connu (RFC 6052)
      ['64:ff9b:1::7f00:1', 'loopback'], // NAT64 à usage local (RFC 8215)
      ['64:ff9b:1::5db8:d822', 'private'], // IPv4 publique portée par un préfixe local : jamais publique
      ['2001:0:4136:e378:8000:63bf:3fff:fdd2', 'forbidden'], // Teredo (RFC 4380)
      ['fec0::1', 'private'], // site local obsolète (RFC 3879)
      ['feff::1', 'private'],
    ];
    for (const [a, c] of m2n7) expect(classifyAddress(a), a).toBe(c);
    expect(addressRefusal('::ffff:0:7f00:1', false)).toContain('boucle locale');
    expect(addressRefusal('2001:0:4136:e378:8000:63bf:3fff:fdd2', true)).toContain('non joignable');
    // Limite : 2001:db8 reste « documentation », 2001:4860 (hors Teredo) reste public.
    expect(classifyAddress('2001:4860:4860::8888')).toBe('public');
    expect(addressRefusal('93.184.216.34', false)).toBeNull();
    expect(addressRefusal('10.0.0.1', false)).toContain('adresse privée');
    expect(addressRefusal('10.0.0.1', true)).toBeNull();
    expect(addressRefusal('0.0.0.0', true)).toContain('non joignable');
    expect(addressRefusal('pas-une-adresse', true)).toContain('illisible');
  });
});

describe('plan d’installation : parties illisibles d’un modèle (L-5)', () => {
  it('affichées en « attention », la remarque qui les répète est écartée', async () => {
    const { buildInstallPlan } = await import('../../src/core/extensions/plan');
    const manifest = parseManifest(
      JSON.stringify({
        format: 'project-os/extension',
        formatVersion: 1,
        id: 'exemple.modele',
        name: 'Modèle',
        version: '1.0.0',
        compatibility: { minAppVersion: '0.0.0', formats: {} },
        contributions: [{ id: 'modele-1', kind: 'template', file: 'templates/m.odt', sha256: SHA, name: 'Fiche' }],
      }),
    ).manifest;
    const plan = buildInstallPlan({
      manifest,
      installed: null,
      methods: [],
      templates: [
        {
          contributionId: 'modele-1',
          readError: null,
          existingTemplateId: null,
          inspection: {
            slots: 1,
            problems: [],
            identifying: [],
            remarks: [{ code: 'unreadable_part' as never, message: 'Partie illisible : Basic/m.xml' }],
            unreadable: [{ part: 'Basic/m.xml', reason: 'XML mal formé', metadata: false }],
          },
        },
      ],
    });
    const codes = plan.findings.map((f) => f.code);
    expect(codes).toContain('template_unreadable');
    expect(codes).not.toContain('template_notice');
    expect(plan.findings.find((f) => f.code === 'template_unreadable')!.message).toContain('Basic/m.xml (XML mal formé)');
    expect(plan.contributions[0]!.action).toBe('add');
  });

  it('partie illisible qui peut porter des métadonnées : constat BLOQUANT, contribution refusée (M2-N-3)', async () => {
    const { buildInstallPlan } = await import('../../src/core/extensions/plan');
    const manifest = parseManifest(
      JSON.stringify({
        format: 'project-os/extension',
        formatVersion: 1,
        id: 'exemple.modele',
        name: 'Modèle',
        version: '1.0.0',
        compatibility: { minAppVersion: '0.0.0', formats: {} },
        contributions: [{ id: 'modele-1', kind: 'template', file: 'templates/m.odt', sha256: SHA, name: 'Fiche' }],
      }),
    ).manifest;
    const plan = buildInstallPlan({
      manifest,
      installed: null,
      methods: [],
      templates: [
        {
          contributionId: 'modele-1',
          readError: null,
          existingTemplateId: null,
          inspection: { slots: 1, problems: [], identifying: [], unreadable: [{ part: 'meta.xml', reason: 'XML mal formé', metadata: true }] },
        },
      ],
    });
    const f = plan.findings.find((x) => x.code === 'template_unreadable_metadata')!;
    expect(f.severity).toBe('blocking');
    expect(f.message).toContain('Retrait des métadonnées identifiantes impossible');
    expect(f.message).toContain('la partie meta.xml est illisible (XML mal formé)');
    expect(plan.contributions[0]!.action).toBe('refused');
  });
});

describe('durée maximale suspendue pendant l’attente d’une personne (M2-N-4)', () => {
  it('attente non comptée, calcul compté pendant la pause, reprise, mesure absente : aucune suspension', async () => {
    const { PausableDeadline } = await import('../../src/main/extension-host/deadline');
    vi.useFakeTimers();
    try {
      let now = 0;
      let cpu: number | null = 0;
      let expired = 0;
      const d = new PausableDeadline(10_000, () => expired++, () => cpu, () => now, 250);
      d.start();
      now = 4_000;
      vi.advanceTimersByTime(4_000);
      const resume = d.pause();
      // 30 s d'attente sans calcul : rien n'expire.
      now = 34_000;
      vi.advanceTimersByTime(30_000);
      expect(expired).toBe(0);
      expect(d.remainingMs()).toBe(6_000);
      // 1 s de calcul pendant la pause : décompté.
      cpu = 1;
      resume();
      resume(); // sans effet au second appel
      expect(d.remainingMs()).toBe(5_000);
      now += 4_999;
      vi.advanceTimersByTime(4_999);
      expect(expired).toBe(0);
      vi.advanceTimersByTime(2);
      expect(expired).toBe(1);

      // Calcul sans fin pendant la pause : expire au bout du budget de calcul, même sans reprise.
      now = 0;
      cpu = 0;
      expired = 0;
      const e = new PausableDeadline(10_000, () => expired++, () => cpu, () => now, 250);
      e.start();
      e.pause();
      cpu = 9.9;
      vi.advanceTimersByTime(250);
      expect(expired).toBe(0);
      cpu = 10.1;
      vi.advanceTimersByTime(250);
      expect(expired).toBe(1);

      // Calcul non mesurable : la pause n'a aucun effet (jamais d'exécution non bornée).
      expired = 0;
      const f = new PausableDeadline(10_000, () => expired++, () => null, () => 0, 250);
      f.start();
      f.pause();
      vi.advanceTimersByTime(10_001);
      expect(expired).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

type TemplateFacts = import('../../src/core/extensions/plan').TemplateFacts;

describe('plan d’installation : contenu actif signalé par L, quel que soit le format (LIV-20260928-1410-N)', () => {
  // Suffixes admis sur cet assemblage (les classeurs et présentations de L arrivent avec sa mission 2) : la décision du
  // plan ne dépend pas du format, seulement de ce que signale l'inspection.
  it('liste `activeContent` ou seule remarque `active_content` : constat bloquant, contribution refusée', async () => {
    const { buildInstallPlan } = await import('../../src/core/extensions/plan');
    const cases: [string, NonNullable<TemplateFacts['inspection']>][] = [
      ['templates/p.odt', { slots: 0, problems: [], identifying: [], activeContent: ['action « programme » sur une diapositive'] }],
      ['templates/c.docx', { slots: 0, problems: [], identifying: [], remarks: [{ code: 'active_content' as never, message: 'Contenu actif : lien DDE dans une feuille' }] }],
    ];
    for (const [file, inspection] of cases) {
      const manifest = parseManifest(
        JSON.stringify({
          format: 'project-os/extension',
          formatVersion: 1,
          id: 'exemple.modele',
          name: 'Modèle',
          version: '1.0.0',
          compatibility: { minAppVersion: '0.0.0', formats: {} },
          contributions: [{ id: 'modele-1', kind: 'template', file, sha256: SHA, name: 'Modèle' }],
        }),
      ).manifest;
      const plan = buildInstallPlan({ manifest, installed: null, methods: [], templates: [{ contributionId: 'modele-1', readError: null, existingTemplateId: null, inspection }] });
      const f = plan.findings.find((x) => x.code === 'template_active_content');
      expect(f?.severity, file).toBe('blocking');
      expect(plan.contributions[0]!.action, file).toBe('refused');
      expect(plan.findings.map((x) => x.code), file).not.toContain('template_notice');
    }
  });
});

describe('textes d’accord : « origine (local) » (M2R1-N-2) ; message de durée neutre sans mesure (M2R1-N-5)', () => {
  it('grantText et grantHostsText ; drapeau « calcul » seulement après une pause mesurée', async () => {
    const { grantText, grantHostsText } = await import('../../src/core/extensions/permissions');
    const hosts = [{ origin: 'https://a.exemple.org', local: false }, { origin: 'https://nas.exemple.lan', local: true }];
    expect(grantHostsText(hosts)).toBe('https://a.exemple.org, https://nas.exemple.lan (local)');
    expect(grantText({ scopeText: 'tout l’Espace de travail', hosts })).toBe('tout l’Espace de travail ; hôtes : https://a.exemple.org, https://nas.exemple.lan (local)');
    expect(grantText({ scopeText: 'projet X', hosts: null })).toBe('projet X');
    const { PausableDeadline } = await import('../../src/main/extension-host/deadline');
    vi.useFakeTimers();
    try {
      const flags: string[] = [];
      const unmeasured = new PausableDeadline(1000, (c) => flags.push(c), () => null, () => 0, 50);
      unmeasured.start();
      unmeasured.pause();
      vi.advanceTimersByTime(1001);
      let cpu: number | null = 0;
      const measured = new PausableDeadline(1000, (c) => flags.push(c), () => cpu, () => 0, 50);
      measured.start();
      measured.pause();
      cpu = 2;
      vi.advanceTimersByTime(50);
      // Pause mesurée puis reprise, et expiration hors pause (essai U5 de la revue) : « attente non comptée », pas « calcul ».
      let now = 0;
      cpu = 0;
      const resumed = new PausableDeadline(1000, (c) => flags.push(c), () => cpu, () => now, 50);
      resumed.start();
      const resume = resumed.pause();
      cpu = 0.3;
      now = 5000;
      resume();
      now += 700;
      vi.advanceTimersByTime(700);
      // Mesure perdue pendant la pause : arrêt immédiat, par prudence.
      cpu = 0;
      const lost = new PausableDeadline(1000, (c) => flags.push(c), () => cpu, () => 0, 50);
      lost.start();
      lost.pause();
      cpu = null;
      vi.advanceTimersByTime(50);
      expect(flags).toEqual(['elapsed', 'paused', 'paused', 'lost']);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('élargissement jugé sur la version en service (M2R1-N-1 ; MQ2, MQ5)', () => {
  it('non déclarée en service, déclarée non locale, version en service absente : élargie ; déjà locale : non', async () => {
    const { widenedOrigins } = await import('../../src/backend/modules/extensions/grant-hosts');
    const m = (hosts: { origin: string; local: boolean }[]) => ({ network: { hosts } }) as unknown as Parameters<typeof widenedOrigins>[1];
    const A = 'https://a.exemple.org';
    const B = 'https://b.exemple.org';
    const next = m([{ origin: A, local: true }, { origin: B, local: true }]);
    const granted = [{ origin: A, local: false }, { origin: B, local: true }];
    // A non déclarée par la version en service (MQ2), B déclarée non locale : les deux élargies, accord local ou non.
    expect(widenedOrigins(m([{ origin: B, local: false }]), next, granted)).toEqual([A, B]);
    // Version en service absente ou illisible (MQ5) : aucune déclaration présumée « local ».
    expect(widenedOrigins(null, next, granted)).toEqual([A, B]);
    // Déjà « local » en service : rien (A8).
    expect(widenedOrigins(m([{ origin: A, local: true }, { origin: B, local: true }]), next, granted)).toEqual([]);
    // Le paquet ne déclare pas « local » : rien.
    expect(widenedOrigins(null, m([{ origin: A, local: false }]), granted)).toEqual([]);
    expect(widenedOrigins(null, next, null)).toEqual([]);
  });
});

describe('message de durée : pause non mesurée et mesure perdue (M2R3-N-3)', () => {
  it('U8 : pause mesurée puis pause non mesurée → message neutre ; U9 : absence passagère lue hors sondage → pas « perdue »', async () => {
    const { PausableDeadline } = await import('../../src/main/extension-host/deadline');
    vi.useFakeTimers();
    try {
      const kinds: string[] = [];
      let cpu: number | null = 0;
      let now = 0;
      const u8 = new PausableDeadline(1000, (k) => kinds.push(k), () => cpu, () => now, 50);
      u8.start();
      u8.pause()();
      cpu = null;
      u8.pause();
      now = 1000;
      vi.advanceTimersByTime(1000);
      cpu = 0;
      now = 0;
      const u9 = new PausableDeadline(1000, (k) => kinds.push(k), () => cpu, () => now, 50);
      u9.start();
      const resume = u9.pause();
      cpu = null;
      expect(u9.remainingMs()).toBe(-Infinity);
      cpu = 0.1;
      resume();
      now = 900;
      vi.advanceTimersByTime(900);
      expect(kinds).toEqual(['elapsed', 'paused']);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('mesure perdue au moment de la reprise (M2R4-N-2 : S8)', () => {
  it('reprise sans mesure : « lost », arrêt immédiat', async () => {
    const { PausableDeadline } = await import('../../src/main/extension-host/deadline');
    vi.useFakeTimers();
    try {
      const kinds: string[] = [];
      let cpu: number | null = 0;
      const d = new PausableDeadline(1000, (k) => kinds.push(k), () => cpu, () => 0, 10_000);
      d.start();
      const resume = d.pause();
      cpu = null;
      resume();
      vi.advanceTimersByTime(1);
      expect(kinds).toEqual(['lost']);
    } finally {
      vi.useRealTimers();
    }
  });
});
