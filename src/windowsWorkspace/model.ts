import raw from './catalog.json' with { type: 'json' };
export type ToolId = 'connect' | 'skydrive' | 'astro' | 'game-studio' | 'blender' | 'unreal';
type Common = { id: ToolId; name: string; detail: string };
export type Tool = Common & (
  { kind: 'loopback'; url: string; checkUrl: string } |
  { kind: 'web'; url: string } |
  { kind: 'native'; executable: string }
);
export const tools = raw as Tool[];
export type ToolStatus = 'responding' | 'unavailable' | 'selected-executable' | 'not-checked' | 'web-destination';
export type Receipt = { schema: 'tgg.windows.workspace.v1'; checkedAt: string; platform: 'win32' | 'other'; tools: {id: ToolId; status: ToolStatus}[] };
const STALE_MS = 5 * 60 * 1000;
const statusesByKind = {
  loopback: ['responding','unavailable','not-checked'],
  native: ['selected-executable','unavailable','not-checked'],
  web: ['web-destination'],
} as const;

// Never let a public-hosted page touch local services or import private machine evidence.
export function localWorkspace(origin: string): boolean {
  return origin === 'http://127.0.0.1:3002' || origin === 'http://localhost:3002';
}
function exactKeys(value: unknown, fields: string[]): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.length === fields.length && keys.every(key => fields.includes(key));
}
export function parseReceipt(input: unknown, now = Date.now()): Receipt | null {
  if (!exactKeys(input,['schema','checkedAt','platform','tools']) || input.schema !== 'tgg.windows.workspace.v1'
    || (input.platform !== 'win32' && input.platform !== 'other') || typeof input.checkedAt !== 'string' || !Array.isArray(input.tools)) return null;
  const checked = Date.parse(input.checkedAt);
  if (!Number.isFinite(checked) || checked > now + 1000 || now - checked > STALE_MS || new Date(checked).toISOString() !== input.checkedAt) return null;
  if (input.tools.length !== tools.length) return null;
  const seen = new Set<ToolId>();
  const rows: Receipt['tools'] = [];
  for (const row of input.tools) {
    if (!exactKeys(row,['id','status'])) return null;
    const tool = tools.find(t => t.id === row.id);
    if (!tool || seen.has(tool.id) || !(statusesByKind[tool.kind] as readonly unknown[]).includes(row.status)) return null;
    if (input.platform !== 'win32' && tool.kind === 'native' && row.status === 'selected-executable') return null;
    seen.add(tool.id);
    rows.push({id:tool.id,status:row.status as ToolStatus});
  }
  return {schema:'tgg.windows.workspace.v1',checkedAt:input.checkedAt,platform:input.platform,tools:rows};
}
export function statusFor(tool: Tool, receipt: Receipt | null, now=Date.now()): string {
  const valid = receipt && parseReceipt(receipt,now);
  const status = valid?.tools.find(row => row.id===tool.id)?.status;
  if (status==='responding') return 'Local endpoint answered (snapshot)';
  if (status==='unavailable') return 'Not verified / unavailable';
  if (status==='selected-executable') return 'Selected executable found (snapshot)';
  return tool.kind==='web' ? 'Existing web destination · not checked' : 'Not checked';
}
