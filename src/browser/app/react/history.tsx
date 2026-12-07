import { useEffect, useRef, useState } from 'react';
import type { Subscription } from 'rxjs';
import type { Jsonify } from 'type-fest';
import MarkdownIt from 'markdown-it';
import type { CommitHistory, NamespaceName, Signature } from '#shared/interfaces/ehtag';
import type { EditorModel } from '../editor/editor.component';
import { HttpErrorResponse } from '#browser/services/http';
import { Icon } from './icons';
import { notifications } from '#browser/services/notifications';

const markdown = new MarkdownIt({ html: false, linkify: true });
markdown.renderer.rules['link_open'] = (tokens, i, options, _env, renderer) => {
  tokens[i].attrSet('target', '_blank');
  tokens[i].attrSet('rel', 'noopener noreferrer');
  return renderer.renderToken(tokens, i, options);
};
function AuthorAvatar({ label, url }: { label: string; url?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="history-avatar" aria-hidden="true">
      {url && !failed ? (
        <img
          alt=""
          width="20"
          height="20"
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          src={url + '.png?size=48'}
        />
      ) : (
        <span className="history-avatar-fallback">{Array.from(label.trim())[0]?.toUpperCase() || '?'}</span>
      )}
    </span>
  );
}

function Identity({ person, avatar }: { person: Jsonify<Signature>; avatar?: boolean }) {
  const login = /^(?:\d+\+)?([^@]+)@users\.noreply\.github\.com$/i.exec(person.email)?.[1];
  const label = login || person.name || '未知作者';
  const url = login ? 'https://github.com/' + encodeURIComponent(login) : undefined;
  const content = (
    <>
      {avatar && <AuthorAvatar key={url || label} label={label} url={url} />}
      <span>{label}</span>
    </>
  );
  return url ? (
    <a className="history-identity" href={url} target="_blank" rel="noreferrer">
      {content}
    </a>
  ) : (
    <span className="history-identity" title={person.email}>
      {content}
    </span>
  );
}

export function History({ model, namespace, raw }: { model: EditorModel; namespace: NamespaceName; raw: string }) {
  const [state, setState] = useState<'idle' | 'loading' | 'success' | 'missing' | 'error'>('idle');
  const [history, setHistory] = useState<Jsonify<CommitHistory>>();
  const [message, setMessage] = useState('');
  const [openNotes, setOpenNotes] = useState<ReadonlySet<string>>(() => new Set());
  function toggleNote(sha: string) {
    setOpenNotes((open) => {
      const next = new Set(open);
      if (next.has(sha)) next.delete(sha);
      else next.add(sha);
      return next;
    });
  }
  const request = useRef<Subscription | undefined>(undefined);
  useEffect(() => () => request.current?.unsubscribe(), []);
  function load() {
    setState('loading');
    request.current = model.ehTagConnector.getBlame({ namespace, raw }).subscribe({
      next: (data) => {
        setHistory(data);
        setState('success');
      },
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 404) {
          setMessage((error.error as { message?: string })?.message || '条目不存在');
          setState('missing');
        } else setState('error');
      },
    });
  }
  return (
    <section className="history-panel">
      <header className="aside-heading">
        <Icon name="history" />
        <h2>编辑日志</h2>
        {(state === 'idle' || state === 'error') && (
          <button className="button" type="button" onClick={load}>
            {state === 'idle' ? '加载' : '重试'}
          </button>
        )}
      </header>
      {state === 'loading' && <p role="status">正在加载编辑日志</p>}
      {state === 'error' && <p role="alert">编辑日志加载失败，请重试。</p>}
      {state === 'missing' && <p role="status">{message}</p>}
      {history && (
        <>
          {!history.complete && <p>历史不完整，以下仅显示已取得的记录。</p>}
          {!history.commits.length && <p>{history.complete ? '暂无编辑日志。' : '暂未取得编辑日志。'}</p>}
          {history.commits.map((commit) => {
            const [subject, ...lines] = commit.message.trim().split('\n');
            const url = model.dbRepo.resolve('commit/' + commit.sha);
            const note = lines.join('\n').trim();
            const noteId = 'history-note-' + commit.sha;
            const noteOpen = openNotes.has(commit.sha);
            return (
              <article className="history-entry" key={commit.sha}>
                <div className="history-title">
                  <a href={url} target="_blank" rel="noreferrer">
                    {subject || '未填写提交说明'}
                  </a>
                  <div className="history-revision">
                    <a href={url} target="_blank" rel="noreferrer" title={commit.sha}>
                      {commit.sha.slice(0, 7)}
                    </a>
                    <button
                      className="icon-button"
                      type="button"
                      title="复制完整提交编号"
                      aria-label="复制完整提交编号"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(commit.sha);
                          notifications.show('已复制完整提交编号');
                        } catch {
                          notifications.show('复制失败，请手动复制提交编号');
                        }
                      }}
                    >
                      <Icon name="copy" />
                    </button>
                  </div>
                </div>
                <div className="history-meta">
                  <div className="history-byline">
                    <div className="history-person">
                      <Identity person={commit.author} avatar />
                      {(commit.committer.email !== commit.author.email ||
                        commit.committer.name !== commit.author.name) && (
                        <span className="history-committer">
                          由 <Identity person={commit.committer} /> 提交
                        </span>
                      )}
                    </div>
                    <time
                      dateTime={commit.committer.when}
                      title={'创作于 ' + new Date(commit.author.when).toLocaleString()}
                    >
                      {new Date(commit.committer.when).toLocaleString()}
                    </time>
                  </div>
                  {note && (
                    <button
                      className="icon-button history-note-toggle"
                      type="button"
                      aria-label="提交备注"
                      aria-expanded={noteOpen}
                      aria-controls={noteId}
                      title="提交备注"
                      onClick={() => toggleNote(commit.sha)}
                    >
                      <Icon name="more" />
                    </button>
                  )}
                </div>
                {note && (
                  <div
                    id={noteId}
                    className="history-note md-container"
                    hidden={!noteOpen}
                    dangerouslySetInnerHTML={{ __html: noteOpen ? markdown.render(note) : '' }}
                  />
                )}
              </article>
            );
          })}
        </>
      )}
    </section>
  );
}
