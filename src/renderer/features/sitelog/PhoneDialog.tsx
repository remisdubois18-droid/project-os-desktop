/**
 * « Noter avec un téléphone… » (D-1560, D-1561, UC-16) : écrire la page du journal à emporter, puis reprendre ses journées. Ce qui vient du téléphone
 * se relit avant d'entrer dans le projet ; rien n'est créé sans ce geste.
 */
import { useId, useState } from 'react';
import type { SiteNotesImported, SiteNotesPreview } from '../../../core/contracts/api/sitelog';
import { portableFileName } from '../../../core/domain/archive-paths';
import { isSettled, SITE_NOTES_EXTENSION, type PlannedDay } from '../../../core/sitelog';
import { call } from '../../api/client';
import { formatDate, weekdayOf } from '../../components/dates';
import { PhoneHowTo } from '../../components/PhoneHowTo';
import { PHONE_ERASE } from '../../components/phone-erase';
import { plural } from '../../components/text';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';

const NOTES_FILTER = [{ name: 'Journal rempli sur un téléphone', extensions: [SITE_NOTES_EXTENSION, 'txt'] }];
interface Received {
  filePath: string;
  preview: SiteNotesPreview;
}
interface Props {
  projectId: string;
  projectName: string;
  onClose: () => void;
}

export function PhoneDialog(props: Props) {
  const [received, setReceived] = useState<Received | null>(null);
  const [done, setDone] = useState<SiteNotesImported | null>(null);
  if (done) return <Done done={done} onClose={props.onClose} />;
  if (received) return <Review projectId={props.projectId} received={received} onDone={setDone} onBack={() => setReceived(null)} onClose={props.onClose} />;
  return <Prepare {...props} onRead={setReceived} />;
}

function Prepare({ projectId, projectName, onRead, onClose }: Props & { onRead: (r: Received) => void }) {
  const id = useId();
  const { run, error, busy } = useRunner({ once: true });
  const save = () =>
    run(async () => {
      const target = await call('shell.chooseSaveTarget', { title: 'Enregistrer la page à emporter', defaultPath: `${portableFileName(`Journal de chantier ${projectName}`, 'Journal', 100)}.html`, filters: [{ name: 'Page à remplir', extensions: ['html'] }] });
      return target && (await call('sitelog.exportSheet', { projectId, targetPath: target.path, overwrite: target.replaceConfirmed })).path;
    }, (path) => (path ? `Page enregistrée : ${path}` : ''));
  const read = async () => {
    const got = await run(async () => {
      const filePath = await call('shell.chooseFile', { title: 'Choisir le journal rapporté du téléphone', filters: NOTES_FILTER });
      return filePath ? { filePath, preview: await call('sitelog.readNotes', { projectId, filePath }) } : null;
    });
    if (got) onRead(got);
  };
  return (
    <Modal title="Noter avec un téléphone" wide onClose={onClose} footer={<Button onClick={onClose}>Fermer</Button>}>
      <ErrorBanner error={error} />
      <section className="sitelog-phone" aria-labelledby={`${id}-go`}>
        <h3 id={`${id}-go`}>1. Une seule fois</h3>
        <p>Enregistrez une page à remplir sur place, photos comprises, même sans réseau. Elle sert plusieurs jours de suite.</p>
        <p>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            Enregistrer la page
          </Button>
        </p>
        <PhoneHowTo shows="nom du projet et entreprises" />
      </section>
      <section className="sitelog-phone" aria-labelledby={`${id}-back`}>
        <h3 id={`${id}-back`}>2. Le soir, ou quand vous voulez</h3>
        <p>Copiez sur cet ordinateur le fichier que la page a enregistré. Vous relirez les journées avant qu’elles entrent dans le projet.</p>
        <Button disabled={busy} onClick={() => void read()}>
          Reprendre les notes…
        </Button>
      </section>
    </Modal>
  );
}

const about = (d: PlannedDay): string =>
  d.gone ? 'Déjà importée, puis supprimée : elle ne revient pas.' : d.itemId === null ? 'Journée à créer.' : isSettled(d) ? `Déjà dans le projet (${d.ref}).` : `S’ajoute à ${d.ref}. Rien n’y est effacé.`;

