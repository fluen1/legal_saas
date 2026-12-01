import { vi } from 'vitest';

export interface Call {
  table: string;
  op: 'select' | 'insert' | 'update' | 'delete';
  payload?: unknown;
  filters: Array<[string, ...unknown[]]>;
}

export type Result = { data?: unknown; error?: unknown };
export type Handler = (call: Call) => Result | undefined;

/**
 * Minimal kædbar Supabase-fake. Hver kæde resolveres via `handler(call)`;
 * alle kald registreres i `calls`, så testene kan se hvad der blev skrevet.
 */
export function makeSupabase(handler: Handler, rpcHandler?: (name: string, args: unknown) => Result) {
  const calls: Call[] = [];

  function builder(table: string) {
    const call: Call = { table, op: 'select', filters: [] };
    const b: Record<string, unknown> = {};
    const chain = (name: string) =>
      (...args: unknown[]) => {
        if (name === 'insert' || name === 'update' || name === 'delete') {
          call.op = name;
          call.payload = args[0];
        } else if (name !== 'select') {
          call.filters.push([name, ...args]);
        } else if (call.op === 'select') {
          call.payload = args[0];
        }
        return b;
      };
    for (const m of ['select', 'insert', 'update', 'delete', 'eq', 'neq', 'in', 'is', 'lte', 'gte', 'order', 'limit']) {
      b[m] = chain(m);
    }
    const resolve = () => {
      calls.push(call);
      const r = handler(call) ?? { data: null, error: null };
      return Promise.resolve({ data: r.data ?? null, error: r.error ?? null });
    };
    b.single = () => resolve();
    b.maybeSingle = () => resolve();
    b.then = (onFul: (v: unknown) => unknown, onRej?: (e: unknown) => unknown) => resolve().then(onFul, onRej);
    return b;
  }

  const rpcCalls: Array<{ name: string; args: unknown }> = [];
  const client = {
    from: vi.fn((table: string) => builder(table)),
    rpc: vi.fn((name: string, args: unknown) => {
      rpcCalls.push({ name, args });
      const r = rpcHandler?.(name, args) ?? { data: null, error: null };
      return Promise.resolve({ data: r.data ?? null, error: r.error ?? null });
    }),
  };

  return { client, calls, rpcCalls };
}
