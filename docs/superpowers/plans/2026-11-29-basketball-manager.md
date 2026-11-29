# 농구 감독모드 (Basketball Manager) — 프로젝트 점검과 개발 계획

작성일: 2026-11-29 (개정 1: NBA 전체 리그, 공개 웹 게임 방향 반영) · 대상 폴더: `C:\Users\ohb09\Desktop\클로두` (브랜치 `spike/match-view`)

이 문서는 세 부분으로 되어 있어요.

1. **프로젝트 점검**: 지금 있는 것, 감독모드에 바로 쓸 수 있는 것, 막히는 것
2. **로드맵**: NBA 30개 구단 감독모드를 일곱 단계로 나눈 큰 그림 (단계마다 따로 계획을 세워요)
3. **1단계 구현 계획**: 바로 시작할 수 있는 작업 단위 계획 (superpowers 형식)

> **목표 (bin, 2026-11-29):** NBA를 배경으로, 공식 선수 이름·팀 로고·경기장 로고를 쓰고, NBA 전체 선수 명단을 모든 팀에 적용하고, 모든 구단의 경기장을 만든다. 비공식·비상업 웹 게임으로 공개하고, 너무 무거우면 앱 배포도 고려한다.
>
> **결정 (bin, 2026-11-29): 데이터 팩 분리.** 게임은 팀·선수·로고·경기장 정보를 전부 "리그 팩" 파일에서 읽어요.
> - **공개 버전**에는 실제 구단을 연상시키는 가상의 30팀과 가상 선수가 들어간 **기본 팩**이 들어가요. 연고 도시, 동·서부 소속, 팀 색, 선수의 포지션·체격·플레이 스타일은 실제와 비슷하게 맞추고, 팀 별명·로고·선수 이름은 새로 지어요.
> - **실제 NBA 팩**(공식 이름·로고)은 따로 배포하고, 각자 PC에서 감독실의 "리그 팩 불러오기"로 적용해요.
> - 주의할 점(법률 자문 아님): 가상 팀의 별명이나 로고가 실제와 거의 같으면(철자 한두 글자만 바꾸는 식) 상표 문제가 그대로 남아요. 또 실제 팩을 공개적으로 배포하면 그 팩 자체가 상표 사용이 돼요. 그래서 팩은 게임 사이트와 분리해서 배포하는 방식을 7단계에서 정해요.

---

## 1. 프로젝트 점검

### 1.1 지금 있는 것

| 영역 | 파일 | 상태 |
|---|---|---|
| 경기장 | `pipeline/blender/*`, `src/scene/*`, `src/court/spec.ts`, `pipeline/bowl.json` | 완성 (Chase Center 1곳). Blender 절차 생성 + Cycles 라이트맵, 바닥 반사, 블룸 |
| 1인칭 체험 | `src/main.ts`, `src/player`, `src/ball`, `src/physics` | 완성. Rapier 물리, 힘 조절 슛 |
| 5대5 경기 엔진 | `src/match/engine.ts` (1,987줄) | **스파이크.** 3D 좌표 위에서 1/120초 스텝으로 도는 물리 기반 시뮬레이션. 드리블·패스 4종·픽앤롤·포스트업·컨테스트·박스아웃·파울/자유투·보너스·체력·교체·6반칙 퇴장 |
| 경기 관전 화면 | `match.html`, `src/match/main.ts` (550줄) | **스파이크.** FM 스타일 중계 카메라, 이름표, 스코어버그, 문자중계, 박스스코어, 배속(1~8x), 교체 패널, 픽앤롤 수비 전술, 자동 교체 ON/OFF |
| 동작 | `src/match/moves/*`, `avatars.ts`, `demo.ts` | 손으로 키잉한 동작 27종 + 기술 시연 모드 |
| 로스터 | `src/match/roster.ts` | 가상의 두 팀(GSW, VIS), 팀당 10명, 능력치 7개(three, mid, inside, pass, reb, speed, def) |
| 테스트 | `tests/*.test.ts` (19개 파일) | vitest. `match.test.ts`에 풀경기·교체·파울·슛 분포 테스트 |

### 1.2 감독모드에 바로 쓸 수 있는 것

- **`Match`는 이미 "감독이 개입하는" 구조예요.** `coverage`(수비 전술), `queueSub()`(다음 데드볼 교체), `autoSubs`(AI 코치), `state(def)`(선수별 스탯·체력·출전 시간)가 공개돼 있어요.
- `Match`는 공(`BallBody`)만 받으면 3D 없이 돌아가요. 테스트의 `simpleBall()`로 헤드리스 풀경기가 이미 돌고 있어요.
- `TeamDef`/`PlayerDef`/`Ratings` 타입은 리그 데이터의 출발점으로 그대로 쓸 수 있어요.
- 경기장 파이프라인이 처음부터 "절차 생성 + 치수 단일 원본(`spec.ts` → `spec.json`)"이라 경기장별 설정 파일로 늘리기 좋은 구조예요.

### 1.3 막히는 것과 위험

