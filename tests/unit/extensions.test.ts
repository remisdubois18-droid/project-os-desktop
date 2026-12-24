/** Extensions déclaratives (UC-38) : manifeste, compatibilité, contrôle de l'archive, plan d'installation. */
import { describe, expect, it } from 'vitest';
import type { PackPreview } from '../../src/core/contracts/api/studio';
import { METHOD_STATUS_LABELS } from '../../src/renderer/features/extensions/labels';
import {
  buildInstallPlan,
  checkArchive,
  checkCompatibility,
  boundedContributionId,
  checkNewManifestFields,
  checkPlannedEntries,
  uniqueContributionIds,
  deprecationReason,
  installMode,
  isSafeEntryName,
  normalizeAppVersion,
  parseManifest,
  serializeManifest,
  type MethodFacts,
} from '../../src/core/extensions';

const SHA = 'a'.repeat(64);
const SHA2 = 'b'.repeat(64);

function manifest(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    format: 'project-os/extension',
    formatVersion: 1,
    id: 'exemple.suivi',
    name: 'Suivi (exemple)',
    version: '1.0.0',
    description: 'Démonstration',
    publisher: null,
    license: 'MIT',
    compatibility: { minAppVersion: '0.3.0', formats: { 'project-os/method-pack': 1 } },
    permissions: [],
    contributions: [
      { id: 'm1', kind: 'method', file: 'methods/suivi.json', sha256: SHA, name: 'Suivi' },
      { id: 't1', kind: 'template', file: 'templates/synthese.docx', sha256: SHA2, name: 'Synthèse' },
    ],
    ...overrides,
  };
}

const parse = (m: Record<string, unknown>) => parseManifest(JSON.stringify(m));
const codes = (f: { code: string; severity: string }[], severity = 'blocking') => f.filter((x) => x.severity === severity).map((x) => x.code);

