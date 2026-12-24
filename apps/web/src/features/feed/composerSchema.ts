import { z } from 'zod';
import { ALLOWED_MIME, MAX_BYTES } from '../media/mediaApi';

/** Runtime contract for the HW1 composer form (tier 1; the API re-validates). */
export const ComposerSchema = z.object({
  caption: z
    .string()
    .trim()
    .min(1, { error: 'Caption is required' })
    .max(280, { error: 'Caption is limited to 280 characters' }),
  file: z
    .instanceof(File, { error: 'Choose an image' })
    .refine((f) => f.size > 0, { error: 'Choose an image' })
    .refine((f) => (ALLOWED_MIME as readonly string[]).includes(f.type), {
      error: 'Only JPEG, PNG or WebP images are allowed',
    })
    .refine((f) => f.size <= MAX_BYTES, { error: 'File exceeds the 5MB limit' }),
});
export type ComposerDraft = z.infer<typeof ComposerSchema>;