1. **실제 NBA 상표와 공개 배포.** NBA 로고·팀 이름·경기장 디자인은 NBA의 상표이고, 선수 이름과 얼굴은 선수 본인과 선수협(NBPA)의 권리예요. 비상업용이어도 공개하면 경고장이나 호스팅 삭제를 받을 수 있어요(법률 자문은 아니에요). 지금 README와 Chase Center 설계 문서는 "공개 금지"로 되어 있어서, 공개 방식이 정해지면 같이 고쳐야 해요.
2. **선수 명단 출처.** stats.nba.com, Basketball-Reference 같은 곳은 이용약관에서 자동 수집이나 재배포를 제한해요. 어디서 데이터를 가져올지 2단계에서 정해야 해요.
3. **리그 규모에 비해 경기 엔진이 무거워요.** 한 경기가 약 35만 스텝이에요. NBA 정규 시즌은 1,230경기라서, 다른 팀 경기는 **확률 기반 빠른 시뮬레이션(quick sim)** 으로 돌려야 해요.
4. **웹에 올리기엔 경기장이 너무 커요.** `pipeline/out/chase_center.raw.glb`가 압축 전 138MB예요. 경기장 30개를 웹에서 쓰려면 경기장당 용량 예산을 정하고(목표 30MB 이하), 고른 경기장만 불러와야 해요.
5. **스파이크 코드예요.** `engine.ts`, `main.ts`, `roster.ts`, `demo.ts`가 모두 `// SPIKE:`이고 `spike/match-view` 브랜치에만 있어요. `engine.ts`는 2천 줄 한 파일이에요. 1단계는 엔진을 건드리지 않고 옆에 새 모듈을 붙여요.
6. **관전 화면이 팀과 경기장을 고정으로 불러와요.** `src/match/main.ts`가 `HOME`, `AWAY`, `/assets/chase_center.glb`를 직접 써요.
7. **저장이 없고, 빌드가 단일 페이지예요.** `vite.config.ts`에 `build.rollupOptions.input`이 없어서 `npm run build`는 `index.html`만 묶어요.
8. **저장 용량.** `localStorage`는 보통 5MB 한도예요. 1,230경기의 전체 박스스코어를 다 저장하면 넘을 수 있어요. 내 팀 경기만 전체 박스스코어를 남기고, 나머지는 점수와 시즌 누적만 저장해요.

---

## 2. 로드맵

각 단계는 그것만으로 돌아가고 테스트할 수 있는 결과물을 내요. 1단계만 아래에 자세히 계획했고, 나머지는 시작할 때 따로 계획을 세워요.

| 단계 | 이름 | 끝나면 할 수 있는 것 |
|---|---|---|
| **1** | **시즌 코어 + 리그 팩 구조** | 리그 팩(팀·선수·로고·경기장 정보 JSON)을 불러와 30팀 82경기 시즌을 하루씩 진행하고, 동·서부 순위와 기록을 보고, 내 팀 경기는 3D로 관전하면 결과가 반영됨. 저장/불러오기 |
| 2 | 실제 NBA 리그 팩 | 데이터 출처 결정 → 명단·키·포지션·지난 시즌 기록으로 팩을 만드는 로컬 도구(`tools/league-pack`), 기록 → 능력치 변환, 팀 로고·색 연결 |
| 3 | 팀 운영 | 선발·로테이션(출전 시간 목표), 공격·수비 전술 프리셋(페이스, 3점 비중, 픽앤롤 대응)이 quick sim과 3D 경기 양쪽에 반영 |
| 4 | 경기장 30개 | 경기장 설정 파일(`pipeline/arenas/<id>.json`: 좌석 링 구성, 색, 전광판, 코트 그래픽)로 공통 생성기를 돌리고, 경기장별 특징은 설정으로 표현. 웹 용량 예산(KTX2·Meshopt, 경기장당 30MB 이하), 홈팀 경기장만 지연 로딩 |
| 5 | 시즌 순환 | 나이·잠재력·성장, 부상, 플레이인·플레이오프, 은퇴·드래프트, 다음 시즌 |
| 6 | 이적 시장 | 계약·연봉·샐러리캡, 트레이드(AI 평가), FA 영입 |
| 7 | 정리와 배포 | `engine.ts` 분리, quick sim과 3D 엔진의 결과 분포 보정, 공개 빌드 구성(어떤 팩을 넣을지), 웹 호스팅. 너무 무거우면 앱 패키징(Tauri 또는 Capacitor) 검토 |

### 가정한 요구사항 (1단계의 spec 역할)

- 팀, 선수, 로고 경로, 경기장 id는 모두 **리그 팩**에서 읽어요. 코드에는 특정 팀 이름이 들어가지 않아요.
- 저장소와 공개 빌드에는 **기본 팩**(실제 구단을 연상시키는 가상의 30팀, 동·서부 각 15팀)이 들어가요. 팀 틀(도시, 소속, 색, 별명)은 손으로 쓴 표로 두고, 선수는 시드로 만들어요. 실제 NBA 팩은 2단계 도구로 만들어 감독실에서 파일로 불러와요.
- 시즌 길이는 팩이 정해요. NBA 기본값은 팀당 82경기(홈 41)예요.
- 내 팀 경기는 "관전"(기존 3D `Match`) 또는 "빠른 진행" 중에 고르고, 다른 팀 경기는 항상 빠른 진행이에요.
- 경기장이 아직 없는 팀의 홈 경기는 Chase Center를 대신 써요 (4단계 전까지).
- 화면은 three.js 없는 DOM 화면(`manager.html`)이고, 관전은 `match.html`로 넘어가요.
- 저장은 브라우저 `localStorage` 한 슬롯이에요. 서버는 없어요. UI 문구는 한국어예요.

---

## 3. 1단계 구현 계획: 시즌 코어 + 리그 팩 구조

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 리그 팩을 불러와 30팀 82경기 시즌을 하루씩 진행하고, 내 팀 경기는 기존 3D 관전 화면으로 보며 결과를 시즌에 기록하는 감독모드의 뼈대를 만든다.

