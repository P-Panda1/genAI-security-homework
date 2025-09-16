// File: src/lib/schemas.ts
import { z } from 'zod';

export const SanitizeInputSchema = z.object({
    text: z.string().min(1, 'Text cannot be empty').max(100000, 'Text too long'),
    sanitizationRequest: z.string().min(1, 'Sanitization intent required').max(500, 'Intent too long')
});

export type SanitizeInput = z.infer<typeof SanitizeInputSchema>;

export const SanitizeOutputSchema = z.object({
    sanitizedText: z.string(),
    toolUsed: z.string()
});

export type SanitizeOutput = z.infer<typeof SanitizeOutputSchema>;