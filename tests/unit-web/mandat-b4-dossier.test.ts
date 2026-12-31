/**
 * Mandat D-288, tranche B-4 — règles du dossier de séance et de la répétition, côté écran (harnais `tests/unit-web/`) :
 * - L2bis-A1 : participants et rôles repris de la réunion précédente sans doublon ; décisions attendues d'un point
 *   d'avancement ajoutées une seule fois ;
 * - L2bis-D4 : pièces PDF et images projetables ;
 * - L2bis-D2, D10 : répétition d'une pièce (pages, notes, effets non restitués, motifs d'échec, aide LibreOffice) ;
 * - L2bis-E1 : version présentée affichée avec les propositions (pièce retirée dite).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Attachment, MeetingDetail, MeetingProposal, Participant } from '../../src/core/contracts/api/meetings';
import { ApiError } from '../../src/renderer/api/client';

(globalThis as unknown as { window: object }).window = { localStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } };

const { attachDocumentVersion, decisionsToAdd, participantsToCopy } = await import('../../src/renderer/features/meetings/PreparationPanel');
const { effectWords, isProjectableAttachment, presentedNow, rehearseAttachment, rememberPresented } = await import('../../src/renderer/features/meetings/SlidesPane');
const { PresentedProvenance } = await import('../../src/renderer/features/meetings/MeetingView');

const person = (id: string, name: string, role: string | null): Participant => ({ id, meetingId: 'm', name, role, attendance: 'unknown' as Participant['attendance'], position: 0 });

describe('L2bis-A1 : reprise depuis la réunion précédente et le point d’avancement', () => {
  it('participants : rôles gardés, présence jamais reprise, aucun doublon (même nom, casse ignorée)', () => {
    const previous = [person('p1', 'Camille Test', 'Animatrice'), person('p2', 'Référent métier', 'Valide la recette'), person('p3', 'Lou', 'Membre'), person('p4', '  camille test ', null)];
    const current = [person('c1', 'référent MÉTIER', null)];
    expect(participantsToCopy(previous, current)).toEqual([
      { name: 'Camille Test', role: 'Animatrice' },
      { name: 'Lou', role: 'Membre' },
    ]);
    expect(participantsToCopy(previous, [...current, person('c2', 'Camille Test', null), person('c3', 'Lou', null)])).toEqual([]);
  });

  it('décisions attendues du point : celles qui ne sont pas encore à l’ordre du jour, dans l’ordre du point ; point sans valeurs figées : rien', () => {
    const entry = (id: string) => ({ id, ref: id.toUpperCase(), title: id, typeLabel: 'Décision', stateLabel: null, date: null });
    const frozen = { pendingDecisions: [entry('d1'), entry('d2'), entry('d3')] } as unknown as NonNullable<Parameters<typeof decisionsToAdd>[0]['frozen']>;
    expect(decisionsToAdd({ frozen }, ['d2'])).toEqual(['d1', 'd3']);
    expect(decisionsToAdd({ frozen: null }, [])).toEqual([]);
    expect(decisionsToAdd({}, [])).toEqual([]);
  });
});

const attachment = (fileName: string, state: Attachment['file']['state'] = 'available'): Attachment => ({
  id: `att-${fileName}`,
  meetingId: 'm',
  fileName,
  relativePath: `files/meetings/m/${fileName}`,
  absolutePath: `/espace/files/meetings/m/${fileName}`,
  size: 10,
  sha256: 'a'.repeat(64),
  addedAt: '2026-12-07T09:00:00Z',
  addedBy: 'Camille',
  file: { state, restorable: true, detail: null },
});

/** Visionneuse simulée : nombre de pages fixé, rendu d'une image JPEG. */
function fakeSession(pages: number, log: string[]) {
  return () =>
    ({
      begin: () => 1,
      isCurrent: () => true,
      open: async () => (log.push('pdf'), true),
      openImage: async (_g: number, url: string) => (log.push(url.slice(0, 15)), true),
      get pageCount() {
        return pages;
      },
      render: async (_g: number, n: number) => `data:image/jpeg;base64,/9j/page${n}`,
      close: () => void log.push('close'),
    }) as never;
}