**Architecture:** 새 폴더 `src/manager/`에 three.js에 의존하지 않는 순수 로직(리그 팩 검증, 기본 팩 생성, quick sim, 일정, 시즌, 저장)을 둔다. `manager.html`의 DOM 화면이 이를 그린다. 관전은 `match.html?game=<id>`로 넘어가고, `src/match/main.ts`는 저장된 시즌에서 두 팀을 읽은 뒤, 경기가 끝나면 박스스코어를 시즌에 되돌려 쓴다. `engine.ts`는 수정하지 않는다.

**Tech Stack:** TypeScript (strict), Vite 8, Vitest 5 (+ jsdom), 기존 three.js/Rapier 관전 화면

**Spec:** 이 문서의 2장 "가정한 요구사항"

### Global Constraints

- 새 런타임 의존성을 추가하지 않는다 (`three`, `@dimforge/rapier3d-compat`만).
- `src/manager/`의 로직 파일은 `three`, DOM, `localStorage`를 참조하지 않는다 (`save.ts`의 저장소는 주입받는다).
- 코드와 기본 팩에 실제 NBA 팀 별명·선수 이름·로고 파일을 넣지 않는다. 도시 이름과 비슷한 팀 색은 써도 된다. 기본 팩의 팀 별명은 실제 별명의 철자 변형이 아니라 새로 지은 단어다 (예: 바다 도시 → 해양 관련 별명). 실제 데이터는 팩 파일로만 들어온다.
- 모든 난수는 시드 기반이다. 같은 시드와 입력이면 같은 결과가 나온다. `src/manager/rng.ts`는 기존 `mulberry32`와 같은 방식이다.
- 기본 팩: 30팀(East 15, West 15), 팀당 15명(선발 5 + 벤치 10), 시즌 82경기.
- 성능: 30팀 82경기 시즌 전체(1,230경기) quick sim이 Node에서 10초 이내.
- 저장 데이터: 시즌을 끝까지 진행한 뒤 직렬화 크기가 1.5MB 이하.
- 개발 서버는 지금처럼 `127.0.0.1:5173`. 공개 배포 설정은 7단계에서 정한다.
- UI 문구는 한국어. `src/match/engine.ts`는 수정하지 않는다.

### Review Focus

1. **관전 도중 창을 닫거나 뒤로 가기:** 결과가 기록되지 않고, 그 경기는 "미진행"으로 남아 다시 관전하거나 빠른 진행할 수 있어야 한다. (Task 6)
2. **잘못된 팩 파일 불러오기** (JSON 오류, 선수 5명 미만인 팀, 중복 id): 화면이 죽지 않고 무엇이 틀렸는지 한국어로 보여 준다. (Task 1, Task 7)
3. **동점으로 끝나는 quick sim:** 무승부 없이 5분 연장을 동점이 깨질 때까지 반복한다. (Task 2)
4. **시즌 끝까지 진행한 저장 데이터:** `localStorage` 한도 안에 들어가고, 불러온 뒤의 진행 결과가 저장 없이 진행한 결과와 같다. 구버전·깨진 저장은 "새 시즌 시작"으로 돌아간다. (Task 5)
5. **시즌이 끝난 뒤 "하루 진행":** 예외 없이 아무 일도 일어나지 않고 시즌 종료가 표시된다. (Task 4)

---

### Task 1: 리그 팩 스키마, 검증, 기본 팩

**Files:**
- Create: `src/manager/rng.ts`, `src/manager/pack.ts`, `src/manager/defaultPack.ts`
- Test: `tests/manager/pack.test.ts`

