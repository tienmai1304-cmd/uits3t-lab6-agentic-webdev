import { Router, type Request } from 'express';
import { requireAuth } from '../auth/requireAuth.js';
import type { TokenVerifier } from '../auth/verifier.js';
import { HttpError } from '../http/errors.js';
import type { DossierRepository } from '../pulse/repository.js';
import { CreateDossierSchema, IdParam, ListDossiersQuery, UpdateDossierSchema, type DossierDTO } from '../pulse/schemas.js';

export interface DossierRouterDeps {
  verify: TokenVerifier;
  dossiers: DossierRepository;
  /** Uids allowed to edit any dossier and to mark one as verified (PULSE_MODERATOR_UIDS). */
  moderators: ReadonlySet<string>;
}

/** /api/v2/pulse/dossiers: public reads, authenticated writes, author-or-moderator edits. */
export function dossiersRouter({ verify, dossiers, moderators }: DossierRouterDeps): Router {
  const router = Router();
  const auth = requireAuth(verify);
  const isModerator = (req: Request) => moderators.has(req.user!.uid);

  async function editable(req: Request): Promise<DossierDTO> {
    const { id } = IdParam.parse(req.params);
    const dossier = await dossiers.get(id);
    if (!dossier) throw new HttpError(404, 'Dossier not found');
    if (dossier.authorUid !== req.user!.uid && !isModerator(req)) {
      throw new HttpError(403, 'Only the author or a moderator can change this dossier');
    }
    return dossier;
  }

  router.get('/', async (req, res) => {
    res.json(await dossiers.list(ListDossiersQuery.parse(req.query)));
  });

  router.get('/:id', async (req, res) => {
    const dossier = await dossiers.get(IdParam.parse(req.params).id);
    if (!dossier) throw new HttpError(404, 'Dossier not found');
    res.json(dossier);
  });

  router.post('/', auth, async (req, res) => {
    res.status(201).json(await dossiers.create(req.user!.uid, CreateDossierSchema.parse(req.body)));
  });

  router.patch('/:id', auth, async (req, res) => {
    const patch = UpdateDossierSchema.parse(req.body);
    const current = await editable(req);
    // "Verified" is a claim made by the site, so an author cannot award it to their own dossier.
    if (patch.status === 'verified' && current.status !== 'verified' && !isModerator(req)) {
      throw new HttpError(403, 'Only a moderator can mark a dossier as verified');
    }
    // A verified dossier that its author edits goes back to review.
    const demote = current.status === 'verified' && !isModerator(req) ? { status: 'under-review' as const } : {};
    const updated = await dossiers.update(current._id, { ...patch, ...demote });
    if (!updated) throw new HttpError(404, 'Dossier not found');
    res.json(updated);
  });

  router.delete('/:id', auth, async (req, res) => {
    const { _id } = await editable(req);
    await dossiers.remove(_id);
    res.status(204).end();
  });

  return router;
}
