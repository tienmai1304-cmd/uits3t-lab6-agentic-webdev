import { createContext, use } from 'react';
import type { ToolCallOptions } from './webMcpHost';

export interface ConsentRequest {
  /** What will happen, as the dialog title: "Sign this petition?" */
  title: string;
  /** Everything the person needs to decide: what, where and in whose name. */
  details: string;
  /** Label of the approving button. */
  approveLabel: string;
}

/**
 * approved     the person pressed the approving button
 * declined     the person said no, or closed the dialog
 * not-asked    the question never got an answer: cancelled, or another one was open
 */
export type ConsentAnswer = 'approved' | 'declined' | 'not-asked';
export type AskConsent = (request: ConsentRequest, signal?: AbortSignal) => Promise<ConsentAnswer>;

export const ConsentContext = createContext<AskConsent | null>(null);

export function useConsent(): AskConsent {
  const ask = use(ConsentContext);
  if (!ask) throw new Error('useConsent must be used inside <ConsentProvider>');
  return ask;
}

/**
 * Every mutating tool goes through here. `requestUserInteraction` is only the
 * browser's way to bring the page forward; the answer always comes from our own
 * dialog, so a browser without that method asks exactly the same question.
 */
export function consentFor(ask: AskConsent, options: ToolCallOptions, request: ConsentRequest): Promise<ConsentAnswer> {
  const show = () => ask(request, options.signal);
  return options.requestUserInteraction ? options.requestUserInteraction(show) : show();
}