**Interfaces:**
- Consumes: `PlayerDef`, `TeamDef`, `Ratings`, `Position` from `src/match/roster.ts`
- Produces:
  - `rng.ts`: `type Rng = { next(): number; state(): number }`, `makeRng(seed: number): Rng`, `restoreRng(state: number): Rng`
  - `pack.ts`:
    - `type PackPlayer = { id: string; name: string; num: number; pos: Position; heightM: number; age: number; skin: number; r: Ratings }`
    - `type PackTeam = { id: string; city: string; name: string; abbr: string; color: string; trim: string; conference: 'East' | 'West'; logo: string | null; arenaId: string | null; players: PackPlayer[] }` (`players`는 선발 PG·SG·SF·PF·C 다음에 벤치 순서)
    - `type LeaguePack = { format: 1; id: string; name: string; gamesPerTeam: number; teams: PackTeam[] }`
    - `validatePack(raw: unknown): { ok: true; pack: LeaguePack } | { ok: false; errors: string[] }` — 오류 문구는 한국어, 예: `"팀 3(ABC): 선수가 5명보다 적어요"`, `"선수 id 중복: p123"`, `"gamesPerTeam이 짝수가 아니에요"`
    - `teamDef(t: PackTeam): TeamDef & { id: string }` — `Match`에 바로 넣을 수 있는 형태 (`starters` = 앞 5명, `bench` = 나머지)
    - `overall(p: PackPlayer): number` — 7개 능력치 평균, 정수 반올림
  - `defaultPack.ts`: `createDefaultPack(seed: number): LeaguePack` — 가상 30팀, `logo: null`, `arenaId: null`

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
test('default pack: 30 teams, 15 per conference, 15 players, valid, 82 games', () => {
  const p = createDefaultPack(1);
  expect(validatePack(p)).toEqual({ ok: true, pack: p });
  expect(p.teams).toHaveLength(30);
  expect(p.teams.filter((t) => t.conference === 'East')).toHaveLength(15);
  expect(p.gamesPerTeam).toBe(82);
  for (const t of p.teams) {
    expect(t.players).toHaveLength(15);
    expect(t.players.slice(0, 5).map((x) => x.pos)).toEqual(['PG', 'SG', 'SF', 'PF', 'C']);
  }
  expect(new Set(p.teams.map((t) => t.abbr)).size).toBe(30);
});
test('team frames are fixed: 30 distinct cities and nicknames, none equal to the old spike names', () => {
  const t = createDefaultPack(1).teams;
  expect(new Set(t.map((x) => x.name)).size).toBe(30);
  expect(t.map((x) => x.name)).toEqual(createDefaultPack(2).teams.map((x) => x.name)); // frames do not depend on the seed
  expect(t.every((x) => x.logo === null)).toBe(true);
});
test('same seed same pack; teams are close but not equal', () => {
  expect(createDefaultPack(4)).toEqual(createDefaultPack(4));
  const ovr = createDefaultPack(2).teams.map((t) => t.players.slice(0, 5).reduce((s, x) => s + overall(x), 0) / 5);
  expect(Math.max(...ovr) - Math.min(...ovr)).toBeGreaterThan(3);
  expect(Math.max(...ovr) - Math.min(...ovr)).toBeLessThan(15);
});
test('validatePack reports broken packs in Korean instead of throwing', () => {
  const p = createDefaultPack(1);
  const short = structuredClone(p); short.teams[3].players.length = 4;
  const dup = structuredClone(p); dup.teams[1].players[0].id = dup.teams[0].players[0].id;
  for (const bad of [null, 'x', { format: 2 }, short, dup]) {
    const r = validatePack(bad);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.length).toBeGreaterThan(0);
  }
  const r = validatePack(short);
  expect(!r.ok && r.errors.some((e) => e.includes('5명'))).toBe(true);
});
test('teamDef splits starters and bench for Match', () => {
  const t = teamDef(createDefaultPack(1).teams[0]);
  expect(t.starters).toHaveLength(5);
  expect(t.bench).toHaveLength(10);
});
test('restoreRng continues the same sequence', () => {
  const a = makeRng(9); a.next();
  const b = restoreRng(a.state());
  expect(b.next()).toBe(a.next());
});
```

- [ ] **Step 2: 실패 확인** — Run: `npx vitest run tests/manager/pack.test.ts` · Expected: FAIL (모듈 없음)
- [ ] **Step 3: 구현** — 30팀의 틀은 `defaultPack.ts`의 `TEAM_FRAMES` 표(도시, 새로 지은 별명, 약어, 동·서부, 주색·보조색)로 둔다. 실제 구단의 연고 도시·소속·색 계열을 따르되 별명과 약어는 새로 짓는다. 선수는 시드로 만든다: 이름은 가상 이름 목록에서, 포지션별 키(PG 1.83~1.93m … C 2.08~2.18m)와 능력치 성향(가드는 three/pass/speed 높게, 빅맨은 inside/reb/def 높게)은 표로 둔다. 각 팀 선발 중 1~2명은 "에이스"(overall 85 이상)로 만든다. 기존 `HOME`/`AWAY`는 관전 화면의 단독 실행용으로 그대로 둔다.
- [ ] **Step 4: 통과 확인** — 같은 명령 · Expected: PASS
- [ ] **Step 5: 커밋** — `git add src/manager tests/manager && git commit -m "feat(manager): league pack schema, validation and default fictional pack"`

---

### Task 2: 빠른 경기 시뮬레이션 (quick sim)

**Files:**
- Create: `src/manager/box.ts`, `src/manager/quicksim.ts`
- Test: `tests/manager/quicksim.test.ts`

**Interfaces:**
- Consumes: `PackTeam`, `Rng`, `Stats` from `src/match/engine.ts` (type-only)
- Produces:
  - `box.ts`: `type PlayerLine = Stats & { playerId: string; secs: number }`, `type TeamBox = { teamId: string; pts: number; lines: PlayerLine[] }`, `type BoxScore = { home: TeamBox; away: TeamBox; ot: number }`, `winnerId(b: BoxScore): string`
  - `quicksim.ts`: `quickSim(home: PackTeam, away: PackTeam, rng: Rng): BoxScore`

접근: 포세션 단위(팀당 약 98포세션/48분). 포세션마다 출전 5명 중 슈터를 능력치 가중으로 고르고, 슛 종류(3점/미드/림)를 능력치로 고른 뒤 성공 확률을 `공격 능력치 vs 상대 수비 평균`으로 정한다. 실책·스틸·공격 리바운드·파울(자유투)을 확률로 넣는다. 출전 시간은 선발 약 32분, 벤치 상위 4~5명이 나머지를 나누고, 6반칙이면 그 뒤로 뛰지 않는다. 확률 상수는 파일 맨 위 `QS` 객체 한 곳에 모은다.

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
const P = createDefaultPack(1);
const sims = (n: number, a = P.teams[0], b = P.teams[1]) => Array.from({ length: n }, (_, i) => quickSim(a, b, makeRng(100 + i)));

test('box adds up: pts = sum of lines = 2*fgm + tpm + ftm, minutes = 5 x game length', () => {
  for (const b of sims(50)) for (const t of [b.home, b.away]) {
    const sum = (k: keyof Stats) => t.lines.reduce((s, l) => s + l[k], 0);
    expect(sum('pts')).toBe(t.pts);
    expect(2 * sum('fgm') + sum('tpm') + sum('ftm')).toBe(t.pts);
    expect(t.lines.reduce((s, l) => s + l.secs, 0)).toBe(5 * (48 + 5 * b.ot) * 60);
    for (const l of t.lines) expect(l.fgm <= l.fga && l.tpm <= l.tpa && l.tpm <= l.fgm && l.ftm <= l.fta && l.pf <= 6).toBe(true);
  }
});
test('no ties: overtime until someone wins', () => {
  const bs = sims(300);
  for (const b of bs) expect(b.home.pts).not.toBe(b.away.pts);
  expect(bs.some((b) => b.ot > 0)).toBe(true);
});
test('scores and shot mix look like a modern NBA game over 200 games', () => {
  const bs = sims(200);
  const pts = bs.flatMap((b) => [b.home.pts, b.away.pts]);
  const avg = pts.reduce((a, b) => a + b, 0) / pts.length;
  expect(avg).toBeGreaterThan(105); expect(avg).toBeLessThan(122);
  const lines = bs.flatMap((b) => [...b.home.lines, ...b.away.lines]);
  const tpa = lines.reduce((s, l) => s + l.tpa, 0), fga = lines.reduce((s, l) => s + l.fga, 0);
  expect(tpa / fga).toBeGreaterThan(0.35); expect(tpa / fga).toBeLessThan(0.45);
});
test('a much better team wins most games, but not all', () => {
  const strong = structuredClone(P.teams[0]);
  for (const p of strong.players) for (const k of Object.keys(p.r) as (keyof Ratings)[]) p.r[k] = Math.min(100, p.r[k] + 15);
  const wins = sims(200, strong, P.teams[1]).filter((b) => winnerId(b) === strong.id).length;
  expect(wins).toBeGreaterThan(140); expect(wins).toBeLessThan(200);
});
test('same rng state, same box', () => {
  expect(quickSim(P.teams[2], P.teams[3], makeRng(7))).toEqual(quickSim(P.teams[2], P.teams[3], makeRng(7)));
});
test('a full 1,230-game season sims in under 10 s', () => {
  const t0 = performance.now(); const rng = makeRng(1);
  for (let i = 0; i < 1230; i++) quickSim(P.teams[i % 30], P.teams[(i * 7 + 1) % 30 === i % 30 ? (i + 1) % 30 : (i * 7 + 1) % 30], rng);
  expect(performance.now() - t0).toBeLessThan(10_000);
});
```

