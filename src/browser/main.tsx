import { createRoot } from 'react-dom/client';
import { useState, type ReactNode, type MouseEvent } from 'react';
import { switchMap, of } from 'rxjs';
import 'lazysizes';
import './styles/index.scss';
import { Catalog, Navigation, InvalidNamespace, useStream } from './app/react/workspace';
import { Icon } from './app/react/icons';
import { ThemePicker } from './app/react/theme';
import { EditorView } from './app/react/editor';
import { ListModel } from './app/list/list.component';
import { EditorModel } from './app/editor/editor.component';
import { MarkPipe } from './app/shared/pipe/mark.pipe';
import { RouteService, resolveRoute, openRoute } from './services/route.service';
import { HttpClient } from './services/http';
import { LocalStorageService } from './services/local-storage.service';
import { DebugService } from './services/debug.service';
import { ApiEndpointService } from './services/api-endpoint.service';
import { GithubReleaseService } from './services/github-release.service';
import { GithubOauthService } from './services/github-oauth.service';
import { CacheService } from './services/cache.service';
import { DbRepoService } from './services/db-repo.service';
import { EhTagConnectorService } from './services/eh-tag-connector.service';
import { TitleService } from './services/title.service';
import { notifications } from './services/notifications';
import { environment } from './environments/environment';

const debug = new DebugService();
const storage = new LocalStorageService(debug);
const http = new HttpClient(storage);
const endpoints = new ApiEndpointService();
const release = new GithubReleaseService(http, endpoints, debug, new CacheService());
const github = new GithubOauthService(http, endpoints, storage);
const connector = new EhTagConnectorService(http, endpoints, release, storage);
const repo = new DbRepoService();
const mark = new MarkPipe();
const title = new TitleService();
const userInfo = github.tokenChange.pipe(switchMap((token) => (token ? github.getCurrentUser() : of(undefined))));

function Account() {
  const user = useStream(userInfo, undefined);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState(false);
  function login() {
    setBusy(true);
    github.logInIfNeeded().subscribe({
      next: (loggedIn) => {
        if (loggedIn) release.refresh();
      },
      error: (error: Error) => {
        setBusy(false);
        notifications.show(error.message);
      },
      complete: () => setBusy(false),
    });
  }
  return (
    <aside className="account">
      {user ? (
        <>
          <button className="button" type="button" aria-expanded={opened} onClick={() => setOpened(!opened)}>
            {user.avatar_url && <img alt="" src={user.avatar_url} />} {user.name || user.login}
          </button>
          {opened && (
            <div className="account-menu">
              <a href={github.reviewUrl} target="_blank" rel="noreferrer">
                管理链接
              </a>
              <button
                onClick={() => {
                  github.logOut();
                  setOpened(false);
                }}
              >
                退出登录
              </button>
            </div>
          )}
        </>
      ) : (
        <button className="button account-login" type="button" disabled={busy} onClick={login}>
          <Icon name="login" />
          {busy ? '正在登录' : '登录'}
        </button>
      )}
    </aside>
  );
}
function Shell({ children, isCatalog }: { children: ReactNode; isCatalog: boolean }) {
  const notice = useStream(notifications.current, null);
  function follow(e: MouseEvent) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    const link = e.target instanceof Element ? e.target.closest('a[data-workspace-link]') : null;
    if (!(link instanceof HTMLAnchorElement) || link.origin !== location.origin) return;
    e.preventDefault();
    openRoute(new URL(link.href));
  }
  return (
    <div className="shell" onClick={follow}>
      <header className="app-nav">
        <div className="nav-inner">
          <Navigation back={() => history.back()} repository={repo.root} isCatalog={isCatalog} />
          <ThemePicker />
          <Account />
        </div>
      </header>
      <div className="page-content">{children}</div>
      {notice && (
        <aside className="notice" role="status">
          {notice.message}
          <button
            onClick={() => {
              notifications.current.next(null);
              notice.retry?.();
            }}
          >
            {notice.retry ? '重试' : '关闭'}
          </button>
        </aside>
      )}
    </div>
  );
}
const root = createRoot(document.getElementById('root')!);
let active: RouteService | undefined;
function renderRoute() {
  const route = resolveRoute(new URL(location.href));
  // A virtual list has no target DOM row until its data is ready. Restore its anchor in the list instead.
  history.scrollRestoration = route.page === 'list' ? 'manual' : 'auto';
  if (route.url.href !== location.href) history.replaceState(null, '', route.url);
  if (active?.current.value.url.pathname === route.url.pathname) {
    active.current.next(route);
    return;
  }
  active?.close();
  active = new RouteService(route);
  let content: ReactNode;
  if (route.page === 'list') {
    const model = new ListModel(mark, release, active, debug, title);
    model.init();
    content = <Catalog key={route.url.pathname} model={model} />;
  } else if (route.page === 'edit') {
    const model = new EditorModel(mark, connector, github, debug, release, active, title, repo);
    model.init();
    content = <EditorView key={route.url.pathname} model={model} />;
  } else {
    title.title = '无法识别的命名空间';
    content = <InvalidNamespace />;
  }
  root.render(<Shell isCatalog={route.page === 'list'}>{content}</Shell>);
}
window.addEventListener('popstate', renderRoute);
renderRoute();
connector.updateHash().subscribe({ error: (error) => debug.error(error) });
if (environment.production && 'serviceWorker' in navigator) {
  window.addEventListener(
    'load',
    () => void navigator.serviceWorker.register('/ngsw-worker.js').catch((error) => debug.error(error)),
  );
}
