// File: src/app/api/sanitize/route.ts
import { NextRequest } from 'next/server';
import { getSanitizedTextStreamAction } from '@/app/actions/sanitize-text';
import { SanitizeInputSchema } from '@/lib/schemas';

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const validatedInput = SanitizeInputSchema.parse(body);

        const stream = await getSanitizedTextStreamAction(validatedInput);

        return new Response(JSON.stringify(stream), {
            status: 200,
            headers: {
                'Content-Type': 'application/json',
            },
        });
    } catch (error) {
        console.error('API route error:', error);

        return new Response(
            JSON.stringify({
                error: error instanceof Error ? error.message : 'Internal server error'
            }),
            {
                status: 500,
                headers: {
                    'Content-Type': 'application/json',
                },
            }
        );
    }
}