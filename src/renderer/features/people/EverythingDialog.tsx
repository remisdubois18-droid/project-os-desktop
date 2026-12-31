/**
 * « Tout ce qui la concerne » (FDP-08, option A, D-469) : fenêtre ouverte depuis la fiche d'une personne, ou pour un nom qui n'est pas dans
 * la liste (D-1245), pour répondre à une demande d'accès. Elle montre les données trouvées par famille, dit ce que la recherche par le nom ne voit pas, écrit un export chiffré, et
 * rend la page lisible d'un export déjà fait (en clair, après l'avoir dit). Rien n'est modifié ni effacé. D-1432 : les courriels et téléphones
 * de ses fiches sont cherchés d'office ; un bouton permet d'en ajouter ou d'en retirer.
 */
import { useId, useState, type FormEvent } from 'react';
import { newPasswordBlocker, WORKSPACE_PASSWORD_MIN } from '../../../core/domain/workspace-password';
import { portableFileName } from '../../../core/domain/archive-paths';
import { contactsNote, PERSON_TRACE_LIMITS, PERSON_TRACE_REVIEW, privateNote, traceDay, type PersonTrace } from '../../../core/people/everything';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { MoreHelp } from '../../components/MoreHelp';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';
import { Badge, Button, ErrorBanner, Modal, Spinner } from '../../components/ui';