- [ ] **Step 2: 실패 확인** — Run: `npx vitest run tests/manager/quicksim.test.ts` · Expected: FAIL
- [ ] **Step 3: 구현** — `box.ts`, 위 접근대로 `quickSim`
- [ ] **Step 4: 통과 확인** — 같은 명령 · Expected: PASS. 분포 테스트가 실패하면 `QS` 상수만 조정한다.
- [ ] **Step 5: 커밋** — `git commit -m "feat(manager): possession-based quick sim with box scores and overtime"`

---

### Task 3: 시즌 일정

**Files:**
- Create: `src/manager/schedule.ts`
- Test: `tests/manager/schedule.test.ts`

**Interfaces:**
- Consumes: `Rng`
- Produces: `type Game = { id: string; day: number; homeId: string; awayId: string }`, `makeSchedule(teamIds: string[], gamesPerTeam: number, rng: Rng): Game[]` (`id` = `g<day>-<homeId>-<awayId>`)

접근: 원형(round-robin) 방식으로 한 바퀴(n−1라운드, 라운드마다 모든 팀이 한 경기)를 만든다. 홈/원정을 뒤집은 바퀴와 번갈아 붙여 `gamesPerTeam` 라운드를 채운다. 마지막 바퀴가 일부만 쓰이면, 그 바퀴의 라운드는 시드로 고르고, 팀마다 홈이 원정보다 많은 라운드와 적은 라운드가 번갈아 오도록 홈/원정을 정한다. 라운드 하나가 하루다. `teamIds` 수가 홀수이거나 `gamesPerTeam`이 홀수면 throw.

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
const ids = Array.from({ length: 30 }, (_, i) => `t${i}`);
const s = makeSchedule(ids, 82, makeRng(1));
test('every team plays 82 games, about half at home, every opponent 2 to 4 times', () => {
  expect(s).toHaveLength(30 * 82 / 2);
  for (const t of ids) {
    const mine = s.filter((g) => g.homeId === t || g.awayId === t);
    expect(mine).toHaveLength(82);
    const home = mine.filter((g) => g.homeId === t).length;
    expect(home).toBeGreaterThanOrEqual(40); expect(home).toBeLessThanOrEqual(42);
    for (const o of ids.filter((x) => x !== t)) {
      const n = mine.filter((g) => g.homeId === o || g.awayId === o).length;
      expect(n).toBeGreaterThanOrEqual(2); expect(n).toBeLessThanOrEqual(4);
    }
  }
});
test('nobody plays twice on one day; days run in order from 0', () => {
  const days = new Set(s.map((g) => g.day));
  for (const d of days) {
    const teams = s.filter((g) => g.day === d).flatMap((g) => [g.homeId, g.awayId]);
    expect(new Set(teams).size).toBe(teams.length);
  }
  expect(s.map((g) => g.day)).toEqual([...s.map((g) => g.day)].sort((a, b) => a - b));
  expect(Math.min(...days)).toBe(0);
});
test('ids unique; small leagues work; odd inputs throw', () => {
  expect(new Set(s.map((g) => g.id)).size).toBe(s.length);
  expect(makeSchedule(['a', 'b', 'c', 'd'], 6, makeRng(1))).toHaveLength(12);
  expect(() => makeSchedule(ids, 81, makeRng(1))).toThrow();
  expect(() => makeSchedule(['a', 'b', 'c'], 4, makeRng(1))).toThrow();
});
```

- [ ] **Step 2: 실패 확인** — Run: `npx vitest run tests/manager/schedule.test.ts` · Expected: FAIL
- [ ] **Step 3: 구현** — 위 접근대로
- [ ] **Step 4: 통과 확인** — Expected: PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat(manager): balanced season schedule for any even league size"`

