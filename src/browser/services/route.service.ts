import { BehaviorSubject, Subject, distinctUntilChanged, map, takeUntil, tap } from 'rxjs';
import { parseNamespace, isNamespaceName } from '#shared/namespace';

export type Params = Record<string, unknown>;
export type Page = 'list' | 'edit' | 'invalid';
export interface Route {
    page: Page;
    namespace?: string;
    raw?: string;
    url: URL;
}

export function resolveRoute(input: URL): Route {
    const url = new URL(input);
    let segments: string[] = [];
    try {
        // Keep legacy segment parameters in the URL while matching the path before each semicolon.
        const [pathname] = url.pathname.split('//', 1);
        const normalized = pathname.replace(/\/$/, '');
        segments = normalized
            .slice(1)
            .split('/')
            .map((segment) => decodeURIComponent(segment.split(';', 1)[0]));
        url.pathname = normalized || '/';
    } catch {
        /* fallback below */
    }
    const [page, namespace, raw] = segments;
    if (page === 'list' && namespace && segments.length === 2) return { page, namespace, url };
    if (page === 'edit' && namespace === 'invalid' && segments.length === 2) return { page: 'invalid', url };
    if (page === 'edit' && segments.length <= 3) {
        const ns = parseNamespace(namespace || 'artist');
        if (!isNamespaceName(ns)) {
            url.pathname = '/edit/invalid';
            url.search = '';
            url.hash = '';
            return { page: 'invalid', url };
        }
        const tag = raw || '*new';
        if (segments.length < 3 || ns !== namespace) {
            url.pathname = '/edit/' + ns + '/' + encodeURIComponent(tag);
            url.hash = '';
            if (segments.length < 3) url.search = '';
        }
        return { page: 'edit', namespace: ns, raw: tag, url };
    }
    return { page: 'list', namespace: 'all', url: new URL('/list/all', url) };
}

export function openRoute(url: URL, replace = false): void {
    if (url.href === location.href) return;
    if (replace) history.replaceState(null, '', url);
    else history.pushState(null, '', url);
    window.dispatchEvent(new Event('popstate'));
}

// One instance per mounted page. Query updates keep the page and its subscriptions alive.
export class RouteService {
    readonly closed = new Subject<void>();
    readonly current: BehaviorSubject<Route>;
    constructor(route: Route) {
        this.current = new BehaviorSubject(route);
    }
    close(): void {
        this.closed.next();
        this.closed.complete();
        this.current.complete();
    }
    navigate(commands: unknown[], params: Params, replace = true): void {
        const path = commands
            .map((part, i) => (i ? encodeURIComponent(String(part)) : String(part).replace(/^\.\//, '/')))
            .join('/');
        const url = new URL(path || location.pathname, location.origin);
        const query = new URLSearchParams(location.search);
        for (const [key, value] of Object.entries(params)) {
            if (value == null) query.delete(key);
            else query.set(key, String(value));
        }
        url.search = query.toString().replace(/\+/g, '%20');
        openRoute(url, replace);
    }
    navigateParam(params: Params, replace = true): void {
        this.navigate([location.pathname], params, replace);
    }
    initParam<T>(key: 'namespace' | 'raw', parse: (value: string | null) => T) {
        return this.current.pipe(
            map((r) => parse(r[key] ?? null)),
            distinctUntilChanged(),
            takeUntil(this.closed),
        );
    }
    initQueryParam<T>(key: string, parse: (value: string | null) => T, action?: (value: T) => void) {
        return this.current.pipe(
            map((r) => parse(r.url.searchParams.get(key))),
            distinctUntilChanged(),
            tap(action ?? (() => {})),
            takeUntil(this.closed),
        );
    }
}
