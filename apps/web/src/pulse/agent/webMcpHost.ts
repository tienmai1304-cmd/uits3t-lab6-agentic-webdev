/**
 * WebMCP adapter. The API is still a moving draft, so the same tool is registered on
 * whichever surface the browser has:
 *
 *  1. window.toolManager      Community Group draft of December 2026
 *  2. document.modelContext   Chrome 159 behind chrome://flags (verified by hand and in e2e)
 *  3. navigator.modelContext  first draft, and the one the lab contract names
 *
 * Without any of them registerTools() does nothing and the page works as usual.
 */
export interface ToolResult {
  ok: boolean;
  message: string;
  [extra: string]: unknown;
}

export interface ToolCallOptions {
  /** Aborted when the agent cancels the call. */
  signal?: AbortSignal | undefined;
  /** First draft only: lets the browser bring the page to the front before asking the user. */
  requestUserInteraction?: (<T>(callback: () => Promise<T>) => Promise<T>) | undefined;
}

export interface PageTool {
  name: string;
  title: string;
  description: string;
  inputSchema: object;
  annotations: {
    readOnlyHint: boolean;
    /** The result quotes text written by other users. */
    untrustedContentHint?: boolean;
    /** The call has a lasting effect in the real world. */
    consequentialHint?: boolean;
  };
  execute: (input: unknown, options: ToolCallOptions) => Promise<ToolResult>;
}

const OUTPUT_SCHEMA = {
  type: 'object',
  properties: { ok: { type: 'boolean' }, message: { type: 'string' } },
  required: ['ok', 'message'],
};

type Register = (tool: object, options: { signal: AbortSignal }) => unknown;
interface ToolHost {
  kind: 'toolManager' | 'modelContext';
  register: Register;
}

function registerOf(owner: object | undefined, property: string): Register | null {
  const surface = (owner as Record<string, unknown> | undefined)?.[property] as { registerTool?: unknown } | null | undefined;
  return typeof surface?.registerTool === 'function' ? (surface.registerTool.bind(surface) as Register) : null;
}

export function findToolHost(win: Window = window): ToolHost | null {
  const manager = registerOf(win, 'toolManager');
  if (manager) return { kind: 'toolManager', register: manager };
  const context = registerOf(win.document, 'modelContext') ?? registerOf(win.navigator, 'modelContext');
  return context ? { kind: 'modelContext', register: context } : null;
}

const asOptions = (raw: unknown): ToolCallOptions => {
  const o = (raw ?? {}) as { signal?: unknown; requestUserInteraction?: unknown };
  return {
    signal: o.signal instanceof AbortSignal ? o.signal : undefined,
    requestUserInteraction:
      typeof o.requestUserInteraction === 'function'
        ? (o.requestUserInteraction.bind(raw) as NonNullable<ToolCallOptions['requestUserInteraction']>)
        : undefined,
  };
};

function describe(tool: PageTool, kind: ToolHost['kind']): object {
  const { name, title, description, inputSchema, annotations } = tool;
  if (kind === 'toolManager') {
    return {
      name,
      naturalLanguageProperties: { title, description, inputSchema, outputSchema: OUTPUT_SCHEMA, annotations },
      execute: (input: unknown, options: unknown) => tool.execute(input, asOptions(options)),
    };
  }
  return {
    name,
    title,
    description,
    inputSchema,
    annotations,
    // MCP result shape: text for the model, the object itself for code.
    execute: async (input: unknown, options: unknown) => {
      const result = await tool.execute(input, asOptions(options));
      return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result, isError: !result.ok };
    },
  };
}

/** Registers the tools until `signal` aborts. Returns how many registrations the browser accepted. */
export async function registerTools(tools: readonly PageTool[], signal: AbortSignal, host = findToolHost()): Promise<number> {
  if (!host) return 0;
  const results = await Promise.allSettled(
    tools.map(async (tool) => {
      const handle = (await host.register(describe(tool, host.kind), { signal })) as { unregister?: () => void } | undefined;
      // The first draft returned a handle instead of honouring the signal.
      const unregister = handle?.unregister?.bind(handle);
      if (!unregister) return;
      if (signal.aborted) unregister();
      else signal.addEventListener('abort', unregister, { once: true });
    }),
  );
  return results.filter((r) => r.status === 'fulfilled').length;
}
