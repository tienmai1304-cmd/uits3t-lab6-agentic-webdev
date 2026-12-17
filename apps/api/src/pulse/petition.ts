import { z } from 'zod';

/**
 * One UUID per user action, created in the browser. A retry after a timeout sends
 * the same id, so the server can tell "again" from "once more".
 */
export const SignPetitionSchema = z.strictObject({ clientRequestId: z.uuid() });

export interface SignatureInput {
  dossierId: string;
  uid: string;
  clientRequestId: string;
}

export type SignOutcome =
  /** A new signature: the counter went up by exactly one. */
  | { kind: 'signed'; petitionCount: number }
  /** Same request again, or the same person again: nothing changed. */
  | { kind: 'already-signed'; petitionCount: number }
  /** The id was already used for another dossier or by another person. */
  | { kind: 'conflict' }
  | { kind: 'not-found' };

export interface PetitionStore {
  sign(input: SignatureInput): Promise<SignOutcome>;
  hasSigned(dossierId: string, uid: string): Promise<boolean>;
}
