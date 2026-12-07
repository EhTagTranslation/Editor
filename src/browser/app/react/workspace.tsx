import { useEffect, useState, type ReactElement, type ReactNode, type SyntheticEvent } from 'react';
import * as Tooltip from '@radix-ui/react-tooltip';
import type { Observable } from 'rxjs';
import { isNamespaceName } from '#shared/namespace';
import { NamespaceName } from '#shared/interfaces/ehtag';
import type { ListModel, RenderedETItem } from '../list/list.component';
import { Icon } from './icons';
import { AppSelect } from './select';
import { useCatalogVirtual } from './catalog-virtual';

export function useStream<T>(source: Observable<T>, initial: T): T {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    const subscription = source.subscribe(setValue);
    return () => subscription.unsubscribe();
  }, [source]);
  return value;
}

export function Navigation({
  back,
  repository,
  isCatalog,
}: {
  back: () => void;
  repository: string;
  isCatalog: boolean;
}) {
  return (
    <nav aria-label="主导航">
      <button className="icon-button back" type="button" onClick={back} aria-label="返回" title="返回">
        <Icon name="back" />
      </button>
      <a data-workspace-link className="brand" href="/">
        <img src="/favicon.svg" width="26" height="26" alt="" />
        <span>
          EhTag <span className="brand-product">Editor</span>
        </span>
      </a>
      <a
        data-workspace-link
        className="nav-library"
        aria-label="标签库"
        aria-current={isCatalog ? 'page' : undefined}
        href="/list/all"
      >
        <Icon name="book" /> <span>标签库</span>
      </a>
      <a
        className="icon-button repository"
        href={repository}
        target="_blank"
        rel="noreferrer"
        aria-label="GitHub"
        title="GitHub"
      >
        <Icon name="github" />
      </a>
    </nav>
  );
}

export function InvalidNamespace() {
  return (
    <main className="invalid workbench">
      <div className="state-panel">
        <div className="state-symbol">
          <Icon name="alert" />
        </div>
        <h1>无法识别的命名空间</h1>
        <p>
          该标签尚未正式添加至 E-Hentai 标签系统。提供翻译前，请在
          <a href="https://forums.e-hentai.org/index.php?showtopic=246656" target="_blank" rel="noreferrer">
            {' '}
            E-Hentai 论坛{' '}
          </a>
          发帖将标签移动到合适的命名空间。
        </p>
        <a data-workspace-link className="button" href="/list/all">
          返回标签库
        </a>
      </div>
    </main>
  );
}

const columns = { namespace: '命名空间', raw: '原始标签', name: '名称', intro: '描述', links: '外部链接' } as const;
type Column = keyof typeof columns;
const keys = Object.keys(columns) as Column[];
export const editPath = (ns: string, raw: string) => '/edit/' + encodeURIComponent(ns) + '/' + encodeURIComponent(raw);

export function imageFallback(event: SyntheticEvent<HTMLElement>) {
  const image = event.target;
  if (!(image instanceof HTMLImageElement) || !image.matches('[ehimg]')) return;
  image.hidden = true;
  const fallback = document.createElement('span');
  fallback.className = 'image-fallback';
  fallback.textContent = image.alt ? '图片不可用 · ' + image.alt : '图片不可用';
  image.replaceWith(fallback);
}

