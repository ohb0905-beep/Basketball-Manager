// The manager hub (manager.html): pick a team, then run the season from a Football
// Manager-style desk: sidebar, "continue" button, dashboard, schedule, standings, roster.
import './hub.css';
import { createDefaultPack } from '../defaultPack';
import { teamLabel, validatePack, type Conference, type LeaguePack } from '../pack';
import { clearSeason, loadSeason, saveSeason, type Store } from '../save';
import { advanceDay, advanceToNextUserGame, isOver, newSeason, standings, teamById, userGameToday, type SeasonState } from '../season';
import { badge, boxHtml, dayLabel, escapeHtml, homeHtml, packErrorsHtml, rosterHtml, scheduleHtml, standingsHtml, teamPickHtml, todayHtml } from './views';

type Tab = 'home' | 'schedule' | 'standings' | 'roster';
const TABS: [Tab, string][] = [
  ['home', '홈'],
  ['schedule', '일정'],
  ['standings', '순위'],
  ['roster', '로스터'],
];

const memoryStore = (): Store => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
};
const store: Store = (() => {
  try {
    localStorage.getItem('bm.probe');
    return localStorage;
  } catch {
    return memoryStore();
  }
})();

const root = document.getElementById('app')!;
let season: SeasonState | null = loadSeason(store);
let tab: Tab = 'home';
let conf: Conference | null = null;
let pickPack: LeaguePack = createDefaultPack(20261021);
let pickErrors: string[] = [];
let saveFailed = false;
let newArmedUntil = 0;

function save() {
  if (season) saveFailed = !saveSeason(store, season);
}

function render() {
  try {
    renderInner();
  } catch (err) {
    // A save this code cannot draw: start over rather than leave a blank page.
    console.error(err);
    season = null;
    clearSeason(store);
    renderPick();
  }
}

function renderInner() {
  if (!season) return renderPick();
  const s = season;
  const t = teamById(s, s.userTeamId);
  const rec = standings(s).find((x) => x.teamId === t.id)!;
  const today = userGameToday(s);
  const body =
    tab === 'home'
      ? homeHtml(s)
      : tab === 'schedule'
        ? `<h2>일정</h2>${scheduleHtml(s, 100, 100)}`
        : tab === 'standings'
          ? `<h2>순위</h2><div class="seg">${(['East', 'West'] as const).map((c) => `<button data-conf="${c}" class="${(conf ?? t.conference) === c ? 'on' : ''}">${c === 'East' ? '동부' : '서부'}</button>`).join('')}</div>${standingsHtml(s, conf ?? t.conference)}`
          : `<h2>로스터</h2>${rosterHtml(s)}`;
  root.innerHTML = `
    <aside class="side" style="--tc:${escapeHtml(t.color)};--tt:${escapeHtml(t.trim)}">
      <div class="club">${badge(t, 44)}<div><b>${escapeHtml(t.city)}</b><span>${escapeHtml(t.name)}</span></div></div>
      <nav>${TABS.map(([id, name]) => `<button data-tab="${id}" class="${tab === id ? 'on' : ''}">${name}</button>`).join('')}</nav>
      <div class="ticker-wrap">${todayHtml(s)}</div>
      <div class="foot"><button class="link" data-action="new-season">${Date.now() < newArmedUntil ? '한 번 더 누르면 지금 시즌이 지워져요' : '새 시즌 시작'}</button></div>
    </aside>
    <main>
      <header class="top">
        <div class="date">${isOver(s) ? '시즌 종료' : dayLabel(s.day, s.games[s.games.length - 1].day + 1)}<span>${rec.w}승 ${rec.l}패</span></div>
        ${saveFailed ? '<div class="warn">저장 공간에 쓸 수 없어요. 이 창을 닫으면 진행이 사라져요.</div>' : ''}
        <div class="go">
          <button class="btn" data-action="week" ${isOver(s) ? 'disabled' : ''}>일주일 진행</button>
          <button class="btn continue" data-action="continue" ${isOver(s) ? 'disabled' : ''}>${today ? '경기일 ▶' : '계속 ▶'}</button>
        </div>
      </header>
      <section class="view">${body}</section>
    </main>
    <div class="modal" id="modal" hidden><div class="sheet"><button class="close" data-action="close">✕</button><div id="modalBody"></div></div></div>`;
}

