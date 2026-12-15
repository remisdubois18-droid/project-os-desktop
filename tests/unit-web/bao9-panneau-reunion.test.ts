/**
 * BAO-9, étape 2 (UC-32, UC-39) — panneau de réunion « Envoyer le compte rendu (messagerie du projet) »
 * (`features/mailsend/`) : rendu statique (`react-dom/server`), gestes d'aperçu et d'envoi par le vrai `consent.ts`
 * contre un pont simulé, et gardes de source. Les clics sur le produit construit sont à l'e2e
 * (`tests/e2e/bao9-compte-rendu-smtp.spec.ts`) ; le serveur à l'intégration (`tests/integration/bao9-piece-smtp.test.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import type { SendRoute } from '../../src/core/connectors/send-choice';
import { askPreview, attemptSend, inputKeyOf, withConsent, type SendInput } from '../../src/renderer/components/send-by-mail/consent';
import { ExactPreview, sentNotice } from '../../src/renderer/components/send-by-mail/ExactPreview';
import { routesNotice } from '../../src/renderer/components/send-by-mail/routes';
import { mailsendFeature } from '../../src/renderer/features/mailsend';
import { MinutesMailForm, noMinutesMessage } from '../../src/renderer/features/mailsend/MinutesMailPanel';
import { meetingPanels } from '../../src/renderer/features/registry';

const SOURCES = import.meta.glob(['../../src/renderer/features/mailsend/*.{ts,tsx}', '../../src/renderer/components/send-by-mail/*.{ts,tsx}', '../../src/renderer/features/registry.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const panelSource = SOURCES['../../src/renderer/features/mailsend/MinutesMailPanel.tsx']!;

const smtp: SendRoute = { kind: 'smtp', accountId: 'm1', label: 'Messagerie du projet — Boîte du projet (projet@exemple.test)' };
const other: SendRoute = { kind: 'smtp', accountId: 'm2', label: 'Messagerie du projet — Seconde boîte (autre@exemple.test)' };
const versions = [
  { version: 2, publishedAt: '2026-11-19T10:00:00.000Z' },
  { version: 1, publishedAt: '2026-11-18T10:00:00.000Z' },
];
type FormProps = Parameters<typeof MinutesMailForm>[0];
const base: FormProps = { meetingId: 'r1', meetingTitle: 'Comité de pilotage', projectName: 'Refonte', projectCode: 'P-12', editable: true, routes: [smtp], account: undefined, versions, minutes: 'published', onReload: () => undefined };
const form = (over: Partial<FormProps> = {}) => renderToStaticMarkup(createElement(MinutesMailForm, { ...base, ...over }));

describe('panneau « Envoyer le compte rendu (messagerie du projet) » — rendu', () => {
  it('avec une version publiée : titre, voie, champs, dernière version choisie, Word d’abord ; aucun envoi possible avant l’aperçu', () => {
    const html = form();
    expect(html).toContain('<h3>Envoyer le compte rendu (messagerie du projet)</h3>');
    expect(html).toContain('data-mailsend-meeting="r1"');
    expect(html).toContain('Envoi par : Messagerie du projet — Boîte du projet (projet@exemple.test)');
    expect(html).toContain('Rien n’est envoyé sans l’aperçu exact du message et votre accord.');
    expect(html).toMatch(/<input id="[^"]+-to"[^>]*value=""\/>/);
    expect(html).toMatch(/<input id="[^"]+-subject"[^>]*value="Compte rendu — Comité de pilotage"\/>/);
    expect(html).toMatch(/<option value="2" selected="">Version 2, publiée le [^<]+ \(la dernière\)<\/option>/);
    expect(html).toMatch(/<option value="1">Version 1, publiée le [^<(]+<\/option>/);
    expect(html).toMatch(/<option value="docx" selected="">Document Word \(\.docx\)<\/option><option value="html">Page web \(\.html\)<\/option>/);
    // Le panneau envoie le compte rendu : aucun choix « ne rien joindre ».
    expect(html).not.toContain('Ne rien joindre');
    // Sans destinataire (le texte est prérempli depuis la relance D-264, R-1) : l'aperçu est bloqué, avec la raison ; ni message exact, ni case d'accord, ni bouton « Envoyer ».
    expect(html).toContain('data-send-mail-block');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Voir le message exact<\/button>/);
    expect(html).not.toContain('Message exact, tel qu’il sera remis');
    expect(html).not.toMatch(/type="checkbox"/);
    expect(html).not.toMatch(/>Envoyer<\/button>/);
  });

  it('sans version publiée, lecture en cours ou illisible : la raison est dite, aucun champ, aucun aperçu', () => {
    for (const minutes of ['none', 'reading', 'unreadable'] as const) {
      const html = form({ versions: [], minutes });
      expect(html).toContain(`data-mailsend-minutes="${minutes}"`);
      expect(html).toContain(noMinutesMessage(minutes));
      expect(html).not.toContain('Destinataires');
      expect(html).not.toContain('Voir le message exact');
      expect(html).toContain('Relire les versions publiées');
    }
    expect(noMinutesMessage('none')).toMatch(/Publiez le compte rendu avant de l’envoyer : un brouillon ne se joint pas/);
    // Pendant la lecture : jamais « aucune version publiée » avant d'en être sûr ; bouton de relecture inactif.
    expect(form({ versions: [], minutes: 'reading' })).not.toContain('Aucune version publiée');
    expect(form({ versions: [], minutes: 'reading' })).toMatch(/<button[^>]*disabled=""[^>]*>Relire les versions publiées<\/button>/);
  });

  it('réunion annulée : aucun envoi proposé', () => {
    const html = form({ editable: false });
    expect(html).toContain('Cette réunion est annulée : aucun envoi n’est proposé.');
    expect(html).not.toContain('Destinataires');
    expect(html).not.toContain('Voir le message exact');
  });

  it('plusieurs messageries du projet : choix de la voie', () => {
    const html = form({ routes: [smtp, other] });
    expect(html).toContain('Envoyer par');
    expect(html).toContain('<option value="m1" selected="">Messagerie du projet — Boîte du projet (projet@exemple.test)</option>');
    expect(html).toContain('<option value="m2">Messagerie du projet — Seconde boîte (autre@exemple.test)</option>');
  });
});

describe('aperçu exact commun (`ExactPreview`)', () => {
  const message = ['From: projet@exemple.test', 'Subject: Point', 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', 'X-Mailer: Project OS', '', btoa('Bonjour')].join('\r\n');
  const data = { destination: '127.0.0.1:2525', from: 'projet@exemple.test', to: ['alice@exemple.test'], subject: 'Point', message, size: 4321, fingerprint: 'e1' };
  const attachment = { fileName: 'CR-R-1-v1.docx', format: 'docx' as const, version: 1, latestVersion: 2, size: 2048, sha256: 'a'.repeat(64) };
  const render = (d: typeof data & { attachment?: typeof attachment | null }, consent = false) =>
    renderToStaticMarkup(createElement(ExactPreview, { preview: { key: 'k', kind: 'smtp', data: d }, consent, busy: false, onConsent: () => undefined, onSend: () => undefined }));

  it('avec une pièce : nom, format, version, taille, empreinte, version plus récente signalée ; l’accord nomme la pièce', () => {
    const html = render({ ...data, attachment });
    expect(html).toContain('pièce jointe comprise');
    expect(html).toContain('CR-R-1-v1.docx — document Word, version 1 du compte rendu publié');
    expect(html).toContain(`empreinte SHA-256 ${'a'.repeat(64)}`);
    expect(html).toContain('Attention : une version plus récente (version 2) est publiée.');
    expect(html).toContain('J’accepte que ce message et sa pièce jointe soient envoyés à ces destinataires.');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Envoyer<\/button>/);
    expect(sentNotice({ key: 'k', kind: 'smtp', data: { ...data, attachment } })).toBe('Message « Point » envoyé avec la pièce jointe CR-R-1-v1.docx.');
  });

  it('sans pièce : dit « sans pièce jointe » ; « Envoyer » actif seulement avec la case cochée', () => {
    const html = render({ ...data, attachment: null });
    expect(html).toContain('sans pièce jointe');
    expect(html).not.toContain('data-send-mail-piece');
    expect(html).toContain('J’accepte que ce message soit envoyé à ces destinataires.');
    expect(render(data, true)).toMatch(/<button(?![^>]*disabled)[^>]*>Envoyer<\/button>/);
    expect(sentNotice({ key: 'k', kind: 'smtp', data })).toBe('Message « Point » envoyé.');
  });
});

/* ------------------------------------------------------------------ gestes, contre un pont simulé */