---

### Task 4: 시즌 진행, 순위, 누적 기록

**Files:**
- Create: `src/manager/season.ts`
- Test: `tests/manager/season.test.ts`

**Interfaces:**
- Consumes: `LeaguePack`, `PackTeam`, `Game`, `makeSchedule`, `BoxScore`, `PlayerLine`, `winnerId`, `quickSim`, `Rng`, `makeRng`, `restoreRng`
- Produces:
  - `type GameResult = { homePts: number; awayPts: number; ot: number; box: BoxScore | null }` (내 팀 경기만 `box`를 남긴다)
  - `type Totals = Record<string, PlayerLine & { gp: number }>` (key: playerId)
  - `type SeasonState = { version: 1; pack: LeaguePack; userTeamId: string; games: Game[]; results: Record<string, GameResult>; totals: Totals; day: number; rngState: number }`
  - `newSeason(pack: LeaguePack, userTeamId: string, seed: number): SeasonState`
  - `teamById(s: SeasonState, id: string): PackTeam`
  - `userGameToday(s: SeasonState): Game | null` — 오늘 내 팀 경기 중 결과 없는 것
  - `recordResult(s: SeasonState, gameId: string, box: BoxScore): void` — 이미 결과가 있으면 throw. 누적 기록도 갱신한다
  - `advanceDay(s: SeasonState): Game[]` — 오늘 결과 없는 경기를 모두 quick sim(내 팀 경기 포함)하고 `day += 1`. 시즌이 끝났으면 `[]`
  - `isOver(s: SeasonState): boolean`
  - `type Standing = { teamId: string; conference: 'East' | 'West'; w: number; l: number; pct: number; gb: number; pf: number; pa: number }`
  - `standings(s: SeasonState, conference?: 'East' | 'West'): Standing[]` — 승률 내림차순, 같으면 득실차 내림차순. `gb`는 같은 목록의 1위 기준

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
const P = createDefaultPack(1);
const fresh = (seed = 1) => newSeason(P, P.teams[0].id, seed);
test('advancing every day plays all 1,230 games once and ends the season', () => {
  const s = fresh();
  let n = 0;
  while (!isOver(s)) n += advanceDay(s).length;
  expect(n).toBe(1230);
  expect(Object.keys(s.results)).toHaveLength(1230);
  expect(advanceDay(s)).toEqual([]); // Review Focus 5
});
test('only the user team keeps full box scores', () => {
  const s = fresh(2);
  for (let i = 0; i < 5; i++) advanceDay(s);
  for (const g of s.games.filter((g) => s.results[g.id])) {
    const mine = g.homeId === s.userTeamId || g.awayId === s.userTeamId;
    expect(s.results[g.id].box === null).toBe(!mine);
  }
});
test('standings: wins = losses overall, conference lists of 15, sorted, leader 0 GB', () => {
  const s = fresh(3);
  for (let i = 0; i < 20; i++) advanceDay(s);
  const all = standings(s);
  expect(all.reduce((a, x) => a + x.w, 0)).toBe(all.reduce((a, x) => a + x.l, 0));
  for (const c of ['East', 'West'] as const) {
    const st = standings(s, c);
    expect(st).toHaveLength(15);
    for (let i = 1; i < st.length; i++) expect(st[i - 1].pct).toBeGreaterThanOrEqual(st[i].pct);
    expect(st[0].gb).toBe(0);
  }
});
test('a recorded (watched) result is kept, counted, and not re-simulated', () => {
  const s = fresh(4);
  const g = userGameToday(s)!;
  const box = quickSim(teamById(s, g.homeId), teamById(s, g.awayId), makeRng(999));
  recordResult(s, g.id, box);
  advanceDay(s);
  expect(s.results[g.id].box).toEqual(box);
  expect(() => recordResult(s, g.id, box)).toThrow();
});
test('season totals add up to team points', () => {
  const s = fresh(5);
  for (let i = 0; i < 5; i++) advanceDay(s);
  const t = teamById(s, s.userTeamId);
  const pf = standings(s).find((x) => x.teamId === t.id)!.pf;
  expect(t.players.reduce((a, p) => a + (s.totals[p.id]?.pts ?? 0), 0)).toBe(pf);
});
```

- [ ] **Step 2: 실패 확인** — Run: `npx vitest run tests/manager/season.test.ts` · Expected: FAIL
- [ ] **Step 3: 구현** — 경기마다 RNG는 `restoreRng(s.rngState)`에서 이어 쓰고, 하루가 끝나면 `s.rngState`를 갱신한다
- [ ] **Step 4: 통과 확인** — Expected: PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat(manager): season progression, conference standings, season totals"`

---

### Task 5: 저장과 불러오기

**Files:**
- Create: `src/manager/save.ts`
- Test: `tests/manager/save.test.ts`