describe('manifeste « project-os/extension » v1', () => {
  it('manifeste valide : normalisé, sans constat, et relu à l’identique après sérialisation', () => {
    const { manifest: m, findings } = parse(manifest());
    expect(findings).toEqual([]);
    expect(m).toMatchObject({ id: 'exemple.suivi', version: '1.0.0', license: 'MIT', permissions: [] });
    expect(m.contributions.map((c) => c.kind)).toEqual(['method', 'template']);
    expect(parseManifest(serializeManifest(m)).manifest).toEqual(m);
  });

  it('refuse un fichier qui n’est pas un manifeste d’extension, un format plus récent, une structure mal formée', () => {
    expect(() => parseManifest('pas du json')).toThrow(/JSON/);
    expect(() => parse({ format: 'project-os/method-pack' })).toThrow(/n’est pas une extension/);
    expect(() => parse(manifest({ formatVersion: 2 }))).toThrow(/plus récent/);
    const { contributions: _c, ...withoutContributions } = manifest();
    expect(() => parse(withoutContributions)).toThrow(/mal formé/);
    expect(() => parse(manifest({ compatibility: {} }))).toThrow(/mal formé/);
  });

  it('champs obligatoires et semver : identifiant, nom, version, version minimale', () => {
    expect(codes(parse(manifest({ id: 'Mauvais Id' })).findings)).toContain('id');
    expect(codes(parse(manifest({ name: '  ' })).findings)).toContain('name');
    expect(codes(parse(manifest({ version: '1.0' })).findings)).toContain('version');
    expect(codes(parse(manifest({ version: 'v1.0.0' })).findings)).toContain('version');
    expect(codes(parse(manifest({ compatibility: { minAppVersion: 'dernière' } })).findings)).toContain('compatibility_invalid');
  });

  it('licence non SPDX signalée sans bloquer ; permissions demandées refusées (aucune en v1)', () => {
    const lic = parse(manifest({ license: 'libre pour tous !' }));
    expect(codes(lic.findings, 'warning')).toEqual(['license']);
    expect(codes(lic.findings)).toEqual([]);
    const perm = parse(manifest({ permissions: ['network'] }));
    expect(codes(perm.findings)).toEqual(['permission']);
    expect(perm.findings[0]!.message).toContain('network');
    expect(perm.manifest.permissions).toEqual(['network']);
  });

  it('refuse une contribution exécutable avec une explication (R-17)', () => {
    const script = parse(manifest({ contributions: [{ id: 's', kind: 'script', file: 'scripts/installer.js', sha256: SHA }] }));
    expect(codes(script.findings)).toEqual(['executable']);
    expect(script.findings[0]!.message).toMatch(/ne peut apporter que du contenu/);
    // Référence de gouvernance interne en commentaire seulement (C-I-12).
    expect(script.findings[0]!.message).not.toContain('R-17');
    expect(script.findings[0]!.message).toMatch(/champ « execution »/);
    expect(script.manifest.contributions).toEqual([]);
    // Nature connue mais champ de code : refusée aussi.
    const hook = parse(manifest({ contributions: [{ id: 'm', kind: 'method', file: 'methods/a.json', sha256: SHA, main: 'index.js' }] }));
    expect(codes(hook.findings)).toEqual(['executable']);
    // Code déclaré au niveau du manifeste.
    expect(codes(parse(manifest({ main: 'dist/index.js' })).findings)).toEqual(['executable']);
    expect(codes(parse(manifest({ scripts: { postinstall: 'x' } })).findings)).toEqual(['executable']);
  });

  it('refuse une contribution inconnue ou mal décrite ; champ inconnu refusé plutôt qu’ignoré', () => {
    const unknown = parse(manifest({ contributions: [{ id: 'x', kind: 'theme', file: 'themes/a.css', sha256: SHA }] }));
    expect(codes(unknown.findings)).toEqual(['unknown_kind']);
    expect(unknown.findings[0]!.message).toContain('theme');
    const bad = parse(
      manifest({
        contributions: [
          { id: 'm', kind: 'method', file: '../evasion.json', sha256: SHA },
          { id: 'n', kind: 'method', file: 'templates/a.json', sha256: SHA },
          { id: 't', kind: 'template', file: 'templates/a.docx', sha256: 'abc', name: 'A' },
          { id: 'u', kind: 'template', file: 'templates/b.docx', sha256: SHA },
        ],
      }),
    );
    expect(bad.findings.map((f) => f.contributionId)).toEqual(['m', 'n', 't', 'u']);
    expect(bad.findings[0]!.message).toMatch(/non sûr/);
    expect(bad.findings[1]!.message).toMatch(/methods\//);
    expect(bad.findings[2]!.message).toMatch(/SHA-256/);
    expect(bad.findings[3]!.message).toMatch(/nom du modèle/);
    expect(codes(parse(manifest({ theme: 'sombre' })).findings)).toEqual(['unknown_field']);
    expect(codes(parse(manifest({ contributions: [] })).findings, 'warning')).toEqual(['empty']);
  });

  it('noms d’entrée sûrs', () => {
    expect(isSafeEntryName('methods/a.json')).toBe(true);
    for (const n of ['/etc/passwd', 'a/../b', 'C:/x', 'a\\b', '', 'a//b', './a']) expect(isSafeEntryName(n)).toBe(false);
    // Règle commune des archives (CH-29, C-I-10) : segments utilisables sous Windows.
    for (const n of ['templates/a.', 'templates/a ', 'x'.repeat(201)]) expect(isSafeEntryName(n), n).toBe(false);
    // Nom réservé par Windows : accepté (archive d'une version antérieure), lu sous un nom portable (NOUVEAU-C-1).
    for (const n of ['templates/CON.docx', 'methods/nul.json']) expect(isSafeEntryName(n), n).toBe(true);
  });
});

describe('compatibilité', () => {
  const m = parse(manifest()).manifest;
  it('version minimale de l’application', () => {
    expect(checkCompatibility(m, '0.3.0')).toEqual([]);
    expect(checkCompatibility(m, '1.0.0')).toEqual([]);
    const refused = checkCompatibility(m, '0.2.9');
    expect(codes(refused)).toEqual(['compatibility']);
    expect(refused[0]!.message).toMatch(/0\.3\.0 ou plus récent.*mettez-la à jour/);
    expect(normalizeAppVersion('0.3.0-beta.1')).toBe('0.3.0');
    expect(checkCompatibility(m, '0.3.0-beta.1')).toEqual([]);
  });
  it('formats inconnus ou trop récents refusés avec explication', () => {
    // SM-13 : les formats de méthode sont lus jusqu'à la version 2 ; le refus commence à la version 3.
    const newer = parse(manifest({ compatibility: { minAppVersion: '0.0.0', formats: { 'project-os/method-pack': 3 } } })).manifest;
    expect(checkCompatibility(newer, '0.3.0')[0]!.message).toMatch(/version 3.*jusqu’à la version 2/);
    const read = parse(manifest({ compatibility: { minAppVersion: '0.0.0', formats: { 'project-os/method-pack': 2, 'project-os/method': 2 } } })).manifest;
    expect(checkCompatibility(read, '0.3.0')).toEqual([]);
    const unknown = parse(manifest({ compatibility: { minAppVersion: '0.0.0', formats: { 'autre/format': 1 } } })).manifest;
    expect(checkCompatibility(unknown, '0.3.0')[0]!.message).toMatch(/inconnu/);
  });
});

describe('contrôle de l’archive', () => {
  const m = parse(manifest()).manifest;
  const ok = [
    { name: 'extension.json', size: 10, sha256: 'x' },
    { name: 'methods/suivi.json', size: 10, sha256: SHA },
    { name: 'templates/synthese.docx', size: 10, sha256: SHA2 },
  ];
  it('archive conforme', () => expect(checkArchive(m, ok)).toEqual([]));
  it('empreinte fausse, fichier manquant, fichier non déclaré, exécutable, chemin non sûr', () => {
    expect(codes(checkArchive(m, [ok[0]!, { ...ok[1]!, sha256: SHA2 }, ok[2]!]))).toEqual(['checksum']);
    expect(codes(checkArchive(m, [ok[0]!, ok[1]!]))).toEqual(['missing_file']);
    expect(codes(checkArchive(m, [...ok, { name: 'notes.txt', size: 1, sha256: 'y' }]))).toEqual(['undeclared']);
    const exe = checkArchive(m, [...ok, { name: 'bin/outil.exe', size: 1, sha256: 'y' }]);
    expect(codes(exe)).toEqual(['executable']);
    expect(exe[0]!.message).toContain('outil.exe');
    expect(codes(checkArchive(m, [...ok, { name: '../hors.txt', size: 1, sha256: 'y' }]))).toEqual(['unsafe_path']);
    expect(codes(checkArchive(m, [...ok, { name: 'templates/macro.docm', size: 1, sha256: 'y' }]))).toEqual(['executable']);
    // Entrée « dossier » : rien n'est écrit sous son nom, mais un chemin non sûr fait refuser l'archive (C-I-10).
    expect(checkArchive(m, [...ok, { name: 'templates/', size: 0, sha256: null }])).toEqual([]);
    expect(codes(checkArchive(m, [...ok, { name: '../hors/', size: 0, sha256: null }]))).toEqual(['unsafe_path']);
    expect(codes(checkArchive(m, [...ok, { name: 'templates/x./', size: 0, sha256: null }]))).toEqual(['unsafe_path']);
    // Nom réservé par Windows : pas un chemin dangereux, l'archive n'est jamais extraite sous ses noms (NOUVEAU-C-1).
    expect(checkArchive(m, [...ok, { name: 'templates/AUX/', size: 0, sha256: null }])).toEqual([]);
  });
});

function preview(over: Partial<PackPreview> = {}): PackPreview {
  return {
    path: '/tmp/x.json',
    exportedAt: '',
    author: '',
    software: { name: 'Project OS', version: '0.3.0' },
    checksum: SHA,
    key: 'exemple.suivi',
    version: '1.0.0',
    name: 'Suivi',
    description: '',
    summary: { objectTypes: ['Actions'], workflows: [], views: [], phases: [] },
    issues: [],
    findings: [],
    install: 'absent',
    installMessage: 'La version 1.0.0 de « exemple.suivi » sera ajoutée.',
    installedVersions: [],
    suggestedKey: null,
    ...over,
  };
}

describe('plan d’installation', () => {
  const m = parse(manifest()).manifest;
  const tpl = { contributionId: 't1', inspection: { slots: 1, problems: [], identifying: ['Auteur'] }, readError: null, existingTemplateId: null };
  const meth = (over: Partial<MethodFacts> = {}): MethodFacts => ({ contributionId: 'm1', preview: preview(), readError: null, ownVersions: [], ...over });

  it('mode : nouvelle, mise à jour, réinstallation, version plus ancienne', () => {
    expect(installMode('1.0.0', null)).toBe('new');
    expect(installMode('1.1.0', { version: '1.0.0' })).toBe('upgrade');
    expect(installMode('1.0.0', { version: '1.0.0' })).toBe('reinstall');
    expect(installMode('1.0.0', { version: '1.10.0' })).toBe('downgrade');
  });

  it('nouvelle extension : méthode et modèle ajoutés, anonymisation annoncée', () => {
    const plan = buildInstallPlan({ manifest: m, installed: null, methods: [meth()], templates: [tpl] });
    expect(plan.mode).toBe('new');
    expect(plan.findings).toEqual([]);
    expect(plan.contributions.map((c) => c.action)).toEqual(['add', 'add']);
    expect(plan.contributions[1]!.message).toMatch(/bibliothèque générique de l’Espace de travail.*Auteur/);
  });

  it('réinstallation : contributions identiques, aucun doublon', () => {
    const plan = buildInstallPlan({
      manifest: m,
      installed: { version: '1.0.0', state: 'active', disabledContributions: 0 },
      methods: [meth({ preview: preview({ install: 'identical', installMessage: 'déjà présente' }), ownVersions: ['1.0.0'] })],
      templates: [{ ...tpl, existingTemplateId: 'T1' }],
    });
    expect(plan.mode).toBe('reinstall');
    expect(plan.contributions.map((c) => c.action)).toEqual(['unchanged', 'unchanged']);
    expect(plan.contributions[1]!.message).toContain('déjà dans la bibliothèque générique de l’Espace de travail à l’identique');
    expect(codes(plan.findings)).toEqual([]);
  });

  it('conflit de clé et de version : refusé, jamais remplacé ; clé réservée refusée', () => {
    const plan = buildInstallPlan({ manifest: m, installed: null, methods: [meth({ preview: preview({ install: 'conflict', installMessage: 'Contenu différent.' }) })], templates: [tpl] });
    expect(plan.contributions[0]!.action).toBe('refused');
    expect(codes(plan.findings)).toEqual(['method_conflict']);
    expect(plan.findings[0]!.message).toMatch(/rien n’est remplacé/);
    const reserved = buildInstallPlan({ manifest: m, installed: null, methods: [meth({ preview: preview({ install: 'reserved', installMessage: 'Réservé.' }) })], templates: [tpl] });
    expect(codes(reserved.findings)).toEqual(['method_conflict']);
  });

  it('clé déjà utilisée par une méthode de l’espace hors de l’extension : signalée', () => {
    const used = preview({ installedVersions: [{ version: '2.0.0', status: 'published', origin: 'user', checksum: SHA2 }] });
    const plan = buildInstallPlan({ manifest: m, installed: null, methods: [meth({ preview: used })], templates: [tpl] });
    expect(codes(plan.findings, 'warning')).toEqual(['method_key_used']);
    expect(plan.findings[0]!.message).toContain('2.0.0');
    // Versions apportées par l'extension elle-même : rien à signaler.
    const own = buildInstallPlan({ manifest: m, installed: { version: '0.9.0', state: 'active', disabledContributions: 0 }, methods: [meth({ preview: used, ownVersions: ['2.0.0'] })], templates: [tpl] });
    expect(codes(own.findings, 'warning')).toEqual([]);
  });

  it('pack illisible, méthode invalide, modèle en erreur : refusés', () => {
    const plan = buildInstallPlan({
      manifest: m,
      installed: null,
      methods: [meth({ preview: null, readError: 'empreinte invalide' })],
      templates: [{ ...tpl, inspection: { slots: 0, problems: ['balise mal fermée'], identifying: [] } }],
    });
    expect(codes(plan.findings)).toEqual(['method_pack', 'template_invalid']);
    const invalid = buildInstallPlan({ manifest: m, installed: null, methods: [meth({ preview: preview({ issues: [{ message: 'x' }] }) })], templates: [tpl] });
    expect(codes(invalid.findings)).toEqual(['method_invalid']);
  });

  it('version plus ancienne refusée ; extension désactivée : réactivation demandée ; désinstallée : remise en service annoncée', () => {
    const older = buildInstallPlan({ manifest: m, installed: { version: '2.0.0', state: 'active', disabledContributions: 0 }, methods: [meth()], templates: [tpl] });
    expect(codes(older.findings)).toEqual(['downgrade']);
    const disabled = buildInstallPlan({ manifest: m, installed: { version: '1.0.0', state: 'disabled', disabledContributions: 2 }, methods: [meth()], templates: [tpl] });
    expect(codes(disabled.findings)).toEqual(['disabled']);
    const back = buildInstallPlan({ manifest: m, installed: { version: '1.0.0', state: 'uninstalled', disabledContributions: 2 }, methods: [meth()], templates: [tpl] });
    expect(codes(back.findings)).toEqual([]);
    expect(back.findings.find((f) => f.code === 'reinstall_uninstalled')!.message).toMatch(/ses 2 contributions mises hors service.*remises en service/);
    const up = buildInstallPlan({ manifest: parse(manifest({ version: '1.1.0' })).manifest, installed: { version: '1.0.0', state: 'active', disabledContributions: 0 }, methods: [meth()], templates: [tpl] });
    expect(up.mode).toBe('upgrade');
    expect(up.findings[0]!.message).toMatch(/restent sur leur version/);
  });
});

describe('création : contrôle des champs', () => {
  it('identifiant, version, licence', () => {
    expect(checkNewManifestFields({ id: 'partage.suivi', version: '1.0.0', license: 'CC-BY-4.0' })).toEqual([]);
    expect(checkNewManifestFields({ id: 'Partage', version: '1', license: 'n’importe quoi !' })).toHaveLength(3);
  });
});

describe('relance du moment C', () => {
  it('C-I-3 : version invalide avec une extension déjà installée → constat « version », aucune erreur interne', () => {
    const { manifest: m, findings } = parse(manifest({ version: '1.0' }));
    expect(codes(findings)).toContain('version');
    expect(installMode('1.0', { version: '1.0.0' })).toBeNull();
    expect(installMode('1.0', null)).toBe('new');
    const plan = buildInstallPlan({
      manifest: m,
      installed: { version: '1.0.0', state: 'active', disabledContributions: 0 },
      methods: [{ contributionId: 'm1', preview: preview(), readError: null, ownVersions: [] }],
      templates: [{ contributionId: 't1', inspection: { slots: 1, problems: [], identifying: [] }, readError: null, existingTemplateId: null }],
    });
    expect(plan.mode).toBeNull();
  });

  it('C-I-5 : champ inconnu dans la compatibilité refusé', () => {
    const r = parse(manifest({ compatibility: { minAppVersion: '0.3.0', formats: {}, maxAppVersion: '9.0.0' } }));
    expect(codes(r.findings)).toEqual(['unknown_field']);
    expect(r.findings[0]!.message).toContain('maxAppVersion');
  });

  it('C-I-4 : motif de dépréciation borné à la limite du contrat', () => {
    expect(deprecationReason('Suivi', 'Essai terminé')).toBe('Extension « Suivi » désactivée : Essai terminé');
    const long = deprecationReason('N'.repeat(200), 'm'.repeat(1000));
    expect(long.length).toBe(1000);
    expect(long.startsWith(`Extension « ${'N'.repeat(200)} » désactivée : mmm`)).toBe(true);
    expect(long.endsWith('…')).toBe(true);
  });

  it('C-I-8 : alertes de simulation et remarques des modèles reprises dans le rapport', () => {
    const m = parse(manifest()).manifest;
    const plan = buildInstallPlan({
      manifest: m,
      installed: null,
      methods: [{ contributionId: 'm1', preview: preview({ findings: [{ rule: 'unreachable_state' as never, severity: 'warning', path: 'workflows[0]', message: 'État inatteignable.' }] }), readError: null, ownVersions: [] }],
      templates: [{ contributionId: 't1', inspection: {
            slots: 1,
            problems: [],
            remarks: [
              { code: 'images', message: 'Le modèle contient des images (logo possible).' },
              { code: 'identifying_metadata', message: 'Métadonnées identifiantes présentes.' },
            ],
            identifying: [],
          }, readError: null, existingTemplateId: null }],
    });
    expect(plan.findings.map((f) => [f.severity, f.code, f.contributionId])).toEqual([
      ['warning', 'method_simulation', 'm1'],
      ['info', 'template_notice', 't1'],
    ]);
    expect(plan.findings[0]!.message).toContain('État inatteignable.');
    // Relance 2 : seules les images sont reprises ; métadonnées (copie anonymisée) non répétées. Une remarque
    // `active_content` est, elle, un constat bloquant (tests/unit/extensions-code.test.ts, LIV-20260928-1410-N).
    expect(plan.findings[1]!.message).toContain('images');
    expect(plan.contributions.map((c) => c.action)).toEqual(['add', 'add']);
  });
});

describe('contenu actif des modèles (EC-31)', () => {
  it('constat bloquant et contribution refusée', () => {
    const m = parse(manifest()).manifest;
    const plan = buildInstallPlan({
      manifest: m,
      installed: null,
      methods: [{ contributionId: 'm1', preview: preview(), readError: null, ownVersions: [] }],
      templates: [{ contributionId: 't1', inspection: { slots: 1, problems: [], identifying: [], activeContent: ['Macros (word/vbaProject.bin)'] }, readError: null, existingTemplateId: null }],
    });
    expect(codes(plan.findings)).toEqual(['template_active_content']);
    expect(plan.findings[0]!.message).toContain('vbaProject.bin');
    expect(plan.contributions.map((c) => c.action)).toEqual(['add', 'refused']);
  });
});

describe('libellés (C-I-13)', () => {
  it('statut de méthode harmonisé avec le Studio', () => {
    expect(METHOD_STATUS_LABELS.published).toBe('Publiée');
    expect(METHOD_STATUS_LABELS.deprecated).toBe('Archivée');
  });
});

describe('relance 4 : identifiant borné et limites avant création', () => {
  it('identifiant dérivé borné, stable, valide', () => {
    expect(boundedContributionId('methode-a-1.0.0', 'f'.repeat(64))).toBe('methode-a-1.0.0');
    const long = boundedContributionId(`methode-${'k'.repeat(120)}-1.0.0`, 'abcdef0123456789');
    expect(long).toHaveLength(80);
    expect(long.endsWith('-abcdef01')).toBe(true);
    expect(parse(manifest({ contributions: [{ id: long, kind: 'method', file: 'methods/a.json', sha256: SHA, name: 'A' }] })).findings).toEqual([]);
  });
  it('limites : fichier, total, nombre', () => {
    expect(checkPlannedEntries([{ label: 'A', size: 1 }])).toEqual([]);
    expect(checkPlannedEntries([{ label: 'Le modèle « X »', size: 11 * 1024 * 1024 }])[0]).toMatch(/« X » dépasse.*10 Mo/);
    expect(checkPlannedEntries(Array.from({ length: 6 }, (_, i) => ({ label: `F${i}`, size: 9 * 1024 * 1024 })))[0]).toMatch(/50 Mo/);
    expect(checkPlannedEntries(Array.from({ length: 200 }, (_, i) => ({ label: `F${i}`, size: 1 })))).toEqual([]);
    expect(checkPlannedEntries(Array.from({ length: 201 }, (_, i) => ({ label: `F${i}`, size: 1 })))[0]).toMatch(/200 fichiers/);
  });
});

describe('relance 5 : identifiants dérivés uniques (NOUVEAU-R4-4) et lecture du manifeste (M12)', () => {
  it('collision de l’empreinte courte provoquée : numérotée dans la limite, ordre déterministe, identifiants valides', () => {
    const prefix = `methode-${'p'.repeat(63)}`;
    const items = [
      { base: `${prefix}aaaaaaaaaaaaaaaaaaaa-1.0.0`, digest: 'deadbeef00' },
      { base: `${prefix}bbbbbbbbbbbbbbbbbbbb-1.0.0`, digest: 'deadbeef11' },
      { base: `${prefix}cccccccccccccccccccc-1.0.0`, digest: 'deadbeef22' },
    ];
    const ids = uniqueContributionIds(items);
    expect(new Set(ids).size).toBe(3);
    expect(ids[1]).toBe(`${ids[0]!.slice(0, 78)}-2`);
    expect(ids[2]).toBe(`${ids[0]!.slice(0, 78)}-3`);
    for (const id of ids) expect(id.length).toBeLessThanOrEqual(80);
    expect(uniqueContributionIds(items)).toEqual(ids);
    const contributions = ids.map((id, i) => ({ id, kind: 'method', file: `methods/m${i}.json`, sha256: SHA, name: `M${i}` }));
    expect(parse(manifest({ contributions })).findings).toEqual([]);
  });
  it('M12 : identifiant de plus de 80 caractères refusé à la lecture du manifeste', () => {
    const r = parse(manifest({ contributions: [{ id: 'a'.repeat(81), kind: 'method', file: 'methods/a.json', sha256: SHA, name: 'A' }] }));
    expect(r.findings.map((f) => f.code)).toEqual(['contribution']);
    expect(r.findings[0]!.message).toMatch(/80 caractères au plus/);
    expect(parse(manifest({ contributions: [{ id: 'a'.repeat(80), kind: 'method', file: 'methods/a.json', sha256: SHA, name: 'A' }] })).findings).toEqual([]);
  });
});