function ActionTooltip({ label, children }: { label: string; children: ReactElement }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="catalog-tooltip" sideOffset={6} collisionPadding={8}>
          {label}
          <Tooltip.Arrow className="catalog-tooltip-arrow" width={8} height={4} />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export function Catalog({ model }: { model: ListModel }) {
  return (
    <Tooltip.Provider delayDuration={100} skipDelayDuration={300}>
      <CatalogContents model={model} />
    </Tooltip.Provider>
  );
}

function CatalogContents({ model }: { model: ListModel }) {
  const ns = useStream(model.namespace, null);
  const search = useStream(model.search, '');
  const images = useStream(model.showImg, 'none');
  const rows = useStream(model.orderedTags, []);
  const loading = useStream(model.loading, true);
  const failed = useStream(model.loadFailed, false);
  const size = useStream(model.pageSize, 10);
  const page = useStream(model.pageIndex, 0);
  const sort = useStream(model.sortBy, null);
  const direction = useStream(model.sortDirection, '');
  const activeColumns = keys.filter((k) => !ns || k !== 'namespace');
  const change = (params: Record<string, string | number>) => model.navigateParam(params);
  const resultCount = rows.length;
  const legacyIndex =
    Number.isSafeInteger(page) && Number.isSafeInteger(size) && page > 0 && size > 0 ? page * size : 0;
  const routeKey = JSON.stringify([ns, search, sort, direction, page, size, images]);
  const { bodyRef, toolbarRef, items, topSpacer, bottomSpacer, measureRow } = useCatalogVirtual(
    rows,
    routeKey,
    legacyIndex,
    loading && !failed,
  );
  const hasResults = resultCount > 0;
  const clearSearch = () => change({ search: '', pageIndex: 0 });

  function cell(row: RenderedETItem, key: Column): ReactNode {
    if (key === 'namespace') {
      return (
        <a
          className="namespace"
          href={'/list/' + row.namespace}
          onClick={(e) => {
            if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            model.setNs(row.namespace, false);
          }}
        >
          {row.namespace}
        </a>
      );
    }
    const html = (value: string, rendered: boolean) => ({ __html: model.markHtml(value, search, rendered) });
    if (key === 'raw') {
      const label = <span dangerouslySetInnerHTML={html(row.raw, false)} />;
      return row.namespace === 'rows' && row.raw !== 'temp' ? (
        <a
          href={'/list/' + row.raw}
          onClick={(e) => {
            if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            model.setNs(isNamespaceName(row.raw) ? row.raw : undefined, false);
          }}
        >
          {label}
        </a>
      ) : (
        label
      );
    }
    const rendered = { name: row.renderedName, intro: row.renderedIntro, links: row.renderedLinks };
    return rendered[key] ? (
      <div className={'md-container eh-' + key} dangerouslySetInnerHTML={html(rendered[key], true)} />
    ) : (
      <span className="no-cell" aria-hidden="true">
        —
      </span>
    );
  }

  return (
    <main className={'catalog workbench show-img-' + images}>
      <header className="page-heading">
        <div>
          <h1>标签库</h1>
        </div>
        <a data-workspace-link className="button primary" href={editPath(ns || 'artist', '*new')}>
          <Icon name="plus" /> <span>新建标签</span>
        </a>
      </header>
      <div className="filters" aria-label="筛选标签">
        <div className="filter-search">
          <label htmlFor="catalog-search">搜索标签</label>
          <div className="search-box">
            <Icon name="search" />
            <input
              id="catalog-search"
              type="text"
              role="searchbox"
              inputMode="search"
              placeholder="输入标签、译名或 /正则表达式/"
              value={search}
              onPaste={(e) => model.pasting(e.nativeEvent)}
              onChange={(e) => change({ search: e.target.value, pageIndex: 0 })}
            />
            {search && (
              <>
                <span
                  className="search-mode"
                  aria-label={model.regexMode(search) ? '正则表达式' : '普通文本'}
                  title={model.regexMode(search) ? '正则表达式' : '普通文本'}
                >
                  {model.regexMode(search) ? '.*' : 'Ab'}
                </span>
                <ActionTooltip label="清除搜索">
                  <button className="icon-button" type="button" onClick={clearSearch} aria-label="清除搜索">
                    <Icon name="close" />
                  </button>
                </ActionTooltip>
              </>
            )}
          </div>
        </div>
        <div className="filter-select">
          <label htmlFor="catalog-namespace">命名空间</label>
          <AppSelect
            id="catalog-namespace"
            label="命名空间"
            value={ns ?? ''}
            options={[{ value: '', label: '全部命名空间' }, ...NamespaceName.map((n) => ({ value: n, label: n }))]}
            onChange={(value) => model.setNs(NamespaceName.find((n) => n === value))}
          />
        </div>
        <div className="filter-select">
          <label htmlFor="catalog-images">图片显示</label>
          <AppSelect
            id="catalog-images"
            label="图片显示"
            value={images}
            options={[
              { value: 'none', label: '全部隐藏' },
              { value: 'no-r18', label: '模糊 R18' },
              { value: 'no-r18g', label: '模糊 R18G' },
              { value: 'all', label: '全部显示' },
            ]}
            onChange={(value) => change({ showImg: value })}
          />
        </div>
      </div>
      <section className="result-panel" aria-label="标签结果" aria-busy={loading && !failed}>
        <div className="result-toolbar" ref={toolbarRef}>
          <p className="result-count" aria-live="polite">
            {hasResults ? (
              <>
                <strong>{resultCount.toLocaleString('zh-CN')}</strong> 个标签
              </>
            ) : loading ? (
              '标签结果'
            ) : (
              '0 个标签'
            )}
          </p>
          <div className="mobile-sort">
            <AppSelect
              label="排序"
              value={sort && direction ? sort + ':' + direction : ''}
              onChange={(value) => {
                const [sortBy, sortDirection = ''] = value.split(':');
                change({ sortBy, sortDirection, pageIndex: 0 });
              }}
              options={[
                { value: '', label: '默认排序' },
                ...activeColumns.flatMap((key) =>
                  ['asc', 'desc'].map((dir) => ({
                    value: key + ':' + dir,
                    label: columns[key] + ' · ' + (dir === 'asc' ? '升序' : '降序'),
                  })),
                ),
              ]}
            />
          </div>
          {hasResults && (
            <div className="catalog-scroll-tools">
              <span>滚动浏览</span>
              <ActionTooltip label="回到顶部">
                <button
                  className="icon-button"
                  type="button"
                  aria-label="回到顶部"
                  onClick={() => window.scrollTo(0, 0)}
                >
                  <Icon name="up" />
                </button>
              </ActionTooltip>
            </div>
          )}
        </div>
        <div className="results" onCopy={(e) => model.copying(e.nativeEvent)} onErrorCapture={imageFallback}>
          {!rows.length ? (
            <div className="state-panel">
              <div className="state-symbol">
                {loading && !failed ? <span className="spinner" /> : <Icon name={failed ? 'alert' : 'search'} />}
              </div>
              <strong role={failed ? 'alert' : 'status'}>
                {failed ? '无法加载标签库' : loading ? '正在加载标签…' : '没有匹配的标签'}
              </strong>
              {failed ? (
                <>
                  <p>请检查网络连接后重试。</p>
                  <button className="button" type="button" onClick={() => model.retryLoad()}>
                    重试
                  </button>
                </>
              ) : (
                !loading &&
                search && (
                  <button className="button" type="button" onClick={clearSearch}>
                    清除搜索
                  </button>
                )
              )}
            </div>
          ) : (
            <table className="tag-table" role="table" aria-label="标签列表" aria-rowcount={resultCount + 1}>
              <thead role="rowgroup">
                <tr role="row" aria-rowindex={1}>
                  {activeColumns.map((k) => (
                    <th
                      key={k}
                      role="columnheader"
                      scope="col"
                      className={'col-' + k}
                      aria-sort={sort === k && direction ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}
                    >
                      <button
                        type="button"
                        className="sort-button"
                        onClick={() =>
                          change({
                            sortBy: k,
                            pageIndex: 0,
                            sortDirection: sort !== k || !direction ? 'asc' : direction === 'asc' ? 'desc' : '',
                          })
                        }
                      >
                        {columns[k]}{' '}
                        <Icon name={sort === k && direction ? (direction === 'asc' ? 'up' : 'down') : 'sort'} />
                      </button>
                    </th>
                  ))}
                  <th scope="col" className="col-action">
                    <span className="sr-only">操作</span>
                  </th>
                </tr>
              </thead>
              <tbody role="rowgroup" ref={bodyRef}>
                {topSpacer > 0 && (
                  <tr className="virtual-spacer" aria-hidden="true">
                    <td colSpan={activeColumns.length + 1} style={{ height: topSpacer }} />
                  </tr>
                )}
                {items.map((item) => {
                  const row = rows[item.index];
                  return (
                    <tr
                      key={item.key}
                      role="row"
                      aria-rowindex={item.index + 2}
                      data-index={item.index}
                      data-striped={item.index % 2 === 1 || undefined}
                      ref={measureRow}
                    >
                      {activeColumns.map((k) => (
                        <td
                          role="cell"
                          className={'col-' + k + (k === 'links' && !row.renderedLinks ? ' empty-cell' : '')}
                          key={k}
                        >
                          {cell(row, k)}
                        </td>
                      ))}
                      <td role="cell" className="col-action">
                        {model.editableNs.includes(row.namespace) ? (
                          <ActionTooltip label="编辑">
                            <a
                              className="icon-button row-action"
                              data-workspace-link
                              href={editPath(row.namespace, row.raw)}
                              aria-label="编辑"
                            >
                              <Icon name="pencil" />
                            </a>
                          </ActionTooltip>
                        ) : (
                          <ActionTooltip label="请提交 ISSUE 讨论或通过 PR 修改">
                            <span className="icon-button readonly-action" tabIndex={0} role="img" aria-label="只读">
                              <Icon name="lock" />
                            </span>
                          </ActionTooltip>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {bottomSpacer > 0 && (
                  <tr className="virtual-spacer" aria-hidden="true">
                    <td colSpan={activeColumns.length + 1} style={{ height: bottomSpacer }} />
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </main>
  );
}
