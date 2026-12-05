/**
 * global.d.ts
 * Declaraciones globales para typecheck con tsc en entorno Bun.
 */

declare const Bun: {
  password: {
    hash: (password: string, options: {
      algorithm: 'argon2id'
      memoryCost: number
      timeCost: number
      parallelism: number
    }) => Promise<string>
    verify: (password: string, hash: string) => Promise<boolean>
  }
}

declare const crypto: {
  subtle: any
  randomUUID: () => string
}

declare const btoa: (s: string) => string
declare const atob: (s: string) => string

declare const TextEncoder: { prototype: TextEncoder; new (): TextEncoder }
declare const TextDecoder: { prototype: TextDecoder; new (): TextDecoder }

declare const Response: {
  prototype: Response
  new (body?: BodyInit | null, init?: ResponseInit): Response
}

declare const Headers: { prototype: Headers; new (init?: HeadersInit): Headers }

declare const Request: {
  prototype: Request
  new (input: RequestInfo | URL, init?: RequestInit): Request
}

declare const process: {
  env: Record<string, string>
  on: (event: string, listener: (...args: any[]) => void) => void
  exit: (code?: number) => void
}

declare const console: {
  log: (...args: any[]) => void
  error: (...args: any[]) => void
}

interface TextEncoder {
  encode(input?: string): Uint8Array
}

interface TextDecoder {
  decode(input?: InputSource): string
}

interface BodyInit {}
interface ResponseInit {
  status?: number
  headers?: HeadersInit
}
interface HeadersInit {}
type RequestInfo = string | Request

declare module 'pg' {
  export class Client {
    constructor(config?: { connectionString?: string })
    connect(): Promise<void>
    end(): Promise<void>
    query<T = any>(text: string, params?: any[]): Promise<{ rows: T[] }>
  }
}

declare module 'bun:test' {
  export function describe(name: string, fn: () => void): void
  export function it(name: string, fn: () => void | Promise<void>): void
  export function beforeAll(fn: () => void | Promise<void>): void
  export function afterAll(fn: () => void | Promise<void>): void
  export function beforeEach(fn: () => void | Promise<void>): void
  export function expect(actual: any): {
    toBe(expected: any): void
    toBeNull(): void
    toBeGreaterThan(expected: number): void
    toBe(expected: boolean): void
    toContain(expected: any): void
  }
}
