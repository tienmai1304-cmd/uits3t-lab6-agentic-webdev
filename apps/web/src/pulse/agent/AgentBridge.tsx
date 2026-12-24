import { useEffect, useEffectEvent } from 'react';
import { useNavigate } from 'react-router';
import { getDossier, listDossiers, signPetition } from '../api';
import { useSignedIn } from '../hooks/useSignedIn';
import { useLeague, usePulseDispatch, useSession } from '../state/contexts';
import { useConsent } from './consent';
import { createPulseTools, type PulseToolDeps } from './pulseTools';
import { registerTools } from './webMcpHost';

/** Offers the Pulse tools to an AI agent in the browser (WebMCP) while the shell is mounted. Renders nothing. */
export function AgentBridge() {
  const navigate = useNavigate();
  const dispatch = usePulseDispatch();
  const { user } = useSession();
  const { state: league } = useLeague();
  const withToken = useSignedIn();
  const askConsent = useConsent();

  // Effect Events read the latest values, so tools are registered once and never go stale.
  const currentLeague = useEffectEvent(() => league);
  const currentAccount = useEffectEvent(() => (user ? { name: user.displayName ?? user.email } : null));
  const openDossier = useEffectEvent<PulseToolDeps['openDossier']>((dossier) => {
    void navigate(`/pulse/dossier/${dossier._id}`);
    dispatch({ type: 'notice/set', message: `An AI agent opened “${dossier.title}”.` });
  });
  const sign = useEffectEvent<PulseToolDeps['sign']>(async (dossierId, signal) => {
    const result = await withToken((token) => signPetition(token, dossierId, crypto.randomUUID(), signal));
    dispatch({ type: 'petition/signed', id: dossierId, count: result.petitionCount });
    dispatch({ type: 'notice/set', message: 'Your signature was counted.' });
    return result;
  });
  const ask = useEffectEvent<PulseToolDeps['askConsent']>((request, signal) => askConsent(request, signal));

  useEffect(() => {
    const ctrl = new AbortController();
    const tools = createPulseTools({
      getDossier,
      listDossiers: (signal) => listDossiers({}, signal),
      openDossier: (dossier) => openDossier(dossier),
      league: () => currentLeague(),
      account: () => currentAccount(),
      openSignIn: () => dispatch({ type: 'auth/set', open: true }),
      sign: (id, signal) => sign(id, signal),
      askConsent: (request, signal) => ask(request, signal),
    });
    void registerTools(tools, ctrl.signal);
    return () => ctrl.abort();
  }, [dispatch]);

  return null;
}
