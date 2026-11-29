// @vitest-environment jsdom
import { createDefaultPack } from '../../src/manager/defaultPack';
import { advanceDay, isOver, newSeason, userGameToday } from '../../src/manager/season';
import { boxHtml, dayLabel, escapeHtml, homeHtml, packErrorsHtml, rosterHtml, scheduleHtml, standingsHtml, teamPickHtml } from '../../src/manager/ui/views';

const P = createDefaultPack(1);
const user = P.teams[0];

test('standings table lists the 15 teams of the conference, user team highlighted once', () => {
  const s = newSeason(P, user.id, 1);
  advanceDay(s);
  document.body.innerHTML = standingsHtml(s, user.conference);
  expect(document.querySelectorAll('tbody tr')).toHaveLength(15);
  expect(document.querySelectorAll('tr.mine')).toHaveLength(1);
});

test('schedule shows only the user team and the score of played games', () => {
  const s = newSeason(P, user.id, 1);
  advanceDay(s);
  document.body.innerHTML = scheduleHtml(s, 3, 1);
  const rows = [...document.querySelectorAll('tbody tr')];
  expect(rows).toHaveLength(4);
  expect(rows[0].textContent).toMatch(/\d+\s*-\s*\d+/);
  expect(rows[0].querySelector('[data-box]')).not.toBeNull();
  expect(rows[1].textContent).not.toMatch(/\d+\s*-\s*\d+/);
});

test('team pick shows a logo image only when the pack gives one', () => {
  const p = structuredClone(P);
  p.teams[0].logo = 'logos/a.svg';
  document.body.innerHTML = teamPickHtml(p);
  expect(document.querySelectorAll('img')).toHaveLength(1);
  expect(document.querySelectorAll('.team[data-team]')).toHaveLength(30);
  expect(document.body.textContent).toContain('동부');
  expect(document.body.textContent).toContain('서부');
});

test('pack errors are listed and names are escaped', () => {
  document.body.innerHTML = packErrorsHtml(['팀 3(ABC): 선수가 5명보다 적어요', '<b>x</b>']);
  expect(document.body.textContent).toContain('5명보다 적어요');
  expect(document.querySelector('b')).toBeNull();
  expect(escapeHtml(`<a href="x">&'`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;');
});

test('roster lists all 15 players with per-game averages', () => {
  const s = newSeason(P, user.id, 1);
  for (let i = 0; i < 3; i++) advanceDay(s);
  document.body.innerHTML = rosterHtml(s);
  expect(document.querySelectorAll('tbody tr')).toHaveLength(15);
  expect(document.body.textContent).toContain(user.players[0].name);
});

test('home shows the next game and, on a match day, the watch / quick-sim choice', () => {
  const s = newSeason(P, user.id, 1);
  document.body.innerHTML = homeHtml(s);
  const g = userGameToday(s)!;
  expect(document.querySelector(`[data-watch="${g.id}"]`)).not.toBeNull();
  expect(document.querySelector('[data-action="sim-today"]')).not.toBeNull();
});

test('box score of a played user game lists both teams', () => {
  const s = newSeason(P, user.id, 1);
  const g = userGameToday(s)!;
  advanceDay(s);
  document.body.innerHTML = boxHtml(s, g.id);
  expect(document.querySelectorAll('table')).toHaveLength(2);
  expect(boxHtml(s, 'nope')).toContain('기록이 없어요');
});

test('season-over banner names the conference place', () => {
  const s = newSeason(P, user.id, 2);
  while (!isOver(s)) advanceDay(s);
  document.body.innerHTML = standingsHtml(s, user.conference);
  expect(document.body.textContent).toMatch(/정규 시즌 종료 — (동부|서부) \d+위/);
  document.body.innerHTML = homeHtml(s);
  expect(document.body.textContent).toMatch(/정규 시즌 종료/);
});

test('day labels are dates through the season', () => {
  expect(dayLabel(0)).toBe('10월 21일 (수)');
  expect(dayLabel(81)).toMatch(/^4월 \d+일/);
});
