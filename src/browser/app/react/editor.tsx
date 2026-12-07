import { History } from './history';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import escapeStringRegexp from 'escape-string-regexp';
import type { EditorModel, TagSuggestOption } from '../editor/editor.component';
import { MarkdownPipe } from '../shared/pipe/markdown.pipe';
import { editPath, imageFallback, useStream } from './workspace';
import { Icon } from './icons';
import { AppSelect } from './select';

const fields = { raw: '原始标签', name: '名称', intro: '描述', links: '外部链接' };
type Field = keyof typeof fields;
const translationFields = ['name', 'intro', 'links'] as const;
const searches = [
  ['表站', 'https://e-hentai.org/?f_search=%mns%22%raw$%22'],
  ['里站', 'https://exhentai.org/?f_search=%mns%22%raw$%22'],
  ['EHWiki', 'https://ehwiki.org/index.php?search=%raw'],
  ['维基百科', 'https://zh.wikipedia.org/w/index.php?search='],
  ['萌娘百科', 'https://zh.moegirl.org.cn/index.php?search='],
];
const markdown = new MarkdownPipe();

function highlight(raw: string, query: string) {
  if (!query) return raw;
  const parts: ReactNode[] = [];
  let end = 0;
  for (const hit of raw.matchAll(new RegExp(escapeStringRegexp(query), 'gi'))) {
    const start = hit.index;
    parts.push(raw.slice(end, start), <mark key={start}>{hit[0]}</mark>);
    end = start + hit[0].length;
  }
  return [...parts, raw.slice(end)];
}

function SuggestionButton({
  option,
  term,
  id,
  active,
  namespaceLabel,
  onPick,
}: {
  option: TagSuggestOption;
  term: string;
  id: string;
  active: boolean;
  namespaceLabel: string;
  onPick: (option: TagSuggestOption) => void;
}) {
  const source = useMemo(() => option.translation(), [option]);
  const translation = useStream(source, undefined);
  const renderTag = (tag: Pick<TagSuggestOption['suggest'], 'namespace' | 'raw'>) => (
    <>
      <span className="suggestion-namespace">{tag.namespace}: </span>
      {highlight(tag.raw, term)}
    </>
  );
  return (
    <button
      id={id}
      role="option"
      type="button"
      tabIndex={-1}
      aria-selected={active}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => onPick(option)}
    >
      <span className="suggestion-main">
        {option.isSlaved ? (
          <>
            <s>{renderTag(option.suggest)}</s>
            <span className="suggestion-arrow" aria-label="重定向到">
              {' '}
              →{' '}
            </span>
            {renderTag(option.master)}
          </>
        ) : (
          renderTag(option.suggest)
        )}
      </span>
      {translation?.name && (
        <span className="suggestion-translation">
          <span className="suggestion-namespace">{namespaceLabel}：</span>
          {translation.name}
        </span>
      )}
    </button>
  );
}

