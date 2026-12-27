/**
 * Identification auprès du proxy du réseau (D-749, D-750) : bandeau quand un proxy attend une réponse, fenêtre pour la donner, carte dans « Coffre à
 * mots de passe ». Le mot de passe part une fois vers la partie locale et n'en revient jamais.
 */
import { useState, type FormEvent } from 'react';
import type { ProxyEntry } from '../../core/contracts/api/network';
import { call, toApiError } from '../api/client';
import { useQuery } from '../api/hooks';
import { useToast } from './toast';
import { Badge, Button, FormField, Modal } from './ui';

/** `vault` : état du coffre ; ce qu'il garde n'est lu qu'ouvert. */
function useProxies(vault?: string): ProxyEntry[] {
  return useQuery(() => call('network.proxies'), [vault], (notices) => notices.some((n) => n.entityKind === 'network')).data?.proxies ?? [];
}

/** Une réponse à la fois : `run` rend vrai si le geste a réussi. */
function useGesture() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>, done: string): Promise<boolean> => {
    setBusy(true);
    setFailure(null);
    try {
      await fn();
      toast.success(done);
      return true;
    } catch (e) {
      setFailure(toApiError(e).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, failure, run };
}

const DONE = 'Le proxy a accepté votre identification';

function ProxyDialog({ proxy, onClose }: { proxy: ProxyEntry; onClose: () => void }) {
  const [username, setUsername] = useState(proxy.username ?? '');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const { busy, failure, run } = useGesture();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await run(() => call('network.proxyPassword', { id: proxy.id, username: username.trim(), password, ...(proxy.inClear ? { inClear: true as const } : {}) }), DONE);
    if (ok) onClose();
    else setPassword('');
  };
  const withWindows = async () => {
    if (await run(() => call('network.proxyWindows', { id: proxy.id }), DONE)) onClose();
  };

  return (
    <Modal
      title="S’identifier auprès du proxy"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          {proxy.typed && (
            <Button variant={proxy.windows ? 'secondary' : 'primary'} type="submit" form="proxy-login" disabled={busy || username.trim() === '' || password === '' || (proxy.inClear && !agreed)}>
              Utiliser cet identifiant
            </Button>
          )}
          {proxy.windows && (
            <Button variant="primary" disabled={busy} onClick={() => void withWindows()}>
              Utiliser mon compte Windows
            </Button>
          )}
        </>
      }
    >
      <p>
        Votre réseau passe par le proxy <strong>{proxy.name}</strong>. Il demande qui vous êtes avant de laisser sortir les connecteurs et l’IA en ligne.
      </p>
      <p className="muted">Ne répondez que si vous reconnaissez ce réseau, par exemple celui de votre organisation. Votre choix servira ensuite sans question pour ce proxy, jusqu’à « Oublier ».</p>
      {failure && (
        <div className="banner banner-error" role="alert">
          {failure}
        </div>
      )}
      {proxy.windows && <p>Votre compte Windows suffit le plus souvent. Project OS ne voit pas son mot de passe. Le proxy, lui, reçoit une preuve calculée à partir de ce mot de passe.</p>}
      {!proxy.windows && !proxy.typed && <p>Project OS ne sait pas répondre à ce genre d’identification. Voyez avec votre service informatique.</p>}
      {proxy.typed && (
        <form id="proxy-login" onSubmit={(e) => void submit(e)}>
          {proxy.windows && <h3>Ou avec un autre identifiant</h3>}
          <FormField label="Identifiant" htmlFor="proxy-username" hint="Celui donné par votre organisation, parfois sous la forme DOMAINE\nom.">
            <input id="proxy-username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" spellCheck={false} maxLength={256} />
          </FormField>
          <FormField label="Mot de passe" htmlFor="proxy-password" hint="Essayé une fois, puis gardé dans le coffre de ce poste s’il est accepté.">
            <input id="proxy-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" maxLength={256} />
          </FormField>
          {proxy.inClear && (
            <label className="checkbox">
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span>J’accepte que ce mot de passe circule lisible sur le réseau. Ce proxy ne sait pas le recevoir autrement.</span>
            </label>
          )}
        </form>
      )}
    </Modal>
  );
}