describe('L2bis-D4 : pièces projetables', () => {
  it('présentations, PDF et images (liste de la visionneuse) ; ni texte, ni SVG', () => {
    for (const ok of ['a.pptx', 'a.odp', 'a.pdf', 'a.PNG', 'a.jpeg', 'a.webp']) expect(isProjectableAttachment(ok)).toBe(true);
    for (const no of ['a.txt', 'a.svg', 'a.docx', '.pdf']) expect(isProjectableAttachment(no)).toBe(false);
  });
});

describe('L2bis-D2, D10 : répétition d’une pièce avant la séance', () => {
  it('présentation convertie : pages, notes non vides, effets, convertisseur, première diapositive ; la visionneuse est refermée', async () => {
    const log: string[] = [];
    const ask = (async (m: string) => {
      expect(m).toBe('meetings.slideDeck');
      return { attachmentId: 'x', path: '/tmp/x.pdf', converter: 'LibreOffice 7', pdfBase64: 'JVBERi0=', notes: ['Dire le budget', null, '  '], effects: [{ slide: 2, kinds: ['transition', 'video'] }] };
    }) as never;
    const r = await rehearseAttachment(attachment('support.pptx'), ask, fakeSession(3, log));
    expect(r).toMatchObject({ ok: true, pages: 3, withNotes: 1, converter: 'LibreOffice 7', effects: [{ slide: 2, kinds: ['transition', 'video'] }], firstSlide: 'data:image/jpeg;base64,/9j/page1', message: null });
    expect(effectWords(['transition', 'video'])).toBe('transition, vidéo');
    expect(log).toEqual(['pdf', 'close']);
  });

  it('image jointe : une page, notes non lisibles, sans convertisseur', async () => {
    const log: string[] = [];
    const ask = (async () => ({ attachmentId: 'x', path: '/p.png', converter: '', pdfBase64: 'iVBORw0=', kind: 'image', imageType: 'image/png' })) as never;
    const r = await rehearseAttachment(attachment('photo.png'), ask, fakeSession(1, log));
    expect(r).toMatchObject({ ok: true, pages: 1, withNotes: null, converter: '' });
    expect(log[0]).toBe('data:image/png;');
  });

  it('panne : fichier absent sur ce poste (aucun appel), LibreOffice absent (aide), fichier abîmé (motif)', async () => {
    let called = 0;
    const never = (async () => {
      called += 1;
      throw new Error('ne doit pas être appelé');
    }) as never;
    const missing = await rehearseAttachment(attachment('support.pptx', 'missing'), never, fakeSession(1, []));
    expect(missing.ok).toBe(false);
    expect(missing.message).toContain('n’est pas disponible sur ce poste');
    // D-538 : en chemin, il n'y a rien à rétablir.
    const enChemin = await rehearseAttachment({ ...attachment('support.pptx', 'missing'), file: { state: 'missing', restorable: false, detail: null, awaited: 'coming' } }, never, fakeSession(1, []));
    expect(enChemin.message).toBe('le fichier de la pièce n’est pas encore arrivé sur cet ordinateur. Il viendra de l’équipe lors d’un prochain échange.');
    expect(called).toBe(0);
    const absent = (async () => {
      throw new ApiError('UNSUPPORTED', 'Pour voir ce fichier dans l’application, installez LibreOffice (gratuit).', { converter: 'absent', family: 'presentation' });
    }) as never;
    const noLo = await rehearseAttachment(attachment('support.pptx'), absent, fakeSession(1, []));
    expect(noLo).toMatchObject({ ok: false, help: { state: 'absent', family: 'presentation' } });
    const broken = (async () => {
      throw new ApiError('VALIDATION', 'Ce fichier n’a pas pu être lu : il est abîmé ou n’est pas du format annoncé.');
    }) as never;
    const bad = await rehearseAttachment(attachment('faux.pdf'), broken, fakeSession(1, []));
    expect(bad).toMatchObject({ ok: false, message: 'Ce fichier n’a pas pu être lu : il est abîmé ou n’est pas du format annoncé.' });
    expect(bad.help).toBeUndefined();
  });
});

