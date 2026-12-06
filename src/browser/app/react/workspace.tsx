import { useEffect, useState, type ReactNode } from 'react';
import type { Observable } from 'rxjs';
import { isNamespaceName } from '#shared/namespace';
import { NamespaceName } from '#shared/interfaces/ehtag';
import type { ListModel, RenderedETItem } from '../list/list.component';

export function useStream<T>(source: Observable<T>, initial: T): T {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    const subscription = source.subscribe(setValue);
    return () => subscription.unsubscribe();
  }, [source]);
  return value;
}

export function Navigation({ back, repository }: { back: () => void; repository: string }) {
  return (
    <nav aria-label="主导航">
      <button onClick={back} aria-label="返回">
        ←
      </button>
      <a data-workspace-link className="brand" href="/">
        EhTag Editor
      </a>
      <a data-workspace-link href="/list/all">
        标签库
      </a>
      <a data-workspace-link href="/edit">
        新建标签
      </a>
      <a className="repository" href={repository} target="_blank" rel="noreferrer">
        GitHub ↗
      </a>
    </nav>
  );
}

export function InvalidNamespace() {
  return (
    <main className="invalid">
      <h1>无法识别的命名空间</h1>
      <p>
        该标签尚未正式添加至 E-Hentai 标签系统。在提供翻译前，需要在
        <a href="https://forums.e-hentai.org/index.php?showtopic=246656" target="_blank" rel="noreferrer">
          {' '}
          E-Hentai 论坛{' '}
        </a>
        发帖将该标签移动到合适的命名空间。
      </p>
      <a data-workspace-link href="/list/all">
        返回标签库
      </a>
    </main>
  );
}

const columns = { namespace: '命名空间', raw: '原始标签', name: '名称', intro: '描述', links: '外部链接' } as const;
type Column = keyof typeof columns;
const keys = Object.keys(columns) as Column[];
export const editPath = (ns: string, raw: string) => '/edit/' + encodeURIComponent(ns) + '/' + encodeURIComponent(raw);

export function Catalog({ model }: { model: ListModel }) {
  const ns = useStream(model.namespace, null);
  const search = useStream(model.search, '');
  const images = useStream(model.showImg, 'none');
  const rows = useStream(model.pagedTags, []);
  const filtered = useStream(model.filteredTags, []);
  const loading = useStream(model.loading, true);
  const size = useStream(model.pageSize, 10);
  const page = useStream(model.pageIndex, 0);
  const sort = useStream(model.sortBy, null);
  const direction = useStream(model.sortDirection, '');
  const activeColumns = keys.filter((k) => !ns || k !== 'namespace');
  const change = (params: Record<string, string | number>) => model.navigateParam(params);
  function cell(row: RenderedETItem, key: Column): ReactNode {
    if (key === 'namespace')
      return (
        <a
          data-workspace-link
          href={'/list/' + row.namespace}
          onClick={(e) => {
            if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            model.setNs(row.namespace);
          }}
        >
          {row.namespace}
        </a>
      );
    const html = (value: string, rendered: boolean) => ({ __html: model.markHtml(value, search, rendered) });
    if (key === 'raw') {
      const label = <span dangerouslySetInnerHTML={html(row.raw, false)} />;
      return row.namespace === 'rows' && row.raw !== 'temp' ? (
        <a
          href={'/list/' + row.raw}
          onClick={(e) => {
            if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
            e.preventDefault();
            model.setNs(isNamespaceName(row.raw) ? row.raw : undefined);
          }}
        >
          {label}
        </a>
      ) : (
        label
      );
    }
    const rendered = { name: row.renderedName, intro: row.renderedIntro, links: row.renderedLinks };
    return <div className={'md-container eh-' + key} dangerouslySetInnerHTML={html(rendered[key], true)} />;
  }
  return (
    <main className={'catalog show-img-' + images}>
      <header>
        <h1>标签库</h1>
        <a data-workspace-link className="primary" href={editPath(ns || 'artist', '*new')}>
          ＋ 新建标签
        </a>
      </header>
      <div className="filters">
        <label>
          搜索
          <input
            type="search"
            placeholder="标签、译名或 /正则表达式/"
            value={search}
            onPaste={(e) => model.pasting(e.nativeEvent)}
            onChange={(e) => change({ search: e.target.value, pageIndex: 0 })}
          />
        </label>
        {search && <small>{model.regexMode(search) ? '正则表达式' : '普通文本'}</small>}
        <label>
          命名空间
          <select value={ns ?? ''} onChange={(e) => model.setNs(NamespaceName.find((n) => n === e.target.value))}>
            <option value="">全部命名空间</option>
            {NamespaceName.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          图片显示
          <select value={images} onChange={(e) => change({ showImg: e.target.value })}>
            <option value="none">全部隐藏</option>
            <option value="no-r18">模糊 R18</option>
            <option value="no-r18g">模糊 R18G</option>
            <option value="all">全部显示</option>
          </select>
        </label>
      </div>
      <div className="results" onCopy={(e) => model.copying(e.nativeEvent)}>
        {loading ? (
          <p role="status">正在加载标签…</p>
        ) : (
          <table>
            <thead>
              <tr>
                {activeColumns.map((k) => (
                  <th
                    key={k}
                    aria-sort={sort === k && direction ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}
                  >
                    <button
                      onClick={() =>
                        change({
                          sortBy: k,
                          sortDirection: sort !== k || !direction ? 'asc' : direction === 'asc' ? 'desc' : '',
                        })
                      }
                    >
                      {columns[k]} {sort === k && direction ? (direction === 'asc' ? '↑' : '↓') : '↕'}
                    </button>
                  </th>
                ))}
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.namespace + ':' + r.raw}>
                  {activeColumns.map((k) => (
                    <td key={k} data-label={columns[k]}>
                      {cell(r, k)}
                    </td>
                  ))}
                  <td>
                    {model.editableNs.includes(r.namespace) ? (
                      <a data-workspace-link href={editPath(r.namespace, r.raw)}>
                        编辑
                      </a>
                    ) : (
                      <span title="请提交 ISSUE 讨论或通过 PR 修改">只读</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!loading && !rows.length && <p role="status">没有匹配的标签</p>}
      </div>
      <footer>
        <label>
          每页{' '}
          <select
            value={size}
            onChange={(e) => {
              const next = Number(e.target.value);
              change({ pageSize: next, pageIndex: Math.floor((page * size) / next) });
            }}
          >
            {[10, 25, 50, 100].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <span>
          {filtered.length ? page * size + 1 : 0}–{Math.min((page + 1) * size, filtered.length)} / {filtered.length}
        </span>
        <button disabled={!page} onClick={() => change({ pageIndex: page - 1 })}>
          上一页
        </button>
        <button disabled={(page + 1) * size >= filtered.length} onClick={() => change({ pageIndex: page + 1 })}>
          下一页
        </button>
      </footer>
    </main>
  );
}
