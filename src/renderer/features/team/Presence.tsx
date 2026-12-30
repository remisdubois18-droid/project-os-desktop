/** Qui est là (D-540) : dans la fiche d'un élément, dans la fiche d'un projet, et le réglage de la page « Équipe ». */
import { useEffect, useRef, useState } from 'react';
import type { ItemFieldMarksContext, OpenedByContext } from '../types';
import { call } from '../../api/client';
import { Avatar } from '../../components/Avatar';
import { ErrorBanner } from '../../components/ui';
import { useOpenSheet } from '../../components/open-sheets';
import { useRunner } from '../../components/use-runner';
import { byPerson, keepPresence, usePresence } from './presence-store';
import { HIDDEN_NOTE, PRESENCE_LABEL, sheetLines, withPresent, type SheetLine } from './team-texts';

/** « Bo modifie cette fiche en ce moment. » Rien quand personne d'autre ne l'a ouverte. */
export function ItemPresence({ ctx: { projectId, item, dirty = false } }: { ctx: ItemFieldMarksContext }) {
  return <OpenedBy ctx={{ projectId, itemId: item.id, dirty }} />;
}

/** La même chose pour un écran qui n'est pas une fiche (D-1205) : « Bo écrit aussi dans cette réunion. » */
export function OpenedBy({ ctx: { projectId, itemId, dirty, what } }: { ctx: Omit<OpenedByContext, 'what'> & Partial<Pick<OpenedByContext, 'what'>> }) {
  useOpenSheet(projectId, itemId, dirty);
  const lines = sheetLines(byPerson(usePresence().present), itemId, what);
  return (
    <>
      <Announced key={itemId} lines={lines} />
      <div data-testid="item-presence" className={lines.length > 0 ? 'item-presence' : undefined}>
        {lines.map((l) => (
          <p key={l.key} className={l.editing ? 'is-editing' : undefined}>
            <Avatar name={l.name} />
            {l.text}
          </p>
        ))}
      </div>
    </>
  );
}

/** Dit à voix haute une seule fois que quelqu'un a ouvert la fiche, puis qu'il la modifie : les allers-retours ne sont pas relus. */
function Announced({ lines }: { lines: readonly SheetLine[] }) {
  const said = useRef(new Set<string>());
  const [text, setText] = useState('');
  useEffect(() => {
    const fresh = lines.filter((l) => !said.current.has(l.text));
    if (fresh.length === 0) return;
    for (const l of fresh) said.current.add(l.text);
    setText(fresh.map((l) => l.text).join(' '));
  }, [lines]);
  return (
    <p className="sr-only" role="status">
      {text}
    </p>
  );
}

/** Dans la fiche d'un projet partagé : qui y travaille en ce moment. */
export function ProjectPresence({ projectId, memberIds }: { projectId: string; memberIds: readonly string[] }) {
  const { present } = usePresence();
  const people = byPerson(present).filter((p) => !p.me && memberIds.includes(p.memberId));
  if (people.length === 0) return null;
  return (
    <p className="team-present" data-testid="project-presence">
      {withPresent(people.map((p) => ({ name: p.name, here: p.computers.some((c) => c.opened.some((o) => o.projectId === projectId)) })))}
    </p>
  );
}

/** Réglage de cet ordinateur, sous la liste des membres. */
export function PresenceSetting() {
  const { shown } = usePresence();
  const runner = useRunner({ once: true });
  return (
    <div className="team-presence-setting">
      <label className="checkbox">
        <input
          type="checkbox"
          checked={shown}
          disabled={runner.busy}
          onChange={(e) => {
            const next = e.target.checked;
            void runner.run(() => call('team.setPresence', { shown: next }).then(keepPresence));
          }}
        />
        {PRESENCE_LABEL}
      </label>
      <p className="muted small">{HIDDEN_NOTE}</p>
      <ErrorBanner error={runner.error} />
    </div>
  );
}