describe('L2bis-E1 : version présentée avec les propositions', () => {
  const proposal = (id: string, title: string, presented: MeetingProposal['presented'], agendaId: string | null = null): MeetingProposal =>
    ({ proposal: { id, payload: { title, fields: {} } }, agendaId, alerts: [], resultItem: null, presented }) as unknown as MeetingProposal;
  const detail = (proposals: MeetingProposal[], attachments: Attachment[]) =>
    ({ proposals, attachments, agenda: [{ id: 'ag1', title: 'Recette métier' }] }) as unknown as MeetingDetail;

  it('pièce, diapositive, point ; pièce retirée depuis dite ; rien sans proposition faite pendant une projection', () => {
    const piece = attachment('v2-Support.pdf');
    const html = renderToStaticMarkup(
      createElement(PresentedProvenance, {
        detail: detail(
          [
            proposal('p1', 'Faire le test hors ligne', { attachmentId: piece.id, fileName: 'v2-Support.pdf', sha256: 'b'.repeat(64), slide: 3 }, 'ag1'),
            proposal('p2', 'Relancer', { attachmentId: 'retiree', fileName: 'v1-Support.pdf', sha256: 'c'.repeat(64), slide: null }),
            proposal('p3', 'Sans projection', null),
          ],
          [piece],
        ),
      }),
    );
    expect(html).toContain('« Faire le test hors ligne » (point « Recette métier ») : proposé pendant la projection de « v2-Support.pdf », diapositive 3');
    expect(html).toContain('« v1-Support.pdf » — pièce retirée depuis');
    expect(html).not.toContain('Sans projection');
    expect(renderToStaticMarkup(createElement(PresentedProvenance, { detail: detail([proposal('p3', 'Sans projection', null)], []) }))).toBe('');
    expect(presentedNow('m')).toBeNull();
  });

  it('pièce projetée retenue pour la réunion (pièce et diapositive), oubliée à la fermeture ; une autre réunion n’en voit rien', () => {
    rememberPresented('m', { id: 'att-1' }, 4);
    expect(presentedNow('m')).toEqual({ attachmentId: 'att-1', slide: 4 });
    expect(presentedNow('autre')).toBeNull();
    rememberPresented('m', { id: 'att-1' }, 5);
    expect(presentedNow('m')).toEqual({ attachmentId: 'att-1', slide: 5 });
    rememberPresented('m', null, 5);
    expect(presentedNow('m')).toBeNull();
  });
});

describe('L2bis-C2 : version jointe contrôlée sur son empreinte (réserve R2)', () => {
  const version = { version: 2, absolutePath: '/espace/documents/d/v2-Support.pdf', sha256: 'b'.repeat(64), intact: true };
  const joined = (sha256: string): Attachment => ({ ...attachment('v2-Support.pdf'), id: 'att-v2', sha256 });

  it('même empreinte : la pièce est gardée, aucun retrait', async () => {
    const calls: Array<[string, unknown]> = [];
    const ask = (async (m: string, p: unknown) => {
      calls.push([m, p]);
      return joined('b'.repeat(64));
    }) as never;
    const a = await attachDocumentVersion('m', version, ask);
    expect(a?.id).toBe('att-v2');
    expect(calls).toEqual([['meetings.addAttachment', { meetingId: 'm', sourcePath: version.absolutePath, asIs: true }]]);
  });

  it('panne : fichier de la version altéré après l’affichage de la liste → pièce retirée aussitôt, refus clair', async () => {
    const calls: Array<[string, unknown]> = [];
    const ask = (async (m: string, p: unknown) => {
      calls.push([m, p]);
      return m === 'meetings.addAttachment' ? joined('c'.repeat(64)) : null;
    }) as never;
    await expect(attachDocumentVersion('m', version, ask)).rejects.toThrow('Le fichier de la version 2 a été altéré');
    expect(calls).toEqual([
      ['meetings.addAttachment', { meetingId: 'm', sourcePath: version.absolutePath, asIs: true }],
      ['meetings.removeAttachment', { id: 'att-v2', unwanted: true }],
    ]);
  });

  it('version déjà connue comme altérée : aucun appel', async () => {
    let called = 0;
    const ask = (async () => {
      called += 1;
      return null;
    }) as never;
    expect(await attachDocumentVersion('m', { ...version, intact: false }, ask)).toBeNull();
    expect(called).toBe(0);
  });
});
