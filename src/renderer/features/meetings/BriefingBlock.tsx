/** Page à lire avant la réunion (D-1072) : un texte de l'animateur, l'aperçu de la page entière, et son PDF à envoyer ou à joindre à la réunion. */
import { useState } from 'react';
import { BRIEFING_MAX, type MeetingDetail, type Preparation } from '../../../core/contracts/api/meetings';
import { typesWithTrait } from '../../../core/domain/method-model';
import { portableFileName } from '../../../core/domain/archive-paths';
import { BRIEFING_HEADINGS, briefingOf, type Briefing } from '../../../core/meetings/briefing';
import { readableNote } from '../../../core/meetings/note-text';
import { call } from '../../api/client';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import type { ProjectContext } from '../types';
import { stationZone } from './BeforeSession';
import { NoteArea, SaveState } from './NoteArea';
import { RecoveredBanner } from './RecoveredBanner';
import { useSelfSavingText } from './self-saving';

function List({ title, lines, numbered = false }: { title: string; lines: readonly string[]; numbered?: boolean }) {
  if (lines.length === 0) return null;
  const items = lines.map((l, i) => <li key={i}>{l}</li>);
  return (
    <>
      <h4>{title}</h4>
      {numbered ? <ol>{items}</ol> : <ul>{items}</ul>}
    </>
  );
}

export function BriefingPage({ b }: { b: Briefing }) {
  return (
    <div className="briefing-page" data-briefing-page>
      <h3>{b.title}</h3>
      <dl>
        {b.facts.map((f) => (
          <div key={f.label} style={{ display: 'contents' }}>
            <dt className="muted">{f.label}</dt>
            <dd>{f.value}</dd>
          </div>
        ))}
      </dl>
      {b.text && (
        <>
          <h4>{BRIEFING_HEADINGS.text}</h4>
          <p className="briefing-text">{readableNote(b.text)}</p>
        </>
      )}
      <List title={`${BRIEFING_HEADINGS.agenda}${b.length ? ` (${b.length})` : ''}`} lines={b.agenda.map((p) => (p.plan ? `${p.title} (${p.plan})` : p.title))} numbered />
      <List title={BRIEFING_HEADINGS.decisions} lines={b.decisions} />
      <List title={BRIEFING_HEADINGS.files} lines={b.files} />
      {b.previous && <List title={b.previous.title} lines={b.previous.lines} />}
    </div>
  );
}

export function BriefingBlock({ detail, ctx, prep }: { detail: MeetingDetail; ctx: ProjectContext; prep: Preparation | null }) {
  const meetingId = detail.meeting.id;
  const editable = detail.editable.agenda;
  const text = useSelfSavingText(`briefing:${meetingId}`, detail.briefing ?? '', { editable, send: (briefing, before) => call('meetings.updateBriefing', { meetingId, briefing, before }) });
  const [open, setOpen] = useState(false);
  const { run, error, busy } = useRunner();
  const decisionTypes = new Set(typesWithTrait(ctx.method.definition, 'decision').map((t) => t.key));
  const page = briefingOf(ctx.method.definition, { ...detail, briefing: text.value }, prep, new Set(ctx.items.filter((i) => decisionTypes.has(i.typeKey)).map((i) => i.id)), stationZone());
  const write = (attach: boolean) =>
    run(async () => {
      if (!(await text.save())) throw new Error('Le texte n’a pas pu être enregistré : rien n’a été écrit.');
      const target = await call('shell.chooseSaveTarget', {
        title: 'Page à lire avant la réunion',
        defaultPath: `${portableFileName(`A lire avant ${detail.meeting.ref} ${detail.meeting.title}`, 'A-lire-avant', 120)}.pdf`,
        filters: [{ name: 'Document PDF', extensions: ['pdf'] }],
      });
      if (!target) return null;
      const done = await call('meetings.exportBriefing', { meetingId, targetPath: target.path, overwrite: target.replaceConfirmed });
      if (attach) await call('meetings.addAttachment', { meetingId, sourcePath: done.path });
      return done.path;
    }, (path) => (path ? (attach ? 'Page écrite et jointe à la réunion' : `Page écrite : ${path}`) : ''));
  if (!editable && !text.value) return null;
  return (
    <section className="meetings-block" aria-labelledby="meetings-briefing-h" data-briefing>
      <h3 id="meetings-briefing-h">Page à lire avant la réunion</h3>
      <p className="small muted">Écrivez ce que chacun doit savoir en arrivant. L’ordre du jour, les décisions à prendre, les pièces jointes et les suites de la réunion précédente s’y ajoutent seuls.</p>
      <label htmlFor="meetings-briefing" className="sr-only">
        Texte à lire avant la réunion
      </label>
      {text.recovered && editable && <RecoveredBanner what="page à lire avant la réunion" copy={text.recovered} onRestore={text.restore} onDiscard={text.discard} />}
      <NoteArea id="meetings-briefing" rows={4} value={text.value} editable={editable} what="page à lire avant" maxLength={BRIEFING_MAX} onChange={text.setValue} onLeave={() => void text.save()} />
      <ErrorBanner error={text.error} />
      <div className="meetings-point-tools">
        <Button size="sm" onClick={() => setOpen(true)}>
          Voir la page
        </Button>
        <SaveState dirty={text.dirty} state={text.state} joined={text.joined} />
      </div>
      {open && (
        <Modal
          title="Page à lire avant la réunion"
          onClose={() => setOpen(false)}
          footer={
            <>
              <Button onClick={() => setOpen(false)}>Fermer</Button>
              {detail.editable.content && (
                <Button disabled={busy} onClick={() => void write(true)}>
                  Écrire le PDF et le joindre…
                </Button>
              )}
              <Button variant="primary" disabled={busy} onClick={() => void write(false)}>
                Écrire le PDF…
              </Button>
            </>
          }
        >
          <ErrorBanner error={error} />
          <BriefingPage b={page} />
        </Modal>
      )}
    </section>
  );
}