function renderPick() {
  root.innerHTML = `<div class="pickwrap">
    <h1>감독실</h1>
    ${pickErrors.length ? packErrorsHtml(pickErrors) : ''}
    ${teamPickHtml(pickPack)}
    <div class="packrow">
      <label class="btn">리그 팩 불러오기 (.json)<input type="file" accept=".json,application/json" id="packFile" hidden></label>
      ${pickPack.id !== 'default' ? '<button class="link" data-action="default-pack">기본 리그로 돌아가기</button>' : ''}
    </div>
  </div>`;
  const input = document.getElementById('packFile') as HTMLInputElement;
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    let raw: unknown;
    try {
      raw = JSON.parse(await file.text());
    } catch {
      pickErrors = ['JSON 파일을 읽을 수 없어요 (형식이 깨졌어요)'];
      return renderPick();
    }
    const v = validatePack(raw);
    if (v.ok) {
      pickPack = v.pack;
      pickErrors = [];
    } else pickErrors = v.errors;
    renderPick();
  });
}

function showModal(html: string) {
  const m = document.getElementById('modal');
  if (!m) return;
  document.getElementById('modalBody')!.innerHTML = html;
  m.hidden = false;
}

function matchDayModal(s: SeasonState) {
  const g = userGameToday(s)!;
  const home = g.homeId === s.userTeamId;
  const opp = teamById(s, home ? g.awayId : g.homeId);
  showModal(`<h3>경기일</h3><p>${home ? '홈' : '원정'} · ${escapeHtml(teamLabel(opp))}</p>
    <div class="acts"><a class="btn primary" href="/match.html?game=${encodeURIComponent(g.id)}">관전하기</a><button class="btn" data-action="sim-today">빠른 진행</button></div>`);
}

root.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>('[data-tab],[data-action],[data-team],[data-conf],[data-box]');
  if (!el) return;
  if (el.dataset.team) {
    season = newSeason(pickPack, el.dataset.team, Date.now() % 2 ** 31);
    tab = 'home';
    save();
    return render();
  }
  if (el.dataset.tab) {
    tab = el.dataset.tab as Tab;
    return render();
  }
  if (el.dataset.conf) {
    conf = el.dataset.conf as Conference;
    return render();
  }
  if (el.dataset.box && season) return showModal(boxHtml(season, el.dataset.box));
  const s = season;
  switch (el.dataset.action) {
    case 'close':
      document.getElementById('modal')!.hidden = true;
      return;
    case 'default-pack':
      pickPack = createDefaultPack(20261021);
      pickErrors = [];
      return renderPick();
    case 'new-season':
      if (s && !isOver(s) && Date.now() >= newArmedUntil) {
        // Asked in the page (no browser dialog): a second click within 4 s confirms.
        newArmedUntil = Date.now() + 4000;
        setTimeout(render, 4100);
        return render();
      }
      newArmedUntil = 0;
      season = null;
      clearSeason(store);
      return render();
    case 'continue':
      if (!s) return;
      if (userGameToday(s)) return matchDayModal(s);
      advanceToNextUserGame(s);
      break;
    case 'sim-today':
      if (!s) return;
      advanceDay(s);
      break;
    case 'week':
      if (!s) return;
      for (let i = 0; i < 7 && !isOver(s); i++) advanceDay(s);
      break;
    default:
      return;
  }
  save();
  render();
});


// Back from the match view in another tab or via history: pick up the newest save.
addEventListener('pageshow', () => {
  const fresh = loadSeason(store);
  if (fresh) season = fresh;
  render();
});
addEventListener('storage', (ev) => {
  if (ev.key && ev.key.startsWith('bm.save')) {
    season = loadSeason(store);
    render();
  }
});
render();
