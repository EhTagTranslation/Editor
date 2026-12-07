import type { HttpErrorResponse } from '#browser/services/http';
import { notifications } from '#browser/services/notifications';
import { MarkPipe } from '../shared/pipe/mark.pipe';
import { Observable, BehaviorSubject, combineLatest, merge, lastValueFrom, of } from 'rxjs';
import {
    map,
    tap,
    mergeMap,
    filter,
    shareReplay,
    takeUntil,
    take,
    debounceTime,
    distinctUntilChanged,
} from 'rxjs/operators';
import { RawTag, isRawTag } from '#shared/raw-tag';
import { isNamespaceName } from '#shared/namespace';
import { Context } from '#shared/markdown';
import { suggestTag, type Tag as TagSuggest } from '#shared/ehentai';
import { namespaceMapToSearch, parseTag, tagAbbrFull } from '#shared/tag';
import { type Tag, NamespaceName, type FrontMatters } from '#shared/interfaces/ehtag';
import { editableNs, type ETKey } from '#browser/interfaces/ehtranslation';
import { TitleService } from '#browser/services/title.service';
import { GithubReleaseService } from '#browser/services/github-release.service';
import { GithubOauthService } from '#browser/services/github-oauth.service';
import { EhTagConnectorService } from '#browser/services/eh-tag-connector.service';
import { RouteService } from '#browser/services/route.service';
import { DebugService } from '#browser/services/debug.service';
import { DbRepoService } from '#browser/services/db-repo.service';

export class TagSuggestOption {
    constructor(
        readonly suggest: TagSuggest,
        private readonly services: {
            release: GithubReleaseService;
            router: RouteService;
        },
    ) {}

    readonly master = this.suggest.master ?? this.suggest;
    readonly isSlaved = !!this.suggest.master;
    translation(): Observable<Tag<'text'> | undefined> {
        return this.services.release.tags.pipe(
            map((v) => {
                const { namespace: ns, raw } = this.master;
                if (ns === 'temp') return undefined;
                const tag = v.data[ns].get(raw);
                if (!tag) return undefined;
                return tag.render('text', new Context(tag, raw));
            }),
        );
    }
    toString(): string {
        return this.master.raw;
    }
    navigate(): void {
        this.translation()
            .pipe(take(1))
            .subscribe((v) => {
                if (v) {
                    this.services.router.navigate(['./edit', this.master.namespace, this.master.raw], {}, false);
                } else {
                    this.services.router.navigateParam({
                        namespace: this.master.namespace,
                        raw: this.master.raw,
                    });
                }
            });
    }
}

type Fields = keyof Tag<'raw'> | keyof ETKey;
interface Item extends Tag<'raw'>, ETKey {}

export class EditorModel {
    constructor(
        private readonly mark: MarkPipe,
        readonly ehTagConnector: EhTagConnectorService,
        readonly github: GithubOauthService,
        readonly debug: DebugService,
        readonly release: GithubReleaseService,
        readonly router: RouteService,
        private readonly title: TitleService,
        readonly dbRepo: DbRepoService,
    ) {}

    readonly dirty = new BehaviorSubject(false);
    change(field: Fields, value: string): void {
        this.dirty.next(true);
        this.router.navigateParam({ [field]: value });
    }
    invalid(field: Fields): boolean {
        const value = this.value(field);
        switch (field) {
            case 'raw':
                return (
                    !isRawTag(this.router.current.value.raw?.trim()) &&
                    (value.length < 2 || value !== value.trim() || !RawTag(value))
                );
            case 'name':
                return !value.trim();
            case 'namespace':
                return !editableNs.includes(this.value('namespace'));
            default:
                return false;
        }
    }
    html(value: string): string {
        return this.mark.transform(value, '', true);
    }

    readonly nsOptions = NamespaceName;

    create!: Observable<boolean>;
    inputs!: {
        namespace: Observable<NamespaceName | null>;
        raw: Observable<string | null>;
        name: Observable<string | null>;
        intro: Observable<string | null>;
        links: Observable<string | null>;
    };

    original!: {
        namespace: Observable<NamespaceName>;
        raw: Observable<string>;
        name: Observable<string>;
        intro: Observable<string>;
        links: Observable<string>;
    };

    isEditableNs = new BehaviorSubject<boolean>(false);

    forms = {
        namespace: new BehaviorSubject<NamespaceName | null>(null),
        raw: new BehaviorSubject<string | null>(null),
        name: new BehaviorSubject<string | null>(null),
        intro: new BehaviorSubject<string | null>(null),
        links: new BehaviorSubject<string | null>(null),
    };