function Review({ projectId, received: { filePath, preview: p }, onDone, onBack, onClose }: { projectId: string; received: Received; onDone: (d: SiteNotesImported) => void; onBack: () => void; onClose: () => void }) {
  const [skip, setSkip] = useState<readonly string[]>([]);
  const { run, error, busy } = useRunner({ once: true });
  const fresh = p.days.filter((d) => !isSettled(d));
  const kept = fresh.filter((d) => !skip.includes(d.id));
  const stopped = p.problems.length > 0 || p.days.some((d) => d.problems.length > 0 && !skip.includes(d.id));
  const add = async () => {
    const got = await run(() => call('sitelog.importNotes', { projectId, filePath, digest: p.digest, skip: [...skip] }));
    if (got) onDone(got);
  };
  return (
    <Modal
      title="Relire le journal du téléphone"
      wide
      unsaved
      onClose={onClose}
      footer={
        <>
          <Button disabled={busy} onClick={onBack}>
            Retour
          </Button>
          <Button variant="primary" disabled={busy || kept.length === 0 || stopped} onClick={() => void add()}>
            {busy ? 'Ajout en cours…' : 'Ajouter au projet'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} title="Les journées n’ont pas été ajoutées." />
      {p.problems.map((x) => (
        <div key={x} className="banner banner-warning" role="alert">
          {x}
        </div>
      ))}
      {fresh.length === 0 && <p role="status">{p.days.some((d) => d.toReport.length > 0) ? 'Rien de nouveau à ajouter, mais le téléphone et le projet se contredisent : corrigez la journée si besoin.' : 'Ces journées sont déjà dans le projet : il n’y a rien à ajouter.'}</p>}
      <ul className="sitelog-days">
        {p.days.map((d) => {
          const name = `${weekdayOf(d.date)} ${formatDate(d.date)}`;
          return (
            <li key={d.id} data-noted={d.date}>
              {isSettled(d) && d.problems.length === 0 ? (
                <strong>{name}</strong>
              ) : (
                <label>
                  <input type="checkbox" checked={!skip.includes(d.id)} disabled={busy} onChange={(e) => setSkip(e.target.checked ? skip.filter((x) => x !== d.id) : [...skip, d.id])} /> <strong>{name}</strong>
                </label>
              )}
              <div className="sitelog-note">{about(d)}</div>
              {d.adds.length > 0 && (
                <dl className="sitelog-adds">
                  {d.adds.map((a) => (
                    <div key={a.label}>
                      <dt>{a.label}</dt>
                      <dd>{a.text}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {d.photos > 0 && <div>{plural(d.photos, 'photo', 'photos')}</div>}
              {d.toReport.length > 0 && <Lines className="sitelog-differs" title="À vérifier, le projet n’est pas changé :" lines={d.toReport} />}
              {d.problems.length > 0 && <Lines className="sitelog-differs" title="À corriger sur le téléphone, ou décochez cette journée :" lines={d.problems} />}
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

const Lines = ({ className, title, lines }: { className?: string; title: string; lines: readonly string[] }) => (
  <div className={className}>
    <strong>{title}</strong>
    <ul>
      {lines.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  </div>
);

function Done({ done, onClose }: { done: SiteNotesImported; onClose: () => void }) {
  const list = (days: readonly string[]) => (days.length > 0 ? ` (${days.map(formatDate).join(', ')})` : '');
  return (
    <Modal title="Journal complété" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Terminer</Button>}>
      <p role="status">
        {plural(done.created.length, 'journée créée', 'journées créées', 'Aucune journée créée')}
        {list(done.created)}, {plural(done.completed.length, 'journée complétée', 'journées complétées', 'aucune journée complétée')}
        {list(done.completed)}, {plural(done.photos, 'photo ajoutée', 'photos ajoutées', 'aucune photo ajoutée')}.
      </p>
      {done.failed.length > 0 && (
        <div className="banner banner-warning" role="alert">
          <Lines title="Des photos n’ont pas été ajoutées. Reprenez le même fichier pour réessayer : rien ne sera doublé." lines={done.failed} />
        </div>
      )}
      {done.toReport.length > 0 && (
        <div className="banner banner-warning" role="alert">
          <Lines title="À vérifier : le projet dit autre chose que le téléphone, et n’a pas été changé." lines={done.toReport} />
        </div>
      )}
      {done.failed.length === 0 && <p className="small muted">Continuez sur la même page demain. Une fois le chantier fini : {PHONE_ERASE.charAt(0).toLowerCase() + PHONE_ERASE.slice(1)}</p>}
    </Modal>
  );
}