export function EditorView({ model }: { model: EditorModel }) {
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const create = useStream(model.create, true);
  const ns = useStream(model.forms.namespace, null);
  const raw = useStream(model.forms.raw, '');
  const name = useStream(model.forms.name, '');
  const intro = useStream(model.forms.intro, '');
  const links = useStream(model.forms.links, '');
  const values = { raw: raw ?? '', name: name ?? '', intro: intro ?? '', links: links ?? '' };
  const preview = useStream(model.rendered, undefined);
  const suggestions = useStream(model.tagSuggests, undefined);
  const suggestTerm = useStream(model.tagSuggestTerm, '');
  const [suggestionActive, setSuggestionActive] = useState(-1);
  const [suggestionDismissed, setSuggestionDismissed] = useState(false);
  const editable = useStream(model.isEditableNs, false);
  const token = useStream(model.github.tokenChange, null);
  const busy = useStream(model.submitting, false);
  const db = useStream(model.release.tags, undefined);
  const dirty = useStream(model.dirty, false);
  const [focused, setFocused] = useState<Field | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const suggestionOptions = suggestions?.suggestion ?? [];
  const suggestOpen =
    create && focused === 'raw' && !suggestionDismissed && (!!suggestions?.loading || suggestionOptions.length > 0);
  const suggestionId = 'tag-raw-suggestions';
  const activeId =
    suggestOpen && suggestionOptions[suggestionActive] ? suggestionId + '-' + suggestionActive : undefined;
  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);
  function pickSuggestion(option: TagSuggestOption) {
    setSuggestionDismissed(true);
    setSuggestionActive(-1);
    option.navigate();
  }
  const front = ns ? db?.data[ns].frontMatters : undefined;
  const linksHint = {
    artist: '画师的微博、pixiv、X 或个人主页',
    group: '社团或公司的官方网站',
    parody: '作品的维基或萌百页面',
    character: '角色的百科页面',
  };
  const hints = {
    raw: create ? '输入原始的标签内容' : '修改标签时无法更改此项',
    name: '输入标签的中文翻译',
    intro: '输入标签的描述',
    links:
      '输入相关链接，例如' +
      (ns && Object.hasOwn(linksHint, ns) ? linksHint[ns as keyof typeof linksHint] : ' EhWiki 页面或萌百词条'),
  };
  function change(key: Field | 'namespace', value: string) {
    model.change(key, value);
  }
  const reason = !editable
    ? '该命名空间只读'
    : !token
      ? '请先登录'
      : model.invalid('raw') || model.invalid('name')
        ? '请检查填写的内容'
        : !dirty
          ? '没有更改'
          : '';
  const hasEntry = Object.values(values).some((value) => value.trim());

  function renderField(key: Field) {
    const required = key === 'raw' || key === 'name';
    const invalid = !!touched[key] && model.invalid(key);
    const props = {
      id: 'tag-' + key,
      value: values[key],
      disabled: key === 'raw' && !create,
      placeholder:
        front?.example?.[key] ||
        { raw: '输入原始标签', name: '输入中文译名', intro: '添加标签描述', links: '添加相关链接' }[key],
      'aria-describedby': (invalid ? 'error-' : 'hint-') + key,
      'aria-invalid': invalid || undefined,
      required,
      autoComplete: 'off',
      onFocus: () => {
        setFocused(key);
        if (key === 'raw') {
          setSuggestionDismissed(false);
          setSuggestionActive(-1);
        }
      },
      onBlur: () => setTouched((t) => ({ ...t, [key]: true })),
      onChange: (e: { target: { value: string } }) => {
        if (key === 'raw') {
          setSuggestionDismissed(false);
          setSuggestionActive(-1);
        }
        change(key, e.target.value);
      },
    };
    const hasSearch = (key === 'raw' || key === 'name') && values[key];
    return (
      <div
        className={'field field-' + key}
        key={key}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setFocused(null);
        }}
      >
        <div className="field-label">
          <label htmlFor={props.id}>{fields[key]}</label>
          {required && !(key === 'raw' && !create) && (
            <span className="required" aria-hidden="true">
              *
            </span>
          )}
          {!required && <span className="muted">选填</span>}
        </div>
        <div
          className={
            'field-control' + (hasSearch ? ' has-tool' : '') + (key === 'raw' && suggestOpen ? ' suggest-open' : '')
          }
        >
          {key === 'intro' || key === 'links' ? (
            <textarea rows={2} {...props} />
          ) : key === 'raw' && create ? (
            <input
              {...props}
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={suggestOpen}
              aria-controls={suggestOpen ? suggestionId : undefined}
              aria-activedescendant={activeId}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === 'Escape' && suggestOpen) {
                  event.preventDefault();
                  setSuggestionDismissed(true);
                  setSuggestionActive(-1);
                } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && suggestionOptions.length) {
                  event.preventDefault();
                  setSuggestionDismissed(false);
                  const total = suggestionOptions.length;
                  setSuggestionActive((i) => {
                    if (!suggestOpen || i < 0) return event.key === 'ArrowDown' ? 0 : total - 1;
                    return (i + (event.key === 'ArrowDown' ? 1 : -1) + total) % total;
                  });
                } else if (event.key === 'Enter' && activeId) {
                  event.preventDefault();
                  pickSuggestion(suggestionOptions[suggestionActive]);
                }
              }}
            />
          ) : (
            <input {...props} />
          )}
          {hasSearch && (
            <details
              className="field-tool"
              onToggle={(event) => {
                if (key === 'raw' && event.currentTarget.open) {
                  setSuggestionDismissed(true);
                  setSuggestionActive(-1);
                }
              }}
            >
              <summary className="icon-button" title={'搜索' + fields[key]} aria-label={'搜索' + fields[key]}>
                <Icon name="search" />
              </summary>
              <div className="field-menu">
                {searches
                  .filter((_, i) => key === 'raw' || i >= 3)
                  .map(([label, url]) => (
                    <button
                      key={label}
                      type="button"
                      onClick={(e) => {
                        model.searchExternal(url.endsWith('=') ? url + '%' + key : url);
                        e.currentTarget.closest('details')?.removeAttribute('open');
                      }}
                    >
                      {label}
                      <Icon name="external" />
                    </button>
                  ))}
              </div>
            </details>
          )}
          {key === 'raw' && suggestOpen && (
            <div className="suggestions">
              {suggestions?.loading && <small role="status">正在查找建议…</small>}
              <div id={suggestionId} role="listbox" aria-label="标签建议" aria-busy={suggestions?.loading}>
                {suggestionOptions.map((option, index) => (
                  <SuggestionButton
                    key={option.suggest.namespace + ':' + option.suggest.raw}
                    option={option}
                    id={suggestionId + '-' + index}
                    active={index === suggestionActive}
                    term={suggestTerm}
                    namespaceLabel={
                      option.master.namespace === 'temp'
                        ? '临时'
                        : db?.data[option.master.namespace]?.frontMatters.name || option.master.namespace
                    }
                    onPick={pickSuggestion}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
        <small id={'hint-' + key} className={key === 'links' || (key === 'raw' && !create) ? 'field-hint' : 'sr-only'}>
          {hints[key]}
        </small>
        {invalid && (
          <small id={'error-' + key} className="field-error" role="alert">
            {key === 'raw' ? '至少两个字符，可使用字母、数字、空格、点或连字符，首尾不能有空格。' : '必须填写名称'}
          </small>
        )}
      </div>
    );
  }

  return (
    <main className={'editing workbench' + (previewing ? ' previewing' : '')}>
      <header className="page-heading">
        <div>
          <a className="breadcrumb" data-workspace-link href={'/list/' + (ns || 'all')}>
            标签库 <Icon name="next" />
          </a>
          <h1>{create ? '创建标签' : '修改标签'}</h1>
        </div>
        <div className="heading-tools">
          {!create && (
            <a className="icon-button" title="新建标签" aria-label="新建标签" data-workspace-link href="/edit">
              <Icon name="plus" />
            </a>
          )}
          {!create && (
            <a
              className="icon-button"
              title="以此为模板新建"
              aria-label="以此为模板新建"
              data-workspace-link
              href={editPath(ns || 'artist', '*new') + '?' + new URLSearchParams(values)}
            >
              <Icon name="copy" />
            </a>
          )}
          <a
            className="icon-button"
            href={model.dbRepo.resolve('wiki/参与翻译')}
            target="_blank"
            rel="noreferrer"
            aria-label="参与翻译指南"
            title="参与翻译指南"
          >
            <Icon name="help" />
          </a>
        </div>
      </header>
      <div className="editor-tabs" aria-label="编辑视图">
        <button type="button" aria-pressed={!previewing} aria-controls="tag-form" onClick={() => setPreviewing(false)}>
          <Icon name="pencil" /> 编辑
        </button>
        <button type="button" aria-pressed={previewing} aria-controls="tag-preview" onClick={() => setPreviewing(true)}>
          <Icon name="book" /> 预览
        </button>
      </div>
      <div className="panes">
        <div className="form-pane">
          <div className="form-fields" id="tag-form">
            <section className="form-section" aria-labelledby="identity-title">
              <h2 id="identity-title">标签标识</h2>
              <div className="identity-fields">
                <div className="field">
                  <div className="field-label">
                    <label htmlFor="tag-namespace">命名空间</label>
                    {create && (
                      <span className="required" aria-hidden="true">
                        *
                      </span>
                    )}
                  </div>
                  <AppSelect
                    id="tag-namespace"
                    label="命名空间"
                    disabled={!create}
                    value={ns ?? ''}
                    options={model.nsOptions.map((n) => ({
                      value: n,
                      label: db?.data[n]?.frontMatters.name ? db.data[n].frontMatters.name + ' · ' + n : n,
                    }))}
                    onChange={(value) => change('namespace', value)}
                  />
                </div>
                {renderField('raw')}
              </div>
              {!editable && ns && (
                <div className="restriction">
                  <Icon name="lock" />
                  <div>
                    <strong>此命名空间仅供查看</strong>
                    <p>
                      <a
                        href={model.dbRepo.issue(values.raw, ns, create, values.name, values.intro, values.links)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        提交 ISSUE 讨论
                      </a>
                      {' 或 '}
                      <a href={model.dbRepo.edit('database/' + ns + '.md')} target="_blank" rel="noreferrer">
                        通过 PR 修改
                      </a>
                    </p>
                  </div>
                </div>
              )}
            </section>
            {front && (
              <section className="form-section namespace-guide" aria-labelledby="namespace-guide-title">
                <h2 id="namespace-guide-title">
                  <Icon name="help" /> {front.name} · 命名空间指南
                </h2>
                <div className="guide-content">
                  <p>{front.description}</p>
                  {front.rules?.map((rule, i) => (
                    <div
                      className="md-container"
                      key={i}
                      dangerouslySetInnerHTML={{ __html: model.html(markdown.transform(rule)) }}
                    />
                  ))}
                </div>
              </section>
            )}
            <section className="form-section" aria-labelledby="translation-title">
              <div className="section-heading">
                <h2 id="translation-title">翻译内容</h2>
                <span>支持 Markdown</span>
              </div>
              {translationFields.map(renderField)}
            </section>
          </div>
          <footer className="editor-actions">
            <button
              className="icon-button"
              type="button"
              aria-label="重置"
              title="重置"
              onClick={() => {
                setPreviewing(false);
                setTouched({});
                model.reset();
              }}
            >
              <Icon name="refresh" />
            </button>
            <small id="submit-status">
              {reason && (
                <>
                  <Icon name={!token || !editable ? 'lock' : 'alert'} /> {reason === '请先登录' ? '登录后提交' : reason}
                </>
              )}
            </small>
            <button
              className="button primary"
              type="button"
              aria-describedby="submit-status"
              disabled={!!reason || busy}
              onClick={() => void model.submit()}
            >
              {busy ? '提交中…' : '提交'}
            </button>
          </footer>
        </div>
        <aside className="editor-aside">
          <section
            className="preview-pane"
            id="tag-preview"
            aria-labelledby="preview-title"
            onErrorCapture={imageFallback}
          >
            <header className="aside-heading">
              <Icon name="book" />
              <h2 id="preview-title">条目预览</h2>
            </header>
            {hasEntry ? (
              <article className="entry-preview">
                <div className="entry-identity">
                  {ns && <span className="namespace">{ns}</span>}
                  {raw && <span className="entry-raw">{raw}</span>}
                </div>
                <div
                  role="heading"
                  aria-level={3}
                  className={'entry-name md-container eh-name' + (name ? '' : ' muted')}
                >
                  {preview?.name ? (
                    <span dangerouslySetInnerHTML={{ __html: model.html(preview.name) }} />
                  ) : (
                    name || '未填写译名'
                  )}
                </div>
                {preview?.intro && (
                  <div
                    className="entry-description md-container"
                    dangerouslySetInnerHTML={{ __html: model.html(preview.intro) }}
                  />
                )}
                {preview?.links && (
                  <section className="entry-links">
                    <h4>外部链接</h4>
                    <div className="md-container" dangerouslySetInnerHTML={{ __html: model.html(preview.links) }} />
                  </section>
                )}
              </article>
            ) : (
              <div className="empty-preview">
                <Icon name="tag" />
                <p>填写原始标签或译名后，条目将显示在这里。</p>
              </div>
            )}
          </section>
          {!create && ns && raw && <History key={ns + raw} model={model} namespace={ns} raw={raw} />}
        </aside>
      </div>
    </main>
  );
}
