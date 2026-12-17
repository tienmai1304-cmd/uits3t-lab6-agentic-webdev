import { describe, expect, it, vi } from 'vitest';
import { findToolHost, registerTools, type PageTool } from './webMcpHost';

const tool = (execute: PageTool['execute'] = async () => ({ ok: true, message: 'done' })): PageTool => ({
  name: 'demo',
  title: 'Demo',
  description: 'A demo tool',
  inputSchema: { type: 'object' },
  annotations: { readOnlyHint: true },
  execute,
});
const fakeWindow = (parts: { toolManager?: object; doc?: object; nav?: object }) =>
  ({ toolManager: parts.toolManager, document: { modelContext: parts.doc }, navigator: { modelContext: parts.nav } }) as unknown as Window;

describe('findToolHost', () => {
  it('returns null in browsers without WebMCP, and registering is then a no-op', async () => {
    expect(findToolHost(fakeWindow({}))).toBeNull();
    expect(findToolHost(fakeWindow({ nav: {} }))).toBeNull();
    expect(await registerTools([tool()], new AbortController().signal, null)).toBe(0);
  });

  it('prefers the newest surface', () => {
    const registerTool = () => {};
    expect(findToolHost(fakeWindow({ toolManager: { registerTool }, doc: { registerTool } }))?.kind).toBe('toolManager');
    expect(findToolHost(fakeWindow({ doc: { registerTool } }))?.kind).toBe('modelContext');
    expect(findToolHost(fakeWindow({ nav: { registerTool } }))?.kind).toBe('modelContext');
  });
});

describe('registerTools', () => {
  it('modelContext: flat definition, MCP result, isError for failures', async () => {
    const registerTool = vi.fn();
    const host = findToolHost(fakeWindow({ doc: { registerTool } }));
    const { signal } = new AbortController();
    expect(await registerTools([tool(async () => ({ ok: false, message: 'no' }))], signal, host)).toBe(1);
    const [definition, options] = registerTool.mock.calls[0]!;
    expect(definition).toMatchObject({ name: 'demo', description: 'A demo tool', annotations: { readOnlyHint: true } });
    expect(options).toEqual({ signal });
    expect(await definition.execute({}, {})).toEqual({
      content: [{ type: 'text', text: '{"ok":false,"message":"no"}' }],
      structuredContent: { ok: false, message: 'no' },
      isError: true,
    });
  });

  it('toolManager: nested natural language properties with an output schema, plain result', async () => {
    const registerTool = vi.fn(async () => undefined);
    await registerTools([tool()], new AbortController().signal, findToolHost(fakeWindow({ toolManager: { registerTool } })));
    const definition = (registerTool.mock.calls as unknown[][])[0]![0] as Record<string, unknown> & { execute: PageTool['execute'] };
    expect(definition).not.toHaveProperty('description');
    expect(definition.naturalLanguageProperties).toMatchObject({ description: 'A demo tool', outputSchema: { required: ['ok', 'message'] } });
    expect(await definition.execute({}, {})).toEqual({ ok: true, message: 'done' });
  });

  it('first draft: uses the returned handle to unregister', async () => {
    const unregister = vi.fn();
    const ctrl = new AbortController();
    await registerTools([tool()], ctrl.signal, findToolHost(fakeWindow({ nav: { registerTool: () => ({ unregister }) } })));
    expect(unregister).not.toHaveBeenCalled();
    ctrl.abort();
    expect(unregister).toHaveBeenCalledTimes(1);
  });

  it('one rejected tool does not stop the others', async () => {
    const registerTool = vi.fn().mockRejectedValueOnce(new DOMException('duplicate', 'InvalidStateError')).mockResolvedValueOnce(undefined);
    const host = findToolHost(fakeWindow({ doc: { registerTool } }));
    expect(await registerTools([tool(), tool()], new AbortController().signal, host)).toBe(1);
  });
});