const calls: { method: string; params: Record<string, unknown>; expected: string | null | undefined }[] = [];
(globalThis as unknown as { window: unknown }).window = {
  projectOs: {
    platform: 'linux',
    on: () => () => undefined,
    invoke: async (method: string, params: Record<string, unknown>, options?: { expectedAccountId?: string | null }) => {
      calls.push({ method, params, expected: options?.expectedAccountId });
      if (method === 'connectors.mailPreviewSend') return { ok: true, data: { fingerprint: 'e-piece', message: 'Subject: x\r\n\r\ny', subject: params.subject, to: params.to, from: 'projet@exemple.test', destination: '127.0.0.1', size: 12, attachment: { fileName: 'CR-R-1-v2.docx', format: 'docx', version: 2, latestVersion: 2, size: 10, sha256: 'b'.repeat(64) } } };
      if (method === 'connectors.mailSend') return { ok: true, data: { id: 's1' } };
      return { ok: false, error: { code: 'NOT_FOUND', message: method } };
    },
  },
};

describe('aperçu et envoi du panneau : la pièce et la réunion partent à l’aperçu comme à l’envoi', () => {
  beforeEach(() => {
    calls.length = 0;
  });
  const what: SendInput = { kind: 'smtp', input: { id: 'm1', to: ['alice@exemple.test'], subject: 'Compte rendu — Comité de pilotage', body: 'Bonjour', meetingId: 'r1', minutes: { version: 2, format: 'docx' } } };

  it('sans accord : aucun appel d’envoi ; avec accord : même réunion, même pièce, empreinte de l’aperçu (espace individuel : aucun compte épinglé)', async () => {
    const key = inputKeyOf(undefined, what);
    const shown = await askPreview(undefined, key, what);
    expect(calls).toEqual([{ method: 'connectors.mailPreviewSend', params: what.input, expected: undefined }]);
    expect((await attemptSend(shown, undefined, key, what)).sent).toBeNull();
    expect(calls).toHaveLength(1);
    const done = await attemptSend(withConsent(shown, key, true), undefined, key, what);
    expect(done.sent).not.toBeNull();
    expect(calls[1]).toEqual({ method: 'connectors.mailSend', params: { ...what.input, fingerprint: 'e-piece', consent: true }, expected: undefined });
  });

  it('la pièce est dans la clé : autre version ou autre format, l’aperçu et l’accord ne valent plus', async () => {
    const key = inputKeyOf(undefined, what);
    const agreed = withConsent(await askPreview(undefined, key, what), key, true);
    for (const minutes of [{ version: 1, format: 'docx' as const }, { version: 2, format: 'html' as const }]) {
      const changed: SendInput = { kind: 'smtp', input: { ...what.input, minutes } };
      const other = inputKeyOf(undefined, changed);
      expect(other).not.toBe(key);
      calls.length = 0;
      expect((await attemptSend(agreed, undefined, other, changed)).sent).toBeNull();
      expect(calls).toEqual([]);
    }
  });
});