    rendered = combineLatest([
        this.forms.namespace,
        this.forms.raw,
        this.forms.name,
        this.forms.intro,
        this.forms.links,
    ]).pipe(
        filter(([namespace]) => isNamespaceName(namespace)),
        debounceTime(100),
        mergeMap(([namespace, raw, name, intro, links]) => {
            return this.ehTagConnector
                .normalizeTag(
                    {
                        name: name ?? '',
                        intro: intro ?? '',
                        links: links ?? '',
                    },
                    namespace!,
                    'html',
                )
                .pipe(
                    map((tag) => ({
                        ...tag,
                        raw,
                        namespace,
                    })),
                );
        }),
        shareReplay({ bufferSize: 1, refCount: true }),
    );

    submitting = new BehaviorSubject<boolean>(false);

    tagSuggests!: Observable<{
        suggestion: TagSuggestOption[];
        loading: boolean;
    }>;
    tagSuggestTerm = new BehaviorSubject<string>('');

    init(): void {
        this.release.refresh();
        const oNs = this.router.initParam('namespace', (v) => (isNamespaceName(v) ? v : 'artist'));
        const oRaw = this.router.initParam('raw', (v) => {
            v = (v ?? '').trim();
            return RawTag(v) ? v : '';
        });
        const oTag = combineLatest([oNs, oRaw, this.release.tags]).pipe(
            map(([ns, raw, db]) => {
                if (!isRawTag(raw) || !db) {
                    return undefined;
                }
                const nsDb = db.data[ns];
                if (!nsDb) {
                    return undefined;
                }
                const tag = nsDb.get(raw);
                if (!tag) return undefined;
                return tag.render('raw', new Context(nsDb, raw));
            }),
        );
        this.original = {
            namespace: oNs,
            raw: oRaw,
            name: oTag.pipe(map((t) => t?.name ?? '')),
            intro: oTag.pipe(map((t) => t?.intro ?? '')),
            links: oTag.pipe(map((t) => t?.links ?? '')),
        };
        this.create = this.original.raw.pipe(map((v) => !isRawTag(v)));
        this.inputs = {
            namespace: this.router.initQueryParam('namespace', (v) => (isNamespaceName(v) ? v : null)),
            raw: this.router.initQueryParam('raw', (v) => v),
            name: this.router.initQueryParam('name', (v) => v),
            intro: this.router.initQueryParam('intro', (v) => v),
            links: this.router.initQueryParam('links', (v) => v),
        };
        const tagSuggestSource = combineLatest([
            this.forms.raw.pipe(
                map((raw) => {
                    raw = (raw ?? '').trim().toLowerCase();
                    raw = raw.split(/\s+/gi).join(' ');
                    return raw;
                }),
                distinctUntilChanged(),
            ),
            this.forms.namespace.pipe(distinctUntilChanged()),
        ]).pipe(
            map(([raw, ns]) => {
                const { ns: rns, raw: tag } = parseTag(raw);
                ns = rns ?? ns;
                return [ns, tag] as const;
            }),
            distinctUntilChanged(([xns, xt], [yns, yt]) => xns === yns && xt === yt),
        );
        this.tagSuggests = merge(
            tagSuggestSource.pipe(
                tap(([_, raw]) => this.tagSuggestTerm.next(raw)),
                map(([_, raw]) => {
                    if (!raw)
                        return {
                            suggestion: [],
                            loading: false,
                        };
                    return {
                        suggestion: [],
                        loading: true,
                    };
                }),
            ),
            tagSuggestSource.pipe(
                debounceTime(100),
                mergeMap(async ([ns, raw]): Promise<[string, TagSuggest[]]> => {
                    if (!raw) return [raw, []];
                    const suggestion = Array.from(await suggestTag(undefined, raw));
                    suggestion.sort((a, b) => {
                        const aNs = a.master?.namespace ?? a.namespace;
                        const bNs = b.master?.namespace ?? b.namespace;
                        if (aNs === bNs) return 0;
                        if (aNs === ns) return -1;
                        if (bNs === ns) return 1;
                        return 0;
                    });
                    if (suggestion.length >= 10 && ns != null) {
                        const nsSuggestion = await suggestTag(ns, raw);
                        suggestion.unshift(
                            ...nsSuggestion.filter((s) =>
                                suggestion.every(
                                    (sug) =>
                                        (sug.raw !== s.raw || sug.namespace !== s.namespace) &&
                                        (sug.master?.raw !== s.raw || sug.master?.namespace !== s.namespace),
                                ),
                            ),
                        );
                    }
                    return [raw, suggestion];
                }),
                filter(([raw]) => raw === this.tagSuggestTerm.value),
                map(([, suggestions]) => {
                    return {
                        suggestion: suggestions.map((s) => new TagSuggestOption(s, this)),
                        loading: false,
                    };
                }),
            ),
        );

        function mapCurrentCanEdit<T>(creating: boolean, original: T, inputs: T | null): T | null {
            if (creating) {
                return inputs;
            } else {
                // 不要使用 inputs || original，inputs === '' 表示已经编辑
                return inputs ?? original;
            }
        }

        function mapCurrentCantEdit<T>(creating: boolean, original: T, inputs: T | null): T | null {
            if (creating) {
                // 不要使用 inputs || original，inputs === '' 表示已经编辑
                return inputs ?? original;
            } else {
                return original;
            }
        }

        combineLatest([this.create, this.original.namespace, this.inputs.namespace])
            .pipe(
                map((v) => mapCurrentCantEdit(...v)),
                tap((v) => this.forms.namespace.next(v)),
            )
            .pipe(takeUntil(this.router.closed))
            .subscribe((v) => {
                this.isEditableNs.next(editableNs.includes(v!));
            });
        combineLatest([this.create, this.original.raw, this.inputs.raw])
            .pipe(
                map((v) => mapCurrentCantEdit(...v)),
                tap((v) => this.forms.raw.next(v)),
            )
            .pipe(takeUntil(this.router.closed))
            .subscribe();

        combineLatest([this.create, this.original.name, this.inputs.name])
            .pipe(
                map((v) => mapCurrentCanEdit(...v)),
                tap((v) => this.forms.name.next(v)),
            )
            .pipe(takeUntil(this.router.closed))
            .subscribe();
        combineLatest([this.create, this.original.intro, this.inputs.intro])
            .pipe(
                map((v) => mapCurrentCanEdit(...v)),
                tap((v) => this.forms.intro.next(v)),
            )
            .pipe(takeUntil(this.router.closed))
            .subscribe();
        combineLatest([this.create, this.original.links, this.inputs.links])
            .pipe(
                map((v) => mapCurrentCanEdit(...v)),
                tap((v) => this.forms.links.next(v)),
            )
            .pipe(takeUntil(this.router.closed))
            .subscribe();

        combineLatest([this.original.namespace, this.original.raw])
            .pipe(takeUntil(this.router.closed))
            .subscribe((v) => {
                if (v[1]) {
                    this.title.title = `${tagAbbrFull(v[1] as RawTag, v[0])} - 修改标签`;
                } else {
                    this.title.title = '新建标签';
                }
            });
    }

