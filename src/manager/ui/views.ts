// Manager hub views: each returns an HTML string from the season state, so they can be
// tested without a browser. hub.ts puts them on the page and wires the buttons.
import type { BoxScore } from '../box';
import { overall, teamLabel, type Conference, type LeaguePack, type PackTeam } from '../pack';
import { gamesOn, isOver, isUserGame, standings, teamById, userGameToday, type SeasonState } from '../season';
import type { Game } from '../schedule';

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
const e = escapeHtml;

const CONF_LABEL: Record<Conference, string> = { East: '동부', West: '서부' };
const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
const SEASON_START = Date.UTC(2026, 9, 21);
const SEASON_SPAN_DAYS = 172;

/** The calendar date of a season day (opening night 21 October, last day in April). */
export function dayLabel(day: number, seasonDays = 82): string {
  const offset = seasonDays > 1 ? Math.round((day * SEASON_SPAN_DAYS) / (seasonDays - 1)) : 0;
  const d = new Date(SEASON_START + offset * 86400000);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${WEEKDAY[d.getUTCDay()]})`;
}
const seasonDays = (s: SeasonState) => (s.games.length ? s.games[s.games.length - 1].day + 1 : 1);
const label = (s: SeasonState, day: number) => dayLabel(day, seasonDays(s));

/** A team badge: the pack's logo, or the abbreviation on the team colours. */
export function badge(t: PackTeam, size = 28): string {
  if (t.logo) return `<img class="badge" src="${e(t.logo)}" alt="${e(t.abbr)}" width="${size}" height="${size}">`;
  return `<span class="badge" style="width:${size}px;height:${size}px;font-size:${Math.max(6, Math.round(size * 0.29))}px;border-width:${size < 30 ? 1 : 2}px;background:${e(t.color)};color:#fff;border-color:${e(t.trim)}">${e(t.abbr)}</span>`;
}

const teamOvr = (t: PackTeam) => Math.round(t.players.slice(0, 5).reduce((a, p) => a + overall(p), 0) / 5);
const pct = (x: number) => x.toFixed(3).replace(/^0/, '');
const avg = (v: number, gp: number) => (gp ? (v / gp).toFixed(1) : '-');

function record(s: SeasonState, id: string) {
  const r = standings(s).find((x) => x.teamId === id)!;
  return `${r.w}승 ${r.l}패`;
}

function place(s: SeasonState) {
  const t = teamById(s, s.userTeamId);
  const i = standings(s, t.conference).findIndex((x) => x.teamId === t.id);
  return { conf: CONF_LABEL[t.conference], n: i + 1 };
}

function seasonOverBanner(s: SeasonState) {
  if (!isOver(s)) return '';
  const p = place(s);
  return `<div class="banner">정규 시즌 종료 — ${p.conf} ${p.n}위</div>`;
}

export function packErrorsHtml(errors: string[]): string {
  return `<div class="errors"><h3>리그 팩을 불러오지 못했어요</h3><ul>${errors
    .slice(0, 30)
    .map((x) => `<li>${e(x)}</li>`)
    .join('')}</ul>${errors.length > 30 ? `<p>외 ${errors.length - 30}개</p>` : ''}</div>`;
}

export function teamPickHtml(pack: LeaguePack): string {
  const conf = (c: Conference) =>
    `<section><h3>${CONF_LABEL[c]}</h3><div class="grid">${pack.teams
      .filter((t) => t.conference === c)
      .map(
        (t) =>
          `<button class="team" data-team="${e(t.id)}" style="--tc:${e(t.color)}">${badge(t, 40)}<span class="nm"><b>${e(t.city)}</b><br>${e(t.name)}</span><span class="ovr">${teamOvr(t)}</span></button>`,
      )
      .join('')}</div></section>`;
  return `<div class="pick"><header><h2>맡을 팀을 고르세요</h2><p>${e(pack.name)} · ${pack.teams.length}팀 · 팀당 ${pack.gamesPerTeam}경기</p></header>${conf('East')}${conf('West')}</div>`;
}

export function standingsHtml(s: SeasonState, conference: Conference): string {
  const rows = standings(s, conference)
    .map((x, i) => {
      const t = teamById(s, x.teamId);
      const diff = x.w + x.l ? (x.pf - x.pa) / (x.w + x.l) : 0;
      return `<tr class="${x.teamId === s.userTeamId ? 'mine' : ''}${i === 5 || i === 9 ? ' cut' : ''}"><td>${i + 1}</td><td class="tn">${badge(t, 20)} ${e(teamLabel(t))}</td><td>${x.w}</td><td>${x.l}</td><td>${pct(x.pct)}</td><td>${x.gb ? x.gb.toFixed(1) : '-'}</td><td class="${diff >= 0 ? 'pos' : 'neg'}">${diff >= 0 ? '+' : ''}${diff.toFixed(1)}</td></tr>`;
    })
    .join('');
  return `${seasonOverBanner(s)}<h3>${CONF_LABEL[conference]}</h3><table class="tbl"><thead><tr><th>#</th><th>팀</th><th>승</th><th>패</th><th>승률</th><th>승차</th><th>득실</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function gameRow(s: SeasonState, g: Game): string {
  const home = g.homeId === s.userTeamId;
  const opp = teamById(s, home ? g.awayId : g.homeId);
  const r = s.results[g.id];
  let res = '';
  if (r) {
    const mine = home ? r.homePts : r.awayPts;
    const theirs = home ? r.awayPts : r.homePts;
    const win = mine > theirs;
    res = `<span class="${win ? 'w' : 'l'}">${win ? '승' : '패'}</span> ${mine} - ${theirs}${r.ot ? ` (${r.ot > 1 ? r.ot : ''}OT)` : ''} ${r.box ? `<button class="link" data-box="${e(g.id)}">박스스코어</button>` : ''}`;
  } else if (g.day === s.day) res = `<span class="today">오늘</span>`;
  return `<tr class="${g.day === s.day ? 'now' : ''}"><td>${label(s, g.day)}</td><td>${home ? '홈' : '원정'}</td><td class="tn">${badge(opp, 20)} ${home ? 'vs' : '@'} ${e(teamLabel(opp))}</td><td>${res}</td></tr>`;
}