describe('relecture des voies : avis qui comptent', () => {
  it('compte de messagerie ou Microsoft 365 créé, réglé ou retiré : voies relues ; autre avis : non', () => {
    // Les actions de la messagerie ne portent pas le nom de la méthode (`secret_set`, `created`…) : le genre compte.
    expect(routesNotice([{ action: 'secret_set', entityKind: 'mail_account' }])).toBe(true);
    expect(routesNotice([{ action: 'created', entityKind: 'mail_account' }])).toBe(true);
    expect(routesNotice([{ action: 'connected', entityKind: 'm365_account' as never }])).toBe(true);
    expect(routesNotice([{ action: 'updated', entityKind: 'action' as never }])).toBe(false);
    expect(routesNotice([])).toBe(false);
    // La boîte commune et le panneau de réunion emploient cette même règle.
    expect(SOURCES['../../src/renderer/components/send-by-mail/SendByMail.tsx']).toContain('[props.projectId], routesNotice)');
    expect(panelSource).toContain('[projectId], routesNotice)');
  });
});

describe('sources : lectures sans trace, voies existantes, rien de gardé, une ligne au registre', () => {
  it('le panneau ne lit qu’avec le droit acquis et n’envoie que par l’état commun', () => {
    expect(panelSource).toContain("callIfAllowed('meetings.get'");
    expect(panelSource).toContain('loadSendRoutes(projectId)');
    // Aucun appel nu : ni `call(`, ni `callFor(` dans le module ; l'aperçu et l'envoi passent par `consent.ts` (épinglés).
    for (const [path, text] of Object.entries(SOURCES).filter(([p]) => p.includes('/features/mailsend/'))) {
      expect(text, path).not.toMatch(/\bcall\(|\bcallFor\(/);
      for (const forbidden of [/localStorage/, /sessionStorage/, /indexedDB/, /preferences\./, /connectors\.mailSends/, /connectors\.m365/]) expect(text, path).not.toMatch(forbidden);
    }
    expect(panelSource).toMatch(/askPreview\(props\.account, inputKey, what\)/);
    expect(panelSource).toMatch(/attemptSend\(state, props\.account, inputKey, what\)/);
    // Jamais d'aperçu sans pièce depuis ce panneau.
    expect(panelSource).toContain('if (block || version === null) return;');
  });

  it('seule la voie SMTP est retenue, et le panneau ne rend rien sans elle', () => {
    expect(panelSource).toContain("filter((r) => r.kind === 'smtp')");
    expect(panelSource).toContain('if (smtp.length === 0) return null;');
  });

  it('le module apporte ses panneaux de réunion après « Outlook » (compte rendu ; invitation depuis US-021) ; une ligne d’import et une ligne de liste au registre', () => {
    expect(mailsendFeature.id).toBe('mailsend');
    expect(mailsendFeature.sections ?? []).toEqual([]);
    expect(mailsendFeature.projectTabs ?? []).toEqual([]);
    const keys = meetingPanels().map((p) => p.key);
    expect(keys).toContain('mailsend-minutes');
    expect(keys.indexOf('mailsend-minutes')).toBeGreaterThan(keys.indexOf('connectors-m365'));
    expect(mailsendFeature.meetingPanels?.map((p) => p.key)).toEqual(['mailsend-invite', 'mailsend-minutes']);
    const registry = SOURCES['../../src/renderer/features/registry.ts']!;
    expect(registry.match(/mailsend/g)).toHaveLength(3);
  });
});
