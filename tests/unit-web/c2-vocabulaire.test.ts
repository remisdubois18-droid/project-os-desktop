/**
 * C2 (UC-31) — vocabulaire : aucune de ces chaînes dans le texte **visible** du panneau « Transcription », de la carte de
 * l'enregistrement, du dialogue du moteur local, de la section « Transcription » des Fournisseurs et des phrases du
 * service — sauf dans le bloc replié « Détails techniques ».
 *
 * Liste exacte (recopiée au journal de la fiche) : `sherpa`, `onnx`, `whisper`, `auto-test`, `inférence`, `décodé`
 * (et `décodage`), `WAV`, `VAD`, `jeton`, `processus`, `empreinte`, `(s)`, « section » pour une rubrique (`section «`,
 * `la section`, `cette section`), `moteur embarqué`, `segment`.
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_NOTICE } from '../../src/core/recordings/notice-default';
import { PROVIDER_CATALOG } from '../../src/core/providers';
import { planDuration } from '../../src/core/recordings/transcription-plan';

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({ ApiError: class extends Error {}, toApiError: (e: unknown) => e, call: vi.fn(async () => undefined), onAppEvent: () => () => undefined }));
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: undefined, error: null, loading: false, reload: () => undefined }) }));

const { TranscribeView, FailureBox } = await import('../../src/renderer/features/recordings/TranscribeStep');
const { EngineStatusView } = await import('../../src/renderer/features/recordings/EngineStatus');
const { NoticeStepView } = await import('../../src/renderer/features/recordings/NoticeStep');
const model = await import('../../src/renderer/features/recordings/transcription-model');
const { progressView } = await import('../../src/renderer/features/recordings/transcription-progress');
const text = await import('../../src/renderer/features/recordings/transcription-text');
const { MeasureView } = await import('../../src/renderer/features/recordings/MeasurePanel');

export const FORBIDDEN: [string, RegExp][] = [
  ['sherpa', /sherpa/i],
  ['onnx', /onnx/i],
  ['whisper', /whisper/i],
  ['auto-test', /auto-?test/i],
  ['inférence', /inf[ée]rence/i],
  ['décodé / décodage', /d[ée]cod(é|e|age)/i],
  ['WAV', /\bWAV\b/],
  ['VAD', /\bVAD\b/],
  ['jeton', /jeton/i],
  ['processus', /processus/i],
  ['empreinte', /empreinte/i],
  ['(s)', /\(s\)/],
  ['section « (pour une rubrique)', /\bsection\s+«|\b(la|cette|sa) section\b/i],
  ['moteur embarqué', /moteur embarqu/i],
  ['segment', /\bsegment/i],
];

/** Texte visible : sans balises, sans les blocs repliés « Détails techniques ». */
const visible = (html: string) =>
  html
    .replace(/<details[\s\S]*?<\/details>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;|&#39;/g, '’')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ');
const offenders = (t: string) => FORBIDDEN.filter(([, re]) => re.test(t)).map(([name]) => name);
const noop = () => undefined;

/** Sources lues en texte par Vite (`?raw`) : le projet TypeScript de l'interface n'a pas les types de Node. */
const SOURCES = import.meta.glob(
  [
    '../../src/renderer/features/providers/ProviderDialog.tsx',
    '../../src/renderer/features/providers/ProvidersPage.tsx',
    '../../src/backend/modules/providers/service*.ts',
    '../../src/backend/modules/recordings/service*.ts',
    '../../src/backend/modules/providers/localEngine.ts',
    '../../src/backend/stt-worker.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;
const source = (file: string): string => {
  const key = Object.keys(SOURCES).find((k) => k.endsWith(file.replace(/^src\//, '')));
  if (!key) throw new Error(`source absente : ${file}`);
  return SOURCES[key]!;
};

const engineStates = (['not_installed', 'to_prepare', 'failing', 'ready'] as const).map((s) => ({ state: s, detail: 'sherpa-onnx onnxruntime /chemin/silero_vad.onnx', configId: s === 'not_installed' ? null : 'c' }));

function samples(): string[] {
  const out: string[] = [];
  for (const st of engineStates) for (const can of [true, false]) out.push(renderToStaticMarkup(h(EngineStatusView, { view: model.engineView(st, can) })));
  out.push(renderToStaticMarkup(h(EngineStatusView, { view: model.engineView(null, false) })));
  const props = (over: object) =>
    ({
      fileName: 'a.wav', access: 'ok', canWrite: true, showEngine: true, engine: model.engineView(engineStates[3]!, true), choices: [{ id: 'local', label: 'Sur ce poste', embedded: true }, { id: 's', label: 'Service — hors du poste', embedded: false }],
      choiceId: 'local', language: 'fr', duration: model.durationNote(3700, null), phase: 'idle', progress: null, confirmCancel: false, cancelRequested: false, failure: null, online: null, busy: false, localUsable: true,
      onChoice: noop, onLanguage: noop, onTranscribe: noop, onPreview: noop, onChecked: noop, onAskCancel: noop, onConfirmCancel: noop, onKeepGoing: noop, ...over,
    }) as never;
  const progress = progressView({ recordingId: 'r', phase: 'transcribing', percent: 50, elapsedSeconds: 120, audioSeconds: 600, cancelRequested: false });
  for (const over of [{}, { phase: 'engine' }, { phase: 'sound' }, { phase: 'running', progress }, { phase: 'running', progress, confirmCancel: true }, { phase: 'cancelled' }, { access: 'project_closed' }, { access: 'meeting_cancelled' }, { canWrite: false }, { choices: [], choiceId: '' }, { duration: model.durationNote(5 * 3600, null) }, { duration: model.durationNote(8000, 0.3) }]) {
    out.push(renderToStaticMarkup(h(TranscribeView, props(over))));
  }
  const preview = { fingerprint: 'f', config: { destination: 'api.exemple.fr', label: 'Service' }, dataSent: ['le fichier audio'], recordingConsent: { inForce: true } };
  out.push(renderToStaticMarkup(h(TranscribeView, props({ choiceId: 's', online: { preview, checked: false } }))));
  for (const kind of [...Object.keys(text.FAILURES)]) out.push(renderToStaticMarkup(h(FailureBox, { failure: { kind, ...text.failureText(kind), technical: 'sherpa-onnx WAV processus' } })));
  const mrow = { at: '2026-10-28T09:57', engine: 'poste', audioSeconds: 600, decodeSeconds: 4, engineSeconds: 240, totalSeconds: 250, ratio: 0.4, passages: 42, characters: 5321, outcome: 'ok', errorKind: null };
  for (const outcome of ['ok', 'vide', 'annulée', 'échec', 'délai', 'trop long']) {
    out.push(renderToStaticMarkup(h(MeasureView, { measures: { enabled: true, rows: [{ ...mrow, outcome, errorKind: outcome === 'ok' ? null : 'crashed' }], medianRatio: 0.4, station: { system: 'x', cores: 1, memoryMb: 1 } }, canSet: false, busy: false, copied: 'Résumé copié', error: null, onToggle: noop, onCopy: noop, onClear: noop } as never)));
  }
  out.push(renderToStaticMarkup(h(NoticeStepView, { notice: null, consentInForce: false, informed: false, canSetNotice: false, onInformed: noop, form: null })));
  out.push(renderToStaticMarkup(h(NoticeStepView, { notice: { ...DEFAULT_NOTICE, purpose: 'a', controller: 'b', contact: 'c' }, consentInForce: false, informed: false, canSetNotice: true, onInformed: noop, form: null })));
  return out;
}

describe('C2 — vocabulaire du panneau', () => {
  it('le détecteur voit bien chaque mot interdit (garde contre un essai qui ne détecterait rien)', () => {
    for (const [name, re] of FORBIDDEN) {
      const probe = { sherpa: 'sherpa-onnx', onnx: 'ONNX', whisper: 'Whisper', 'auto-test': 'auto-test', inférence: 'inférence', 'décodé / décodage': 'décodé', WAV: 'un WAV', VAD: 'le VAD', jeton: 'jeton', processus: 'processus', empreinte: 'empreinte', '(s)': 'action(s)', 'section « (pour une rubrique)': 'section « Services d’IA »', 'moteur embarqué': 'moteur embarqué', segment: 'segment' }[name]!;
      expect(re.test(probe), name).toBe(true);
    }
  });

  it('aucun mot interdit dans le texte visible du panneau, de la carte et des échecs (détails techniques exceptés)', () => {
    const all = samples();
    expect(all.length).toBeGreaterThan(30);
    for (const html of all) expect(offenders(visible(html)), visible(html).slice(0, 160)).toEqual([]);
  });

  it('les détails techniques, eux, peuvent nommer le moteur (le bloc replié existe là où le nom apparaît)', () => {
    const html = renderToStaticMarkup(h(EngineStatusView, { view: model.engineView(engineStates[0]!, true) }));
    expect(offenders(html)).toContain('sherpa');
    expect(offenders(visible(html))).toEqual([]);
  });

  it('phrases fixes : constantes du texte, durées, notice proposée, libellé et compatibilité du moteur du poste', () => {
    const constants = [text.LANGUAGE_NOTE, text.LOCAL_SENTENCE, text.REVIEW_SENTENCE, text.EMPTY_RESULT, text.ONLINE_CANNOT_CANCEL, text.PREPARING_ENGINE, text.PREPARING_SOUND, text.ASK_ADMIN, text.CANCELLED_SENTENCE, ...Object.values(text.PHASE_LABELS), ...text.LANGUAGES.map((l) => l.label)];
    for (const t of constants) expect(offenders(t), t).toEqual([]);
    for (const s of [0, 3700, 7300, 15000, 20000]) expect(offenders(planDuration(s).message ?? ''), String(s)).toEqual([]);
    expect(offenders(Object.values(DEFAULT_NOTICE).join(' '))).toEqual([]);
    const local = PROVIDER_CATALOG.find((p) => p.id === 'transcription-local')!;
    expect(offenders(`${local.label} ${local.compatibility}`)).toEqual([]);
  });

  /** Phrases des fichiers non rendables en statique (dialogue du moteur local, Fournisseurs, service) : littéraux des lignes qui parlent du moteur du poste. */
  function literals(file: string, pick: RegExp, follow = 2): string[] {
    const lines = source(file).split('\n');
    const out: string[] = [];
    lines.forEach((line: string, i: number) => {
      if (!pick.test(line)) return;
      for (const l of lines.slice(i, i + 1 + follow)) {
        for (const m of l.matchAll(/'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)) out.push(m[1] ?? m[2] ?? '');
        for (const m of l.matchAll(/>([^<>{}]{12,})</g)) out.push(m[1]!);
        if (!/[<>'`]/.test(l) && /[A-Za-zé]{4}/.test(l) && !/^\s*(\/\/|\*|\/\*)/.test(l) && !/[=;(){}]/.test(l)) out.push(l.trim());
      }
    });
    return out.filter((t) => /\s/.test(t));
  }

  it('dialogue du moteur local, section « Transcription » des Fournisseurs, phrases du service : aucun mot interdit', () => {
    const files: [string, RegExp][] = [
      ['src/renderer/features/providers/ProviderDialog.tsx', /embedded/],
      ['src/renderer/features/providers/ProvidersPage.tsx', /id="providers-transcription"|config\.embedded|dataSent =/],
      ['src/backend/modules/providers/service.ts', /local \? 'Lancez|steps\.push\(\{ label: 'M|Contrôle mené|Moteur de transcription incomplet|préparé et transcrit sur ce poste|contrôle du moteur lors|Transcription locale échouée|Audio préparé absent|Le son préparé|Le fichier de travail/],
      ['src/backend/modules/recordings/service.ts', /préparé et transcrit sur ce poste|moteur de transcription est inclus|moteur de transcription sur ce poste|Le son préparé|Renseignez d’abord la notice|La notice garde un passage|annulée à la demande/],
      // US-053 (D-343) : phrases passées dans les couches du service des enregistrements.
      ['src/backend/modules/recordings/service-base.ts', /La notice garde un passage/],
      ['src/backend/modules/recordings/service-capture.ts', /Renseignez d’abord/],
      ['src/backend/modules/providers/localEngine.ts', /LocalSttError\('|detail: /],
      ['src/backend/stt-worker.ts', /fail\('|Le contrôle du moteur|Le moteur de transcription est introuvable/],
    ];
    const all: string[] = [];
    for (const [f, pick] of files) {
      const found = literals(f, pick);
      expect(found.length, f).toBeGreaterThan(0);
      all.push(...found.map((t) => `${f} : ${t}`));
    }
    const bad = all.filter((t) => offenders(t.slice(t.indexOf(' : ') + 3)).length).map((t) => `${t.slice(0, 160)} → ${offenders(t.slice(t.indexOf(' : ') + 3)).join(',')}`);
    expect(bad).toEqual([]);
  });
});