/** The user team's games from `back` days ago to `days` days ahead. */
export function scheduleHtml(s: SeasonState, days: number, back = 0): string {
  const rows = s.games
    .filter((g) => isUserGame(s, g) && g.day >= s.day - back && g.day < s.day + days)
    .map((g) => gameRow(s, g))
    .join('');
  return `<table class="tbl"><thead><tr><th>날짜</th><th></th><th>상대</th><th>결과</th></tr></thead><tbody>${rows || '<tr><td colspan="4">남은 경기가 없어요</td></tr>'}</tbody></table>`;
}

export function rosterHtml(s: SeasonState): string {
  const t = teamById(s, s.userTeamId);
  const rows = t.players
    .map((p, i) => {
      const x = s.totals[p.id];
      const gp = x?.gp ?? 0;
      return `<tr class="${i < 5 ? 'starter' : ''}"><td>${p.num}</td><td class="tn">${e(p.name)}</td><td>${p.pos}</td><td>${p.age}</td><td>${Math.round(p.heightM * 100)}</td><td><b>${overall(p)}</b></td><td>${gp}</td><td>${x ? avg(x.secs / 60, gp) : '-'}</td><td>${x ? avg(x.pts, gp) : '-'}</td><td>${x ? avg(x.reb, gp) : '-'}</td><td>${x ? avg(x.ast, gp) : '-'}</td><td>${x && x.fga ? ((x.fgm / x.fga) * 100).toFixed(1) : '-'}</td></tr>`;
    })
    .join('');
  return `<table class="tbl"><thead><tr><th>#</th><th>이름</th><th>포지션</th><th>나이</th><th>키</th><th>OVR</th><th>경기</th><th>분</th><th>득점</th><th>리바</th><th>어시</th><th>야투%</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function boxTable(s: SeasonState, b: BoxScore['home']): string {
  const t = teamById(s, b.teamId);
  const name = new Map(t.players.map((p) => [p.id, p.name]));
  const rows = b.lines
    .filter((l) => l.secs > 0)
    .map(
      (l) =>
        `<tr><td class="tn">${e(name.get(l.playerId) ?? l.playerId)}</td><td>${Math.round(l.secs / 60)}</td><td><b>${l.pts}</b></td><td>${l.reb}</td><td>${l.ast}</td><td>${l.fgm}-${l.fga}</td><td>${l.tpm}-${l.tpa}</td><td>${l.ftm}-${l.fta}</td><td>${l.stl}</td><td>${l.tov}</td><td>${l.pf}</td></tr>`,
    )
    .join('');
  return `<h4>${badge(t, 20)} ${e(teamLabel(t))} ${b.pts}</h4><table class="tbl"><thead><tr><th>선수</th><th>분</th><th>득점</th><th>리바</th><th>어시</th><th>야투</th><th>3점</th><th>자유투</th><th>스틸</th><th>실책</th><th>파울</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export function boxHtml(s: SeasonState, gameId: string): string {
  const b = s.results[gameId]?.box;
  if (!b) return '<p>이 경기는 박스스코어 기록이 없어요</p>';
  return `<div class="box">${boxTable(s, b.away)}${boxTable(s, b.home)}</div>`;
}

/** News items from the user team's recent games (newest first). */
function news(s: SeasonState): string[] {
  const out: string[] = [];
  const mine = s.games.filter((g) => isUserGame(s, g) && s.results[g.id]?.box).slice(-6).reverse();
  for (const g of mine) {
    const r = s.results[g.id];
    const b = r.box!;
    const side = g.homeId === s.userTeamId ? b.home : b.away;
    const opp = teamById(s, g.homeId === s.userTeamId ? g.awayId : g.homeId);
    const theirs = side === b.home ? b.away.pts : b.home.pts;
    const win = side.pts > theirs;
    const top = [...side.lines].sort((x, y) => y.pts - x.pts)[0];
    const who = teamById(s, s.userTeamId).players.find((p) => p.id === top.playerId)?.name ?? '';
    out.push(
      `<b>${label(s, g.day)}</b> ${e(opp.name)}전 ${win ? '승리' : '패배'} (${side.pts}-${theirs}). ${e(who)} ${top.pts}득점 ${top.reb}리바운드 ${top.ast}어시스트.`,
    );
  }
  return out;
}

export function homeHtml(s: SeasonState): string {
  const t = teamById(s, s.userTeamId);
  const g = userGameToday(s);
  let next = '';
  if (g) {
    const home = g.homeId === s.userTeamId;
    const opp = teamById(s, home ? g.awayId : g.homeId);
    next = `<div class="card next"><h3>오늘 경기 · ${label(s, s.day)}</h3><div class="vs">${badge(t, 56)}<span>${home ? 'vs' : '@'}</span>${badge(opp, 56)}</div><p>${e(teamLabel(opp))} · ${record(s, opp.id)}</p><div class="acts"><a class="btn primary" href="/match.html?game=${encodeURIComponent(g.id)}" data-watch="${e(g.id)}">관전하기</a><button class="btn" data-action="sim-today">빠른 진행</button></div></div>`;
  } else if (isOver(s)) next = `<div class="card next">${seasonOverBanner(s)}<button class="btn" data-action="new-season">새 시즌</button></div>`;
  const p = place(s);
  const conf = standings(s, t.conference);
  const idx = conf.findIndex((x) => x.teamId === t.id);
  const near = conf.slice(Math.max(0, idx - 2), idx + 3);
  const mini = near
    .map((x) => {
      const tt = teamById(s, x.teamId);
      return `<tr class="${x.teamId === t.id ? 'mine' : ''}"><td>${conf.indexOf(x) + 1}</td><td class="tn">${badge(tt, 18)} ${e(tt.name)}</td><td>${x.w}-${x.l}</td></tr>`;
    })
    .join('');
  const leaders = t.players
    .map((pl) => ({ pl, x: s.totals[pl.id] }))
    .filter((y) => y.x && y.x.gp)
    .sort((a, b) => b.x!.pts / b.x!.gp - a.x!.pts / a.x!.gp)
    .slice(0, 3)
    .map((y) => `<li>${e(y.pl.name)} <b>${avg(y.x!.pts, y.x!.gp)}</b>점 · ${avg(y.x!.reb, y.x!.gp)}리바 · ${avg(y.x!.ast, y.x!.gp)}어시</li>`)
    .join('');
  const items = news(s);
  return `<div class="dash">${next}<div class="card"><h3>${p.conf} ${p.n}위 · ${record(s, t.id)}</h3><table class="tbl mini"><tbody>${mini}</tbody></table></div><div class="card"><h3>팀 득점 선두</h3><ul class="leaders">${leaders || '<li>아직 경기 기록이 없어요</li>'}</ul></div><div class="card wide"><h3>뉴스</h3><ul class="news">${items.length ? items.map((x) => `<li>${x}</li>`).join('') : '<li>시즌 개막을 앞두고 있어요. 첫 경기를 준비하세요.</li>'}</ul></div><div class="card wide"><h3>다가오는 일정</h3>${scheduleHtml(s, 5)}</div></div>`;
}

/** Today's games around the league, for the sidebar ticker. */
export function todayHtml(s: SeasonState): string {
  const gs = gamesOn(s, s.day - 1);
  if (!gs.length) return '';
  return `<h4>전날 결과</h4><ul class="ticker">${gs
    .map((g) => {
      const r = s.results[g.id];
      if (!r) return '';
      const h = teamById(s, g.homeId);
      const a = teamById(s, g.awayId);
      return `<li class="${isUserGame(s, g) ? 'mine' : ''}"><span>${e(a.abbr)} ${r.awayPts}</span><span>${r.homePts} ${e(h.abbr)}</span></li>`;
    })
    .join('')}</ul>`;
}
