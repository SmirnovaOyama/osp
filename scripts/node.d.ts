/* The little of Node that the checks use. */
declare module 'node:fs' {
    export function existsSync(path: string | URL): boolean;
    export function readFileSync(path: string | URL, encoding: 'utf8'): string;
    export function readdirSync(path: string | URL): string[];
}
declare const process: { argv: string[]; exit(code: number): never };