    value<F extends Fields>(field: F): Item[F] {
        const v = this.forms[field];
        if (v) {
            return (v.value ?? '') as Item[F];
        }
        if (field === 'namespace') {
            return 'other';
        }
        return '' as Item[F];
    }

    searchExternal(url: string): void {
        url = url.replace(/%(raw|mns|namespace|name|intro|links)/g, (k) => {
            if (k === '%mns') {
                return encodeURIComponent(namespaceMapToSearch[this.value('namespace')]);
            }
            return encodeURIComponent(this.value(k.substr(1) as Fields));
        });
        window.open(url, '_blank');
    }

    reset(): void {
        this.router.navigateParam(
            {
                namespace: undefined,
                name: undefined,
                raw: undefined,
                links: undefined,
                intro: undefined,
            },
            true,
        );
        this.dirty.next(false);
    }
    async submit(): Promise<void> {
        if (
            this.submitting.value ||
            !this.github.token ||
            !this.dirty.value ||
            this.invalid('namespace') ||
            this.invalid('name') ||
            this.invalid('raw')
        )
            return;
        this.submitting.next(true);
        try {
            const payload: Tag<'raw'> = {
                name: this.value('name'),
                intro: this.value('intro'),
                links: this.value('links'),
            };
            const key: ETKey = {
                namespace: this.value('namespace'),
                raw: this.value('raw'),
            };

            const result = (await lastValueFrom(this.ehTagConnector.hasTag(key)))
                ? await lastValueFrom(this.ehTagConnector.modifyTag(key, payload))
                : await lastValueFrom(this.ehTagConnector.addTag(key, payload));
            this.router.navigate(['/edit', key.namespace, key.raw], { ...(result ?? payload) }, true);
            notifications.show(result ? '更改已提交' : '提交内容与数据库一致');
            this.dirty.next(false);
        } catch (ex) {
            const httpError = ex as HttpErrorResponse;
            const message = (httpError.error as { message: string })?.message ?? httpError.message ?? String(ex);
            notifications.show(`提交过程中出现错误：${message}`, () => void this.submit());
        } finally {
            this.submitting.next(false);
        }
    }
}
