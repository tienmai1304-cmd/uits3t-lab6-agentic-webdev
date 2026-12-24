import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../auth/requireAuth.js';
import type { TokenVerifier } from '../auth/verifier.js';
import { HttpError } from '../http/errors.js';
import { imageLabel, isAllowedImage, REFUSED_MIME, sniffImageType } from '../media/magicBytes.js';
import { ALLOWED_MIME, MAX_UPLOAD_BYTES } from '../media/policy.js';

/** GIF and AVIF pass the first gate only so that the second one can refuse them by name. */
const DECLARABLE: readonly string[] = [...ALLOWED_MIME, ...REFUSED_MIME];

/**
 * Small-avatar proxy path (the only place bytes touch the API).
 * Multer >= 2.3.0 is required for the multipart DoS fix GHSA-qvfw-j98x-7q72.
 * Two gates: synchronous fileFilter on the declared type, then magic-byte
 * sniffing on the buffered header before anything is persisted.
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 2, parts: 3 },
  fileFilter: (_req, file, cb) => {
    if (DECLARABLE.includes(file.mimetype)) cb(null, true);
    else cb(new HttpError(400, 'Unsupported file type'));
  },
});

export function avatarRouter(verify: TokenVerifier): Router {
  const router = Router();
  router.post('/', requireAuth(verify), upload.single('avatar'), async (req, res) => {
    if (!req.file) throw new HttpError(400, 'avatar file is required');
    const real = sniffImageType(req.file.buffer);
    if (real && !isAllowedImage(real)) throw new HttpError(400, `${imageLabel(real)} images are not allowed. Use JPEG, PNG or WebP.`);
    if (!real || real !== req.file.mimetype) throw new HttpError(400, 'File content does not match an allowed image type');
    res.status(201).json({ ok: true, detected: real, bytes: req.file.size });
  });
  return router;
}