function Trace({ t }: { t: PersonTrace }) {
  const where = [t.projectName, [t.ref, t.title].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
  return (
    <li>
      <strong>{t.label}</strong>
      {t.field && ` · ${t.field}`}
      {where && <span className="muted"> · {where}</span>}
      {t.at && <span className="muted"> · {traceDay(t.at)}</span>} {t.trashed && <Badge>Supprimé</Badge>} {t.privateToStation && <Badge tone="warning">Hors de l’export</Badge>}
      <div>{t.text}</div>
    </li>
  );
}

/** `id` absent : la personne n'est pas dans la liste, son nom suffit. */
export function EverythingDialog({ person, onClose }: { person: { id?: string; name: string }; onClose: () => void }) {
  /** Courriels et téléphones choisis à la main ; `null` : ceux de ses fiches. */
  const [contacts, setContacts] = useState<string[] | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const wanted = { ...(person.id === undefined ? { name: person.name } : { id: person.id }), ...(contacts === null ? {} : { contacts }) };
  const id = useId();
  const toast = useToast();
  // Lue une fois à l'ouverture : la recherche parcourt tout l'espace, une modification ailleurs ne la relance pas.
  const found = useQuery(() => call('people.everything', wanted), [person.id, person.name, JSON.stringify(contacts)], () => false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [openPw, setOpenPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const blocker = newPasswordBlocker(pw, pw2, 'fichier');

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (blocker) return;
    void run(async () => {
      const target = await call('shell.chooseSaveTarget', {
        title: 'Enregistrer l’export chiffré',
        defaultPath: `${portableFileName(`Demande d’accès ${person.name}`, 'Demande d’accès', 120)}.posexport`,
        filters: [{ name: 'Export chiffré Project OS', extensions: ['posexport'] }],
      });
      if (!target) return;
      const r = await call('people.exportEverything', { ...wanted, destination: target.path, password: pw, overwrite: target.replaceConfirmed });
      setPw('');
      setPw2('');
      toast.success(`Export chiffré enregistré : ${plural(r.total, 'donnée', 'données')}`);
    });
  };

  const read = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const path = await call('shell.chooseFile', { title: 'Choisir l’export à ouvrir', filters: [{ name: 'Export chiffré Project OS', extensions: ['posexport'] }] });
      if (!path) return;
      const target = await call('shell.chooseSaveTarget', { title: 'Enregistrer la page lisible', defaultPath: 'demande-d-acces.html', filters: [{ name: 'Page lisible', extensions: ['html'] }] });
      if (!target) return;
      await call('people.openEverything', { path, password: openPw, destination: target.path, overwrite: target.replaceConfirmed });
      setOpenPw('');
      toast.success('Page lisible enregistrée. Elle n’est plus protégée : supprimez-la après usage.');
    });
  };

  const again = (e: FormEvent) => {
    e.preventDefault();
    setContacts((draft ?? '').split(/[;,\n]/).map((x) => x.trim()).filter(Boolean));
    setDraft(null);
  };

  const r = found.data;
  const kept = r ? privateNote(r.privateCount) : null;
  return (
    <Modal title={`Tout ce qui concerne ${person.name}`} onClose={onClose} wide footer={<Button onClick={onClose}>Fermer</Button>}>
      <div className="banner banner-warning" data-people="tout-limites">
        <strong>{PERSON_TRACE_REVIEW}</strong> {PERSON_TRACE_LIMITS[0]}
        <MoreHelp>
          <ul>
            {PERSON_TRACE_LIMITS.slice(1).map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </MoreHelp>
      </div>
      <ErrorBanner error={found.error ?? error} />
      {!r && !found.error && <Spinner label="Recherche dans tout l’Espace de travail…" />}
      {r && (
        <>
          <p role="status" data-people="tout-total">
            {plural(r.total, 'donnée trouvée', 'données trouvées', 'Aucune donnée trouvée')}. Écritures cherchées : {r.names.join(' ; ')}. {contactsNote(r.contacts)}
            {draft === null && (
              <Button variant="ghost" onClick={() => setDraft(r.contacts.join(' ; '))}>
                {r.contacts.length > 0 ? 'Changer les courriels et téléphones…' : 'Chercher aussi un courriel ou un téléphone…'}
              </Button>
            )}
          </p>
          {draft !== null && (
            <form onSubmit={again} className="people-form" aria-label="Courriels et téléphones à chercher">
              <div>
                <label htmlFor={`${id}-contacts`}>Courriels et téléphones, séparés par « ; »</label>
                <input id={`${id}-contacts`} autoFocus maxLength={2000} value={draft} onChange={(e) => setDraft(e.target.value)} />
              </div>
              <Button type="submit">Chercher de nouveau</Button>
            </form>
          )}
          {r.missing.map((m) => (
            <p key={m} className="banner banner-warning" data-people="tout-manque">
              {m}
            </p>
          ))}
          <div className="people-everything" tabIndex={0} role="region" aria-label="Données trouvées">
            {r.groups.map((g) => (
              <details key={g.key} open={r.total <= 30} data-trace-group={g.key}>
                <summary>
                  {g.label} ({g.total})
                </summary>
                <ul>
                  {g.entries.map((t, i) => (
                    <Trace key={i} t={t} />
                  ))}
                </ul>
                {g.total > g.entries.length && <p className="muted">{plural(g.total - g.entries.length, 'autre donnée est', 'autres données sont')} dans l’export.</p>}
              </details>
            ))}
          </div>
          <form onSubmit={save} className="people-form" aria-label="Export chiffré">
            <div>
              <label htmlFor={`${id}-pw`}>Mot de passe de l’export</label>
              <input id={`${id}-pw`} type="password" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} />
            </div>
            <div>
              <label htmlFor={`${id}-pw2`}>Confirmation</label>
              <input id={`${id}-pw2`} type="password" autoComplete="off" value={pw2} onChange={(e) => setPw2(e.target.value)} />
            </div>
            <Button type="submit" variant="primary" disabled={busy || blocker !== null} aria-describedby={`${id}-why`}>
              Enregistrer l’export chiffré…
            </Button>
          </form>
          <p className="hint" id={`${id}-why`}>
            {blocker ?? 'Sans ce mot de passe, le fichier est illisible.'} {WORKSPACE_PASSWORD_MIN} caractères au moins. {kept}
          </p>
        </>
      )}
      <details>
        <summary>Ouvrir un export déjà enregistré</summary>
        <form onSubmit={read} className="people-form" aria-label="Ouvrir un export">
          <div>
            <label htmlFor={`${id}-open`}>Mot de passe de cet export</label>
            <input id={`${id}-open`} type="password" autoComplete="off" value={openPw} onChange={(e) => setOpenPw(e.target.value)} />
          </div>
          <Button type="submit" disabled={busy || openPw === ''}>
            Enregistrer la page lisible…
          </Button>
        </form>
        <p className="hint">La page s’ouvre dans un navigateur, se relit, se corrige et s’imprime. Elle n’est plus protégée par un mot de passe : gardez-la dans un endroit sûr et supprimez-la après usage.</p>
      </details>
    </Modal>
  );
}