**Interfaces:**
- Consumes: `SeasonState`, `newSeason`, `advanceDay`, `isOver`, `validatePack`
- Produces:
  - `type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void }`
  - `SAVE_KEY = 'bm.save.v1'`
  - `saveSeason(store: Store, s: SeasonState): void`
  - `loadSeason(store: Store): SeasonState | null` — 없음, JSON 오류, `version !== 1`, 필수 필드 누락, 팩 검증 실패면 `null`

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
const mem = (): Store => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; };
const P = createDefaultPack(1);
test('round trip keeps the season exactly', () => {
  const st = mem(); const s = newSeason(P, P.teams[0].id, 5); advanceDay(s); advanceDay(s);
  saveSeason(st, s);
  expect(loadSeason(st)).toEqual(s);
});
test('loading then advancing equals advancing without saving', () => {
  const a = newSeason(P, P.teams[0].id, 6); advanceDay(a);
  const st = mem(); saveSeason(st, a);
  const b = loadSeason(st)!;
  advanceDay(a); advanceDay(b);
  expect(b).toEqual(a);
});
test('a finished season fits in 1.5 MB', () => {
  const s = newSeason(P, P.teams[0].id, 7); while (!isOver(s)) advanceDay(s);
  const st = mem(); saveSeason(st, s);
  expect(st.getItem(SAVE_KEY)!.length).toBeLessThan(1.5e6);
});
test('missing, broken or old saves load as null', () => {
  const st = mem();
  expect(loadSeason(st)).toBeNull();
  for (const v of ['{not json', JSON.stringify({ version: 0 }), JSON.stringify({ version: 1 })]) {
    st.setItem(SAVE_KEY, v); expect(loadSeason(st)).toBeNull();
  }
});
```

- [ ] **Step 2: 실패 확인** — Run: `npx vitest run tests/manager/save.test.ts` · Expected: FAIL
- [ ] **Step 3: 구현** — `JSON.stringify`/`parse`, `try/catch`, 필드 검사, `validatePack(s.pack)`
- [ ] **Step 4: 통과 확인** — Expected: PASS. 크기 테스트가 실패하면 `Totals`와 `GameResult`의 직렬화만 줄인다 (형식은 바꾸지 않는다).
- [ ] **Step 5: 커밋** — `git commit -m "feat(manager): versioned save and load within localStorage limits"`

---

### Task 6: 3D 경기를 시즌에 연결

**Files:**
- Create: `src/manager/fromMatch.ts`, `tests/helpers/simpleBall.ts` (`tests/match.test.ts`의 `simpleBall()`을 옮겨 함께 쓴다)
- Modify: `src/match/main.ts` (팀 import, 스코어버그 팀 정보, 경기 종료 처리), `tests/match.test.ts` (import만)
- Test: `tests/manager/fromMatch.test.ts`

**Interfaces:**
- Consumes: `Match` (`roster`, `state`, `score`, `phase`, `quarter`), `teamDef`, `BoxScore`, `SeasonState`, `teamById`, `loadSeason`, `saveSeason`, `recordResult`
- Produces:
  - `boxFromMatch(m: Match, home: PackTeam, away: PackTeam): BoxScore` — `PlayerDef`와 `PackPlayer`를 같은 순서로 대응시켜 `playerId`를 채운다. `ot = max(0, m.quarter - 4)`
  - `matchTeamsFor(s: SeasonState, gameId: string): { home: PackTeam; away: PackTeam } | null` — 없는 경기이거나 이미 결과가 있으면 `null`
  - `src/match/main.ts`: URL에 `?game=<id>`가 있고 `matchTeamsFor`가 팀을 주면 `teamDef()`로 두 팀을 만들어 `Match`를 시작한다. `phase === 'final'`이 되는 순간 한 번만 `recordResult` + `saveSeason`을 하고, 스코어버그 옆에 "감독실로 돌아가기"(`/manager.html`) 링크를 띄운다. `?game=`이 없으면 지금처럼 `HOME` vs `AWAY`. 경기장은 아직 항상 Chase Center다.

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
test('boxFromMatch: team points equal the match score and every player has a line', () => {
  const P = createDefaultPack(1); const [h, a] = P.teams;
  const m = new Match(teamDef(h), teamDef(a), simpleBall(), { quarterSec: 60, seed: 3 });
  for (let i = 0; i < 120 * 60 * 15 && m.phase !== 'final'; i++) m.step(1 / 120);
  const b = boxFromMatch(m, h, a);
  expect(b.home.pts).toBe(m.score[0]);
  expect(b.away.pts).toBe(m.score[1]);
  expect(b.home.lines.map((l) => l.playerId)).toEqual(h.players.map((p) => p.id));
});
test('matchTeamsFor refuses unknown or finished games', () => {
  const P = createDefaultPack(1);
  const s = newSeason(P, P.teams[0].id, 1);
  const g = userGameToday(s)!;
  expect(matchTeamsFor(s, g.id)!.home.id).toBe(g.homeId);
  expect(matchTeamsFor(s, 'nope')).toBeNull();
  advanceDay(s);
  expect(matchTeamsFor(s, g.id)).toBeNull();
});
```

- [ ] **Step 2: 실패 확인** — Run: `npx vitest run tests/manager/fromMatch.test.ts` · Expected: FAIL
- [ ] **Step 3: 구현** — `fromMatch.ts`, `simpleBall` 이동, `main.ts` 수정
- [ ] **Step 4: 통과 확인** — Run: `npx vitest run tests/manager/fromMatch.test.ts tests/match.test.ts` · Expected: PASS (기존 match 테스트도 통과)
- [ ] **Step 5: 수동 확인** — `npm run dev` 후 `http://127.0.0.1:5173/match.html`이 예전처럼 GSW vs VIS로 뜨는지 본다. 관전 도중 탭을 닫았다가 감독실을 다시 열면 그 경기가 미진행으로 남는지 본다 (Review Focus 1).
- [ ] **Step 6: 커밋** — `git commit -m "feat(manager): watch a season game in 3D and record its result"`

---

### Task 7: 감독실 화면 (manager.html)과 팩 불러오기

**Files:**
- Create: `manager.html`, `src/manager/ui/hub.ts`, `src/manager/ui/views.ts`, `src/manager/ui/hub.css`
- Modify: `vite.config.ts` (`build.rollupOptions.input`에 `index.html`, `match.html`, `moves.html`, `manager.html`)
- Test: `tests/manager/views.test.ts` (`// @vitest-environment jsdom`)

