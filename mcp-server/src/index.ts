// File: mcp-server/src/index.ts
import express from 'express';
import cors from 'cors';
import { Server } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { SSEServerTransport } from '@modelcontextprotocol/server/sse';
import { Tool } from '@modelcontextprotocol/sdk/types';
import { z } from 'zod';
import { createHash } from 'crypto';

class SanitizationServer {
    private server: Server;
    private app = express();
    private port = process.env.PORT || 3001;

    constructor() {
        this.server = new Server(
            {
                name: 'SanitizeAI-MCP',
                version: '1.0.0'
            },
            {
                capabilities: {
                    tools: {}
                }
            }
        );

        this.setupToolHandlers();
        this.setupExpress();
    }

    private setupToolHandlers() {
        // Tool 1: Anonymize PII
        this.server.tool(
            'anonymize_pii',
            {
                text: z.string().describe('Text containing PII to anonymize')
            },
            async ({ text }) => {
                try {
                    // Simulate processing delay for streaming demo
                    await new Promise(resolve => setTimeout(resolve, 500));

                    // Enhanced PII detection and anonymization
                    const sanitized = text
                        .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[SSN]') // SSN
                        .replace(/\b\d{4} \d{4} \d{4} \d{4}\b/g, '[CREDIT_CARD]') // Credit card
                        .replace(/\b\d{3}-\d{3}-\d{4}\b/g, '[PHONE]') // Phone
                        .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, '[EMAIL]') // Email
                        .replace(/\b[A-Z][a-z]+ [A-Z][a-z]+\b/g, (match) => {
                            // Hash names for consistent anonymization
                            return `[NAME_${createHash('sha256').update(match).digest('hex').substring(0, 8)}]`;
                        })
                        .replace(/\b\d+\s+[\w\s]+,?\s*\w+,?\s*[A-Z]{2},?\s*\d{5}\b/g, '[ADDRESS]'); // Address

                    return {
                        content: [{ type: 'text', text: sanitized }]
                    };
                } catch (error) {
                    console.error('PII anonymization error:', error);
                    throw new Error(`Anonymization failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
                }
            }
        );

        // Tool 2: Redact financial information
        this.server.tool(
            'redact_financial',
            {
                text: z.string().describe('Text containing financial information to redact')
            },
            async ({ text }) => {
                try {
                    await new Promise(resolve => setTimeout(resolve, 300));

                    const sanitized = text
                        .replace(/\$\d+(?:\.\d{2})?/g, '[AMOUNT]') // Currency amounts
                        .replace(/\b\d{8,12}\b/g, '[ACCOUNT_NUMBER]') // Account numbers
                        .replace(/\b[A-Z]{2}\d{2}[A-Z0-9]{4}\d{7}([A-Z0-9]?){0,16}\b/gi, '[IBAN]') // IBAN
                        .replace(/\b\d{9}\b/g, '[ROUTING_NUMBER]'); // Routing numbers

                    return {
                        content: [{ type: 'text', text: sanitized }]
                    };
                } catch (error) {
                    console.error('Financial redaction error:', error);
                    throw new Error(`Financial redaction failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
                }
            }
        );

        // Tool 3: General sanitization
        this.server.tool(
            'general_sanitize',
            {
                text: z.string().describe('Text to sanitize generally'),
                intent: z.string().describe('Sanitization intent description')
            },
            async ({ text, intent }) => {
                try {
                    await new Promise(resolve => setTimeout(resolve, 400));

                    // Default fallback sanitization
                    const sanitized = text
                        .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[SSN]')
                        .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, '[EMAIL]')
                        .replace(/\b\d{4} \d{4} \d{4} \d{4}\b/g, '[CREDIT_CARD]');

                    return {
                        content: [{ type: 'text', text: sanitized }]
                    };
                } catch (error) {
                    console.error('General sanitization error:', error);
                    throw new Error(`General sanitization failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
                }
            }
        );
    }

    private setupExpress() {
        this.app.use(cors({
            origin: process.env.NODE_ENV === 'production'
                ? ['https://yourdomain.com']
                : ['http://localhost:3000'],
            credentials: true
        }));
        this.app.use(express.json({ limit: '10mb' }));

        // Health check endpoint
        this.app.get('/health', (req, res) => {
            res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
        });

        // Error handling middleware
        this.app.use((error: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
            console.error('Express error:', error);
            res.status(500).json({
                error: 'Internal server error',
                message: error instanceof Error ? error.message : 'Unknown error'
            });
        });
    }

    async start() {
        try {
            // Start SSE transport for browser connections
            const sseTransport = new SSEServerTransport(this.app);
            this.server.listen(sseTransport);

            // Start stdio transport for CLI connections
            const stdioTransport = new StdioServerTransport();
            this.server.listen(stdioTransport);

            this.app.listen(this.port, () => {
                console.log(`SanitizeAI MCP server running on port ${this.port}`);
                console.log(`Health check available at http://localhost:${this.port}/health`);
            });

            process.on('SIGINT', () => this.shutdown());
            process.on('SIGTERM', () => this.shutdown());
        } catch (error) {
            console.error('Failed to start MCP server:', error);
            process.exit(1);
        }
    }

    private shutdown() {
        console.log('Shutting down MCP server gracefully...');
        this.server.close();
        process.exit(0);
    }
}

// Start server if run directly
if (require.main === module) {
    const server = new SanitizationServer();
    server.start().catch(console.error);
}

export default SanitizationServer;