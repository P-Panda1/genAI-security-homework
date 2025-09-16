// File: src/app/actions/sanitize-text.ts
'use server';

import { streamObject } from 'ai/rsc';
import { openai } from '@ai-sdk/openai';
import { createStreamableValue } from 'ai/rsc';
import { SanitizeInputSchema, type SanitizeInput } from '@/lib/schemas';
import { sanitizeFlow } from '@/lib/genkit/sanitize-flow';

export async function getSanitizedTextStreamAction(input: SanitizeInput) {
    try {
        // Validate input
        const validatedInput = SanitizeInputSchema.parse(input);

        const stream = createStreamableValue({
            step: 'starting',
            progress: 0,
            message: 'Starting sanitization process'
        });

        (async () => {
            try {
                const result = await sanitizeFlow(validatedInput, {
                    stream: (update) => {
                        stream.update(update);
                    }
                });

                stream.done({
                    step: 'completed',
                    progress: 100,
                    message: 'Sanitization completed successfully',
                    result: result
                });
            } catch (error) {
                console.error('Sanitization flow error:', error);
                stream.error({
                    step: 'error',
                    progress: 100,
                    message: error instanceof Error ? error.message : 'Sanitization failed'
                });
            }
        })();

        return { streaming: stream.value };
    } catch (error) {
        console.error('Input validation error:', error);
        throw new Error(error instanceof Error ? error.message : 'Invalid input');
    }
}