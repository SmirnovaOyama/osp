/* The little of Node that check.ts uses. */
declare module 'node:fs' {
    export function existsSync(path: string): boolean;
    export function readFileSync(path: string, encoding: 'utf8'): string;
}
declare const process: { argv: string[]; exit(code: number): never };
