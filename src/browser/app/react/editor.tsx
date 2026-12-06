import { History } from './history';
import { useMemo, useState } from 'react';
import type { EditorModel, TagSuggestOption } from '../editor/editor.component';
import { MarkdownPipe } from '../shared/pipe/markdown.pipe';
import { editPath, useStream } from './workspace';

const fields = { raw: '原始标签', name: '名称', intro: '描述', links: '外部链接' };
type Field = keyof typeof fields;
const fieldKeys = Object.keys(fields) as Field[];
const searches = [
  ['表站', 'https://e-hentai.org/?f_search=%mns%22%raw$%22'],
  ['里站', 'https://exhentai.org/?f_search=%mns%22%raw$%22'],
  ['EHWiki', 'https://ehwiki.org/index.php?search=%raw'],
  ['维基百科', 'https://zh.wikipedia.org/w/index.php?search='],
  ['萌娘百科', 'https://zh.moegirl.org.cn/index.php?search='],
];
const markdown = new MarkdownPipe();

function SuggestionButton({ option }: { option: TagSuggestOption }) {
  const source = useMemo(() => option.translation(), [option]);
  const translation = useStream(source, undefined);
  return (
    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => option.navigate()}>
      {option.suggest.namespace}: {option.suggest.raw}
      {option.isSlaved && ' → ' + option.master.namespace + ': ' + option.master.raw} {translation?.name}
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
  const editable = useStream(model.isEditableNs, false);
  const token = useStream(model.github.tokenChange, null);
  const busy = useStream(model.submitting, false);
  const db = useStream(model.release.tags, undefined);
  const dirty = useStream(model.dirty, false);
  const [focused, setFocused] = useState<Field | null>(null);
  const [previewing, setPreviewing] = useState(false);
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
  const reason = !token
    ? '请先登录'
    : !editable
      ? '该命名空间只读'
      : model.invalid('raw') || model.invalid('name')
        ? '请检查填写的内容'
        : !dirty
          ? '没有更改'
          : '';
  return (
    <main className={'editing' + (previewing ? ' previewing' : '')}>
      <header>
        <h1>{create ? '创建标签' : '修改标签'}</h1>
        {!create && (
          <a data-workspace-link href={editPath(ns || 'artist', '*new') + '?' + new URLSearchParams(values)}>
            以此为模板新建
          </a>
        )}
        <a href={model.dbRepo.resolve('wiki/参与翻译')} target="_blank" rel="noreferrer">
          参与翻译指南 ↗
        </a>
      </header>
      <div className="panes">
        <section className="form-pane">
          <label>
            命名空间
            <select disabled={!create} value={ns ?? ''} onChange={(e) => change('namespace', e.target.value)}>
              {model.nsOptions.map((n) => (
                <option key={n} value={n}>
                  {db?.data[n].frontMatters.name} · {n}
                </option>
              ))}
            </select>
          </label>
          <small>{front?.description}</small>
          {!editable && ns && (
            <p>
              该命名空间请{' '}
              <a
                href={model.dbRepo.issue(values.raw, ns, create, values.name, values.intro, values.links)}
                target="_blank"
                rel="noreferrer"
              >
                提交 ISSUE 讨论
              </a>{' '}
              或{' '}
              <a href={model.dbRepo.edit('database/' + ns + '.md')} target="_blank" rel="noreferrer">
                通过 PR 修改
              </a>
              。
            </p>
          )}
          {front?.rules?.map((r, i) => (
            <div
              key={i}
              className="md-container"
              dangerouslySetInnerHTML={{ __html: model.html(markdown.transform(r)) }}
            />
          ))}
          {fieldKeys.map((key) => {
            const props = {
              id: 'tag-' + key,
              value: values[key],
              disabled: key === 'raw' && !create,
              placeholder: front?.example?.[key] ?? '',
              'aria-describedby': 'hint-' + key,
              required: key === 'name' || key === 'raw',
              autoComplete: 'off',
              onFocus: () => setFocused(key),
              onBlur: () => setTouched((t) => ({ ...t, [key]: true })),
              onChange: (e: { target: { value: string } }) => change(key, e.target.value),
            };
            return (
              <div
                className="field"
                key={key}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) setFocused(null);
                }}
              >
                <label htmlFor={props.id}>{fields[key]}</label>
                {key === 'intro' || key === 'links' ? <textarea rows={3} {...props} /> : <input {...props} />}
                <small id={'hint-' + key}>{hints[key]}</small>
                {touched[key] && model.invalid(key) && (
                  <small role="alert">
                    {key === 'raw'
                      ? '至少两个字符，可使用字母、数字、空格、点或连字符，首尾不能有空格。'
                      : '必须填写名称'}
                  </small>
                )}
                {key === 'raw' && focused === key && (
                  <div className="suggestions">
                    {suggestions?.loading && '正在查找建议…'}
                    {suggestions?.suggestion.map((option, i) => (
                      <SuggestionButton key={i} option={option} />
                    ))}
                  </div>
                )}
                {(key === 'raw' || key === 'name') && values[key] && (
                  <details>
                    <summary>搜索{fields[key]}</summary>
                    {searches
                      .filter((_, i) => key === 'raw' || i >= 3)
                      .map(([label, url]) => (
                        <button
                          key={label}
                          onClick={() => model.searchExternal(url.endsWith('=') ? url + '%' + key : url)}
                        >
                          {label}
                        </button>
                      ))}
                  </details>
                )}
              </div>
            );
          })}
        </section>
        <section className="preview-pane">
          <h2>预览</h2>
          {fieldKeys.map((key) => (
            <section key={key}>
              <h3>{fields[key]}</h3>
              {key === 'raw' ? (
                values.raw
              ) : (
                <div
                  className={'md-container eh-' + key}
                  dangerouslySetInnerHTML={{ __html: model.html(preview?.[key] ?? '') }}
                />
              )}
            </section>
          ))}
          {!create && ns && raw && <History key={ns + raw} model={model} namespace={ns} raw={raw} />}
        </section>
      </div>
      <footer>
        <button
          onClick={() => {
            setPreviewing(false);
            model.reset();
          }}
        >
          重置
        </button>
        <button className="mobile-preview" onClick={() => setPreviewing(!previewing)}>
          {previewing ? '编辑' : '预览'}
        </button>
        <small>{reason}</small>
        <button className="primary" disabled={!!reason || busy} onClick={() => void model.submit()}>
          {busy ? '提交中…' : '提交'}
        </button>
      </footer>
    </main>
  );
}
