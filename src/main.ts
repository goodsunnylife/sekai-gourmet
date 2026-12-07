import './style.css';
import { requestPersist } from './db.ts';
import { revokeBlobUrls } from './util.ts';
import { renderCandidateForm, renderCandidateList } from './views/candidates.ts';
import { renderMap } from './views/map.ts';
import { renderSearch } from './views/search.ts';
import { renderSettings } from './views/settings.ts';
import { renderVisitDetail, renderVisitForm, renderVisitList } from './views/visits.ts';

const app = document.querySelector<HTMLDivElement>('#app')!;

app.innerHTML = `
  <main id="view"></main>
  <nav class="tabs">
    <a href="#/map" data-tab="map"><span>🗺️</span>地図</a>
    <a href="#/visits" data-tab="visit"><span>🍽️</span>記録</a>
    <a href="#/candidates" data-tab="candidate"><span>⭐</span>候補</a>
    <a href="#/search" data-tab="search"><span>🔍</span>検索</a>
    <a href="#/settings" data-tab="settings"><span>⚙️</span>設定</a>
  </nav>`;
const view = app.querySelector<HTMLElement>('#view')!;

async function route(): Promise<void> {
  revokeBlobUrls();
  const [path, query = ''] = location.hash.replace(/^#/, '').split('?');
  const params = new URLSearchParams(query);
  const seg = path.split('/').filter(Boolean);
  const tab = seg[0] ?? 'map';
  app.querySelectorAll<HTMLAnchorElement>('.tabs a').forEach((a) => a.classList.toggle('active', tab.startsWith(a.dataset.tab!)));
  window.scrollTo(0, 0);

  if (tab === 'visits') return renderVisitList(view);
  if (tab === 'visit' && seg[1] === 'new') return renderVisitForm(view, undefined, params.get('from') ?? undefined, params.has('prefill'));
  if (tab === 'visit' && seg[2] === 'edit') return renderVisitForm(view, seg[1]);
  if (tab === 'visit' && seg[1]) return renderVisitDetail(view, seg[1]);
  if (tab === 'candidates') return renderCandidateList(view);
  if (tab === 'candidate' && seg[1] === 'new') return renderCandidateForm(view, undefined, params.has('prefill'));
  if (tab === 'candidate' && seg[2] === 'edit') return renderCandidateForm(view, seg[1]);
  if (tab === 'settings') return renderSettings(view);
  if (tab === 'search') return renderSearch(view);
  return renderMap(view, params.get('c') ?? undefined);
}

window.addEventListener('hashchange', route);
if (!location.hash) location.hash = '#/map';
else route();
requestPersist();

// オフラインでも開けるよう Service Worker を登録（本番ビルドのみ）
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