**Interfaces:**
- Consumes: Task 1~6의 모든 공개 함수
- Produces:
  - `views.ts` (순수 HTML 문자열을 돌려준다):
    - `teamPickHtml(pack: LeaguePack): string` — 동·서부로 나눈 팀 카드, 팀 overall, `logo`가 있으면 `<img>`, 없으면 약어 배지
    - `standingsHtml(s: SeasonState, conference: 'East' | 'West'): string`
    - `scheduleHtml(s: SeasonState, days: number): string` — 오늘부터 `days`일, 내 팀 경기만, 끝난 경기는 점수
    - `rosterHtml(s: SeasonState): string` — 내 팀 15명, 시즌 평균 득점·리바·어시
    - `packErrorsHtml(errors: string[]): string`
  - `hub.ts`: 시작 시 `loadSeason(localStorage)`. 없으면 팀 선택 화면(기본 팩) + "리그 팩 불러오기" 파일 입력(`.json` → `validatePack` → 실패면 `packErrorsHtml`). 팀을 고르면 `newSeason(pack, teamId, Date.now() % 2**31)`. 메인 화면 버튼: "하루 진행", "일주일 진행", "내 경기 관전"(오늘 내 경기가 있을 때만, `match.html?game=<id>`로 이동), "새 시즌". 진행할 때마다 `saveSeason`.

화면 문구: 제목 "감독실", 탭 "순위", "일정", "로스터", 순위 탭 소제목 "동부"·"서부", 버튼은 위와 같다. 시즌 종료 시 "정규 시즌 종료 — {동부|서부} {N}위".

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
const P = createDefaultPack(1);
test('standings table lists the 15 teams of the conference, user team highlighted once', () => {
  const s = newSeason(P, P.teams[0].id, 1); advanceDay(s);
  document.body.innerHTML = standingsHtml(s, P.teams[0].conference);
  expect(document.querySelectorAll('tbody tr')).toHaveLength(15);
  expect(document.querySelectorAll('tr.mine')).toHaveLength(1);
});
test('schedule shows only the user team and the score of played games', () => {
  const s = newSeason(P, P.teams[0].id, 1); advanceDay(s); s.day = 0;
  document.body.innerHTML = scheduleHtml(s, 3);
  const rows = [...document.querySelectorAll('tbody tr')];
  expect(rows.length).toBeGreaterThan(0);
  expect(rows[0].textContent).toMatch(/\d+\s*-\s*\d+/);
});
test('team pick shows a logo image only when the pack gives one', () => {
  const p = structuredClone(P); p.teams[0].logo = 'logos/a.svg';
  document.body.innerHTML = teamPickHtml(p);
  expect(document.querySelectorAll('img')).toHaveLength(1);
  expect(document.querySelectorAll('.team')).toHaveLength(30);
});
test('pack errors are listed', () => {
  document.body.innerHTML = packErrorsHtml(['팀 3(ABC): 선수가 5명보다 적어요']);
  expect(document.body.textContent).toContain('5명보다 적어요');
});
test('season-over banner names the conference place', () => {
  const s = newSeason(P, P.teams[0].id, 2); while (!isOver(s)) advanceDay(s);
  document.body.innerHTML = standingsHtml(s, P.teams[0].conference);
  expect(document.body.textContent).toMatch(/정규 시즌 종료 — (동부|서부) \d+위/);
});
```

- [ ] **Step 2: 실패 확인** — Run: `npx vitest run tests/manager/views.test.ts` · Expected: FAIL
- [ ] **Step 3: 구현** — `views.ts`, `hub.ts`, `manager.html`, `hub.css` (관전 HUD의 남색 패널 스타일과 맞춘다), `vite.config.ts`. 팩의 문자열(팀·선수 이름)은 HTML 이스케이프한다.
- [ ] **Step 4: 통과 확인** — Run: `npx vitest run tests/manager` · Expected: PASS
- [ ] **Step 5: 수동 확인** — `npm run dev` → `http://127.0.0.1:5173/manager.html`: 팀 선택 → 하루·일주일 진행 → 내 경기 관전 → 8x로 끝까지 → 감독실로 돌아가 순위·일정에 결과가 보이는지. 새로고침해도 그대로인지. 일부러 깨뜨린 팩 JSON을 불러와 오류 목록이 뜨는지. `npm run build`가 네 페이지를 모두 묶는지.
- [ ] **Step 6: 전체 테스트** — Run: `npm test` · Expected: 모든 테스트 PASS
- [ ] **Step 7: 커밋** — `git commit -m "feat(manager): manager hub with pack import, team pick, standings, schedule, roster"`

---

### Self-Review 메모

- 가정한 요구사항 8개 모두 대응: 팩 구조 → T1, 기본 팩·실제 팩 불러오기 → T1/T7, 시즌 길이 → T3, 두 경기 방식 → T2/T6, 경기장 대체 → T6, DOM 화면 → T7, 저장 → T5, 한국어 → T1/T7.
- 타입 이름 일관성: `PackTeam`, `PackPlayer`, `LeaguePack`, `BoxScore`, `GameResult`, `SeasonState`, `Game`, `Rng`는 정의한 Task 이후 같은 이름으로만 쓰임. 이전 판의 `LeagueTeam`/`createLeague`는 없앰.
- 실제 NBA 명단(2단계), 경기장 30개(4단계), 공개 배포(7단계)는 이 단계에 들어가지 않음. 그 단계들은 공개 방식 결정(★)에 따라 계획이 달라짐.
