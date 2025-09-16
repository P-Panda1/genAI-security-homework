// File: src/components/SanitizeForm.tsx
'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { SanitizeInputSchema } from '@/lib/schemas';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Progress } from '@/components/ui/progress';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface SanitizeResult {
    sanitizedText: string;
    toolUsed: string;
}

export function SanitizeForm() {
    const [isProcessing, setIsProcessing] = useState(false);
    const [progress, setProgress] = useState(0);
    const [currentStep, setCurrentStep] = useState('');
    const [result, setResult] = useState<SanitizeResult | null>(null);
    const [error, setError] = useState<string>('');

    const form = useForm<z.infer<typeof SanitizeInputSchema>>({
        resolver: zodResolver(SanitizeInputSchema),
        defaultValues: {
            text: '',
            sanitizationRequest: 'Anonymize PII'
        }
    });

    async function onSubmit(data: z.infer<typeof SanitizeInputSchema>) {
        setIsProcessing(true);
        setError('');
        setResult(null);
        setProgress(0);

        try {
            const response = await fetch('/api/sanitize', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const reader = response.body?.getReader();
            const decoder = new TextDecoder();

            if (reader) {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;

                    const chunk = decoder.decode(value);
                    const lines = chunk.split('\n');

                    for (const line of lines) {
                        if (line.startsWith('data: ')) {
                            const data = JSON.parse(line.slice(6));

                            if (data.progress) setProgress(data.progress);
                            if (data.step) setCurrentStep(data.step);
                            if (data.message) console.log(data.message);

                            if (data.result) {
                                setResult(data.result);
                                setIsProcessing(false);
                            }
                        }
                    }
                }
            }
        } catch (error) {
            console.error('Sanitization error:', error);
            setError(error instanceof Error ? error.message : 'An error occurred');
            setIsProcessing(false);
        }
    }

    return (
        <div className="space-y-6">
            <Card>
                <CardHeader>
                    <CardTitle>SanitizeAI - Secure Text Sanitization</CardTitle>
                    <CardDescription>
                        Remove sensitive information from text using AI-powered tools
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                            <FormField
                                control={form.control}
                                name="text"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Text to Sanitize</FormLabel>
                                        <FormControl>
                                            <Textarea
                                                {...field}
                                                placeholder="Enter text containing sensitive information..."
                                                className="min-h-[200px]"
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="sanitizationRequest"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Sanitization Intent</FormLabel>
                                        <FormControl>
                                            <Input
                                                {...field}
                                                placeholder="e.g., Anonymize PII, Redact financial information"
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <Button type="submit" disabled={isProcessing}>
                                {isProcessing ? 'Sanitizing...' : 'Sanitize Text'}
                            </Button>
                        </form>
                    </Form>
                </CardContent>
            </Card>

            {isProcessing && (
                <Card>
                    <CardHeader>
                        <CardTitle>Processing</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <Progress value={progress} className="w-full" />
                        <p className="text-sm text-muted-foreground mt-2">
                            Step: {currentStep} ({progress}%)
                        </p>
                    </CardContent>
                </Card>
            )}

            {error && (
                <Card className="border-destructive">
                    <CardHeader>
                        <CardTitle>Error</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-destructive">{error}</p>
                    </CardContent>
                </Card>
            )}

            {result && (
                <Card>
                    <CardHeader>
                        <CardTitle>Results</CardTitle>
                        <CardDescription>Tool used: {result.toolUsed}</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Tabs defaultValue="sanitized">
                            <TabsList>
                                <TabsTrigger value="sanitized">Sanitized Text</TabsTrigger>
                                <TabsTrigger value="metadata">Metadata</TabsTrigger>
                            </TabsList>

                            <TabsContent value="sanitized">
                                <div className="p-4 bg-muted rounded-md">
                                    <pre className="whitespace-pre-wrap">{result.sanitizedText}</pre>
                                </div>
                            </TabsContent>

                            <TabsContent value="metadata">
                                <div className="space-y-2">
                                    <p><strong>Tool Used:</strong> {result.toolUsed}</p>
                                    <p><strong>Original Length:</strong> {form.getValues('text').length} characters</p>
                                    <p><strong>Sanitized Length:</strong> {result.sanitizedText.length} characters</p>
                                </div>
                            </TabsContent>
                        </Tabs>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}