/** En tête de tout écran, tant qu'un proxy attend. « Plus tard » vaut jusqu'au lancement suivant ; la carte reste dans les Paramètres. */
export function ProxyBanner() {
  const proxies = useProxies();
  const [later, setLater] = useState<ReadonlySet<string>>(new Set());
  const [open, setOpen] = useState(false);
  const proxy = proxies.find((p) => p.state !== 'ready' && !later.has(p.id));
  if (!proxy) return null;
  return (
    <>
      <div className="banner banner-warning" role="status" data-proxy-banner="">
        <strong>{proxy.state === 'refused' ? 'Le proxy de votre réseau a refusé votre identification.' : 'Le proxy de votre réseau demande une identification.'}</strong> Les connecteurs et l’IA en ligne
        attendent.{' '}
        <Button size="sm" variant="primary" onClick={() => setOpen(true)}>
          S’identifier…
        </Button>{' '}
        <Button size="sm" variant="ghost" onClick={() => setLater(new Set([...later, proxy.id]))}>
          Plus tard
        </Button>
      </div>
      {open && <ProxyDialog key={proxy.id} proxy={proxy} onClose={() => setOpen(false)} />}
    </>
  );
}

const STATE: Record<ProxyEntry['state'], { label: string; tone: string }> = {
  waiting: { label: 'Identification demandée', tone: 'warn' },
  refused: { label: 'Identification refusée', tone: 'warn' },
  ready: { label: 'Identification acceptée', tone: 'ok' },
};

function ProxyRow({ proxy }: { proxy: ProxyEntry }) {
  const [open, setOpen] = useState(false);
  const { busy, failure, run } = useGesture();
  return (
    <div className="vault-block" data-proxy={proxy.name}>
      <p>
        <strong>{proxy.name}</strong> <Badge tone={STATE[proxy.state].tone}>{STATE[proxy.state].label}</Badge>
      </p>
      {proxy.choice && <p className="muted">{proxy.choice === 'windows' ? 'Avec votre compte Windows.' : `Avec l’identifiant « ${proxy.username} ». Le mot de passe est dans le coffre.`}</p>}
      {failure && (
        <div className="banner banner-error" role="alert">
          {failure}
        </div>
      )}
      <div className="actions">
        <Button variant={proxy.state === 'ready' ? 'secondary' : 'primary'} disabled={busy} onClick={() => setOpen(true)}>
          {proxy.choice ? 'Changer…' : 'S’identifier…'}
        </Button>
        {proxy.state === 'refused' && (
          <Button disabled={busy} onClick={() => void run(() => call('network.proxyRetry', { id: proxy.id }), DONE)}>
            Essayer de nouveau
          </Button>
        )}
        {proxy.choice && (
          <Button variant="ghost" disabled={busy} onClick={() => void run(() => call('network.proxyForget', { id: proxy.id }), 'Identification oubliée')}>
            Oublier
          </Button>
        )}
      </div>
      {open && <ProxyDialog proxy={proxy} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** Carte de « Coffre à mots de passe » : absente tant qu'aucun proxy n'a rien demandé. */
export function ProxyCard({ vault }: { vault?: string | undefined }) {
  const proxies = useProxies(vault);
  if (!proxies.length) return null;
  return (
    <section className="card" aria-labelledby="proxy-login-title" data-proxy-card="">
      <h2 id="proxy-login-title">Proxy de votre réseau</h2>
      <p className="muted">Votre réseau demande une identification avant de laisser sortir les connecteurs et l’IA en ligne.</p>
      {proxies.map((p) => (
        <ProxyRow key={p.id} proxy={p} />
      ))}
    </section>
  );
}
