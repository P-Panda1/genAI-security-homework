// File: src/lib/genkit/mcp-client.ts
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';

export class SanitizeMCPServer {
    private client: Client;
    private transport: StdioClientTransport | SSEClientTransport;

    constructor(transportType: 'stdio' | 'sse' = 'sse') {
        this.client = new Client({
            name: 'sanitize-ai-client',
            version: '1.0.0'
        });

        if (transportType === 'stdio') {
            this.transport = new StdioClientTransport({
                command: 'node',
                args: [require.resolve('../../../../mcp-server/dist/index.js')]
            });
        } else {
            this.transport = new SSEClientTransport(
                process.env.MCP_SERVER_URL || 'http://localhost:3001/sse'
            );
        }
    }

    async connect() {
        try {
            await this.client.connect(this.transport);
            console.log('Connected to MCP server successfully');
        } catch (error) {
            console.error('Failed to connect to MCP server:', error);
            throw new Error(`MCP connection failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }

    async callTool(toolName: string, arguments_: any) {
        try {
            const result = await this.client.callTool({
                name: toolName,
                arguments: arguments_
            });

            if (result.isError) {
                throw new Error(result.content[0].text || 'Tool execution failed');
            }

            return result.content[0].text;
        } catch (error) {
            console.error(`Tool ${toolName} execution error:`, error);
            throw new Error(`Tool execution failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }

    async disconnect() {
        try {
            await this.client.close();
            console.log('Disconnected from MCP server');
        } catch (error) {
            console.error('Error disconnecting from MCP server:', error);
        }
    }
}

// File: src/lib/genkit/sanitize-flow.ts
import { genkit } from 'genkit';
import { googleAI } from '@genkit-ai/googleai';
import { SanitizeInput, SanitizeOutput } from '../schemas';
import { SanitizeMCPServer } from './mcp-client';

const ai = genkit({
    plugins: [googleAI({ apiKey: process.env.GEMINI_API_KEY })]
});

export const sanitizeFlow = ai.flow(
    {
        name: 'sanitizeTextFlow',
        inputSchema: SanitizeInput,
        outputSchema: SanitizeOutput,
        streamSchema: z.object({
            step: z.string(),
            progress: z.number(),
            message: z.string()
        })
    },
    async (input, { stream }) => {
        const mcpClient = new SanitizeMCPServer('sse');

        try {
            await stream.send({ step: 'connecting', progress: 10, message: 'Connecting to sanitization server' });
            await mcpClient.connect();

            await stream.send({ step: 'analyzing', progress: 30, message: 'Analyzing input with Gemini' });

            // Use Gemini to determine the best tool
            const toolResponse = await ai.model('googleai/gemini-2.5-pro').generate({
                prompt: `Analyze the sanitization request and determine the appropriate tool.
        Available tools: anonymize_pii, redact_financial, general_sanitize
        
        Input text: "${input.text.substring(0, 500)}..."
        Sanitization request: "${input.sanitizationRequest}"
        
        Respond with ONLY the tool name. Do not include any other text.`
            });

            const toolName = toolResponse.text().trim();
            await stream.send({ step: 'tool_selected', progress: 50, message: `Selected tool: ${toolName}` });

            if (!['anonymize_pii', 'redact_financial', 'general_sanitize'].includes(toolName)) {
                throw new Error(`Invalid tool selected by AI: ${toolName}`);
            }

            await stream.send({ step: 'sanitizing', progress: 70, message: 'Performing sanitization' });

            let sanitizedText: string;
            if (toolName === 'general_sanitize') {
                sanitizedText = await mcpClient.callTool(toolName, {
                    text: input.text,
                    intent: input.sanitizationRequest
                });
            } else {
                sanitizedText = await mcpClient.callTool(toolName, {
                    text: input.text
                });
            }

            await stream.send({ step: 'complete', progress: 100, message: 'Sanitization complete' });

            return {
                sanitizedText,
                toolUsed: toolName
            };

        } catch (error) {
            await stream.send({
                step: 'error',
                progress: 100,
                message: `Error: ${error instanceof Error ? error.message : 'Unknown error'}`
            });
            throw error;
        } finally {
            await mcpClient.disconnect();
        }
    }
);