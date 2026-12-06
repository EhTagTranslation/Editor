import { Observable } from 'rxjs';
import type { LocalStorageService } from './local-storage.service';

export class HttpErrorResponse extends Error {
    constructor(
        readonly status: number,
        readonly error: unknown,
        message: string,
    ) {
        super(message);
    }
}

export class HttpClient {
    constructor(private readonly storage: LocalStorageService) {}
    private request<T>(method: string, url: string, body?: unknown): Observable<T> {
        return new Observable<T>((subscriber) => {
            const abort = new AbortController();
            const send = async () => {
                const headers = new Headers();
                const token = this.storage.get('github_oauth_token');
                const hash = this.storage.get('eh-tag-hash');
                const target = new URL(url);
                const github = target.origin === 'https://api.github.com';
                const database =
                    target.origin === 'https://ehtt.fly.dev' && /^\/database(?:\/|$)/.test(target.pathname);
                if (github) {
                    headers.set('Accept', 'application/vnd.github.v3+json');
                    if (token.value) headers.set('Authorization', 'token ' + token.value);
                }
                if (database && ['POST', 'PUT', 'DELETE'].includes(method)) {
                    if (token.value) headers.set('Authorization', 'Bearer ' + token.value);
                    if (hash.value) headers.set('If-Match', '"' + hash.value + '"');
                }
                if (body !== undefined) headers.set('Content-Type', 'application/json');
                const response = await fetch(url, {
                    method,
                    headers,
                    signal: abort.signal,
                    body: body === undefined ? undefined : JSON.stringify(body),
                });
                const etag = response.headers.get('etag')?.match(/^(?:W\/)?"?(\w+)"?$/)?.[1];
                if (database && etag) hash.value = etag;
                const text = await response.text();
                let data;
                try {
                    data = text ? JSON.parse(text) : undefined;
                } catch {
                    if (response.ok) throw new Error('响应不是有效的 JSON');
                    data = text;
                }
                if (!response.ok) {
                    if (github && [400, 401].includes(response.status)) token.value = null;
                    throw new HttpErrorResponse(response.status, data, response.statusText);
                }
                subscriber.next(data as T);
                subscriber.complete();
            };
            void send().catch((e) => subscriber.error(e));
            return () => abort.abort();
        });
    }
    get<T>(url: string) {
        return this.request<T>('GET', url);
    }
    head<T>(url: string) {
        return this.request<T>('HEAD', url);
    }
    post<T>(url: string, data: unknown) {
        return this.request<T>('POST', url, data);
    }
    put<T>(url: string, data: unknown) {
        return this.request<T>('PUT', url, data);
    }
    delete<T>(url: string) {
        return this.request<T>('DELETE', url);
    }
}
