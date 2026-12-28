export function resolve(...paths: string[]): string;
declare const path: Record<'normalize' | 'join' | 'resolve' | 'relative' | 'dirname' | 'basename' | 'extname', (...paths: string[]) => string> & { isAbsolute(path: string): boolean; sep: string };
export default path;
