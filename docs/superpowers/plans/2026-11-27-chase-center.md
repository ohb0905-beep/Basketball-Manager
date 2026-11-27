# Chase Center 실사형 농구장 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chase Center를 경기 날 밤 조명으로 실사에 가깝게 재현한다. 브라우저에서 1인칭으로 걸어 다니며 슛을 던질 수 있는 로컬 사이트를 만든다.

**Architecture:** 두 갈래 파이프라인이 하나의 에셋 계약(`public/assets/chase_center.glb` + 라이트맵 + 환경맵)으로 만난다.
- ① Blender 5.3 Python 스크립트가 경기장을 절차적으로 생성하고, Cycles로 라이트맵과 환경맵을 굽고, glb로 내보낸다.
- ② Vite + Three.js 앱이 glb를 읽어 베이크된 조명, 바닥 반사, 블룸을 입힌다. Rapier 물리로 이동과 슛을 처리한다.
- 코트 치수는 `src/court/spec.ts` 한 곳에서만 정의한다. 이를 `pipeline/spec.json`으로 내보내 Blender도 같은 값을 쓴다.

**Tech Stack:** TypeScript, Vite, Vitest, three, @dimforge/rapier3d-compat, @gltf-transform/core·functions·extensions, @resvg/resvg-js, Blender 5.3 (bpy, Cycles), PowerShell 5.1

**Spec:** `docs/superpowers/specs/2026-11-27-chase-center-design.md`

## Global Constraints

- 로컬 전용. 호스팅, 배포, 외부 업로드를 하지 않는다. 개발 서버는 `localhost`에서만 연다.
- 좌표계: Y-up, 단위 m. 원점은 센터 코트 바닥. X축은 코트 길이 방향이고 홈 바스켓이 −X쪽이다. Z축은 코트 폭 방향이다.
- 코트 규격(spec 그대로): 28.65m × 15.24m, 3점 7.24m / 코너 6.71m, 림 높이 3.05m, 림 지름 45.7cm, 백보드 1.83m × 1.07m.
- 센터 전광판: 82ft 9in × 52ft 8in × 47ft 8in = 25.22m × 16.05m × 14.53m.
- 조명 분위기: 경기 날 밤. 관중석은 어둡고, 코트만 강하게 밝고, 전광판과 LED 띠가 발광한다.
- 에셋 출처 규칙: 공개 사진과 영상은 보고 참고만 한다. 파일을 그대로 넣는 것은 라이선스를 확인한 자료(CC0/CC-BY 등, `assets/LICENSES.md`에 기록)나 사용자 승인을 받은 로고만 허용한다. IOMEDIA 이미지는 내려받지 않는다.
- 성능 목표: RTX 5060 Ti 8GB에서 1920×1080 기준 60fps.
- 이동 가능 범위: 코트와 그 주변(벤치, 기록석 주변)까지. 관중석에는 들어갈 수 없다.
- 조작: WASD, 마우스(포인터 잠금), Shift 달리기, E 줍기, 왼쪽 버튼을 꾹 눌렀다 떼서 슛, R 공 소환.

## Review Focus

1. **충전 중에 포인터 잠금이 풀림**(Esc, Alt+Tab): 슛은 취소되고 공은 손에 남는다. 다시 클릭하면 정상 동작한다. → Task 10 `cancels charge when pointer lock is lost`
2. **공이 손이 닿지 않는 곳에 갇힘**(관중석, 백보드 위, 코트 밖 낙하): R 없이도 몇 초 안에 플레이어 손으로 돌아온다. → Task 10 `respawns ball stuck on top of backboard` / `respawns ball that left the arena`
3. **최대 힘 슛이 림이나 백보드를 뚫고 지나감**: 항상 튕겨 나와야 한다. → Task 10 `max-power shot into backboard does not tunnel`
4. **플레이어가 관중석, 스탠션, 벽을 통과함**: 경계에서 막혀야 한다. → Task 9 `player cannot leave the walkable area`
5. **탭이 숨겨졌다가 돌아옴**(긴 프레임 간격): 물리가 폭주하거나 공이 순간이동하지 않는다. → Task 9 `FixedStepper clamps long frames`

---

## File Structure

```
package.json, tsconfig.json, vite.config.ts, vitest.config.ts, .gitignore
index.html
src/
  main.ts                    앱 진입점: 렌더러, 루프, 모듈 연결
  court/spec.ts              코트·공·경기장 치수 (유일한 원본)
  scene/loadArena.ts         glb 로드, 라이트맵·환경맵 적용
  scene/floorReflection.ts   코트 바닥 평면 반사
  scene/post.ts              톤매핑, 블룸
  physics/world.ts           Rapier 월드, Collider_* 노드 → 콜라이더, FixedStepper
  player/controller.ts       1인칭 캐릭터 컨트롤러
  input/input.ts             키보드, 마우스, 포인터 잠금
  ball/shot.ts               슛 충전과 속도 계산 (순수 함수)
  ball/ball.ts               공 상태: 손/비행/바닥, 줍기, 소환, 리스폰
scripts/export-spec.ts       spec.ts → pipeline/spec.json
tools/court/design.ts        코트 디자인 타입
tools/court/buildCourtSvg.ts 규격 + 디자인 → SVG
tools/court/render.ts        SVG → PNG (resvg)
assets/court/warriors-2025-26.json  색, 문구, 로고 배치
assets/logos/                승인받은 로고 파일
assets/textures/             CC0 텍스처 (나무결 등)
assets/LICENSES.md           모든 외부 파일의 출처와 라이선스
pipeline/run.ps1             Blender 단계 실행기
pipeline/blender/common.py   spec.json 읽기, 공용 헬퍼
pipeline/blender/build_court.py
pipeline/blender/build_bowl.py
pipeline/blender/build_overhead.py
pipeline/blender/light_bake.py
pipeline/blender/export_glb.py
pipeline/bowl.json           섹션 링, 열 수, 경사 (참고 자료로 근사)
public/assets/               glb, 라이트맵, 환경맵, 코트 텍스처 (빌드 산출물)
tests/                       Vitest 테스트
```

---

### Task 1: 프로젝트 골격과 규격 상수

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `.gitignore`, `index.html`, `src/main.ts`, `src/court/spec.ts`, `scripts/export-spec.ts`
- Test: `tests/spec.test.ts`

**Interfaces:**
- Produces:
  - `COURT`, `HOOP`, `BALL`, `ARENA` (모두 `as const`) in `src/court/spec.ts`
  - `hoopCenter(side: 'home' | 'away'): { x: number; y: number; z: number }`
  - `npm run export-spec` → `pipeline/spec.json` (위 상수를 그대로 직렬화)

- [ ] **Step 1: 저장소 초기화**
  - `git init`, `npm init -y`.
  - 설치: `three @dimforge/rapier3d-compat`, 개발 의존성 `typescript vite vitest @types/three tsx @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions @resvg/resvg-js`.
  - `.gitignore`에 `node_modules/`, `capture/videos/`, `tools/colmap/`, `pipeline/out/`를 넣는다.
  - `package.json` scripts: `dev`(vite), `test`(vitest run), `export-spec`(tsx scripts/export-spec.ts), `court`(tsx tools/court/render.ts).

- [ ] **Step 2: 실패하는 테스트 작성** `tests/spec.test.ts`

```ts
import { COURT, HOOP, BALL, ARENA, hoopCenter } from '../src/court/spec';
test('court matches NBA spec', () => {
  expect(COURT.lengthM).toBe(28.65); expect(COURT.widthM).toBe(15.24);
  expect(COURT.threePtRadiusM).toBe(7.24); expect(COURT.cornerThreeM).toBe(6.71);
  expect(COURT.laneWidthM).toBe(4.88); expect(COURT.ftLineFromBaselineM).toBe(5.79);
});
test('hoop geometry', () => {
  expect(HOOP.rimHeightM).toBe(3.05); expect(HOOP.rimInnerDiameterM).toBe(0.457);
  expect(HOOP.backboardWidthM).toBe(1.83); expect(HOOP.backboardHeightM).toBe(1.07);
  const h = hoopCenter('home');
  expect(h.x).toBeCloseTo(-14.325 + 1.60, 3); expect(h.y).toBe(3.05); expect(h.z).toBe(0);
  expect(hoopCenter('away').x).toBeCloseTo(14.325 - 1.60, 3);
});
test('ball and arena', () => {
  expect(BALL.diameterM).toBe(0.24); expect(BALL.massKg).toBe(0.62);
  expect(ARENA.scoreboard).toEqual({ widthM: 25.22, lengthM: 16.05, heightM: 14.53 });
});
```

- [ ] **Step 3: 실패 확인** — Run: `npx vitest run tests/spec.test.ts` / Expected: FAIL (module not found)

- [ ] **Step 4: `src/court/spec.ts` 구현.** 값은 아래 그대로 쓴다.
  - `COURT`: lengthM 28.65, widthM 15.24, threePtRadiusM 7.24, cornerThreeM 6.71, cornerStraightLenM 4.27, laneWidthM 4.88, ftLineFromBaselineM 5.79, ftCircleRadiusM 1.83, centerCircleRadiusM 1.83, restrictedRadiusM 1.22, lineWidthM 0.0508, apronM 2.0
  - `HOOP`: rimHeightM 3.05, rimInnerDiameterM 0.457, rimTubeRadiusM 0.009, rimCenterFromBaselineM 1.60, backboardFromBaselineM 1.22, backboardWidthM 1.83, backboardHeightM 1.07, backboardBottomM 2.90, backboardThicknessM 0.03
  - `BALL`: diameterM 0.24, massKg 0.62, restitution 0.85, rimRestitution 0.6, backboardRestitution 0.7
  - `ARENA`: scoreboard { widthM 25.22, lengthM 16.05, heightM 14.53 }, seatTarget 18064, eyeHeightM 1.75

- [ ] **Step 5: `scripts/export-spec.ts` 구현.** 위 상수를 `pipeline/spec.json`으로 쓴다. `src/main.ts`는 빈 캔버스만 띄운다.

- [ ] **Step 6: 통과 확인** — Run: `npx vitest run` 그리고 `npm run export-spec` / Expected: 3 tests PASS, `pipeline/spec.json` 생성

- [ ] **Step 7: 커밋** — `git add -A; git commit -m "feat: project scaffold and court spec constants"`

---

### Task 2: 로고와 텍스처 확보 (사용자 승인 필요)

**Files:**
- Create: `assets/logos/*`, `assets/textures/*`, `assets/LICENSES.md`
- Test: `tests/assets.test.ts`

**Interfaces:**
- Produces: `assets/LICENSES.md`. 표 형식으로 열은 `file | source URL | license | approved`.
  - `assets/logos/warriors_primary.svg`
  - `assets/logos/chase_center_wordmark.svg`
  - 2025-26 코트와 전광판에 실제로 보이는 스폰서 로고들
  - `assets/textures/maple_albedo.png`, `assets/textures/maple_roughness.png` (CC0 단풍나무 바닥, 예: ambientCG)

- [ ] **Step 1: 후보 목록 작성.** 2025-26 홈 코트와 전광판 사진·중계 화면을 보고, 필요한 로고 목록을 만든다. 각 로고의 후보 파일을 Wikimedia Commons 등에서 찾고 URL, 라이선스, 크기를 적는다.
- [ ] **Step 2: 사용자에게 목록을 보여주고 승인받는다.** 승인 전에는 아무것도 내려받지 않는다.
- [ ] **Step 3: 승인된 파일만 받는다.** `assets/LICENSES.md`에 기록하고 `approved` 열을 `yes`로 한다.
- [ ] **Step 4: 테스트 작성** `tests/assets.test.ts`
  - `every file in assets/logos and assets/textures has a LICENSES.md row with approved=yes`
  - `LICENSES.md has no row whose file is missing`
- [ ] **Step 5: 통과 확인** — Run: `npx vitest run tests/assets.test.ts` / Expected: PASS
- [ ] **Step 6: 커밋** — `git commit -m "chore: add approved logos and CC0 textures"`

---

### Task 3: 코트 텍스처 생성기

**Files:**
- Create: `tools/court/design.ts`, `tools/court/buildCourtSvg.ts`, `tools/court/render.ts`, `assets/court/warriors-2025-26.json`
- Test: `tests/court-svg.test.ts`

**Interfaces:**
- Consumes: `COURT` (Task 1), `assets/logos/*` (Task 2)
- Produces:
  - `type CourtDesign = { woodTint: string; paintColor: string; lineColor: string; apronColor: string; centerLogo: LogoPlacement; texts: TextPlacement[]; logos: LogoPlacement[] }`
  - `type LogoPlacement = { file: string; xM: number; zM: number; widthM: number; rotationDeg: number }`
  - `type TextPlacement = { text: string; xM: number; zM: number; heightM: number; color: string; font: string; rotationDeg: number }`
  - `buildCourtSvg(design: CourtDesign, pxPerM: number): string`. SVG 원점은 바닥 영역(코트 + `apronM`)의 −X·−Z 모서리이고, 1m = `pxPerM` px이다.
  - `npm run court` → `public/assets/court/court_albedo.png` (pxPerM 256, 약 8.4k × 5.0k). 나무결 텍스처 위에 디자인을 합성한다.

- [ ] **Step 1: 실패하는 테스트 작성** `tests/court-svg.test.ts`. 생성된 SVG 문자열을 파싱해서 확인한다(pxPerM=100).
  - `baseline lines at x = apronM and x = apronM + 28.65` (±1px)
  - `three-point arc radius is 7.24m from hoop center` (원호의 r 속성 = 724px ± 1)
  - `corner three lines are 6.71m from hoop center along z`
  - `lane rectangle is 4.88m wide and 5.79m long`
  - `every LogoPlacement.file is embedded as an <image>`
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run tests/court-svg.test.ts` / Expected: FAIL
- [ ] **Step 3: `buildCourtSvg` 구현.** 라인 두께는 `COURT.lineWidthM`이다. 3점 라인은 코너 직선 `cornerStraightLenM`과 원호를 이어 붙인다.
- [ ] **Step 4: `warriors-2025-26.json` 작성.** 2025-26 홈 코트 사진과 중계 화면을 보면서 색(hex), 문구, 로고 위치를 m 단위로 옮긴다.
- [ ] **Step 5: `render.ts` 구현.** resvg로 래스터화하고 `maple_albedo.png`와 곱하기 합성해서 PNG로 쓴다.
- [ ] **Step 6: 통과 확인** — Run: `npx vitest run tests/court-svg.test.ts` 그리고 `npm run court` / Expected: PASS, PNG 생성
- [ ] **Step 7: 육안 확인.** PNG를 참고 사진과 나란히 놓고 사용자에게 보여준다. 색과 배치에 대한 피드백을 반영한다.
- [ ] **Step 8: 커밋** — `git commit -m "feat: procedural Warriors 2025-26 court texture"`

---

### Task 4: Blender 설치와 코트 레벨 지오메트리

**Files:**
- Create: `pipeline/run.ps1`, `pipeline/blender/common.py`, `pipeline/blender/build_court.py`, `pipeline/blender/export_glb.py`
- Test: `tests/glb-court.test.ts`, `tests/helpers/glb.ts`

**Interfaces:**
- Consumes: `pipeline/spec.json` (Task 1), `public/assets/court/court_albedo.png` (Task 3)
- Produces:
  - `pipeline/run.ps1 -Stage court|bowl|overhead|bake|export|all`. Blender 경로는 `$env:BLENDER_EXE`, 없으면 `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`를 쓴다.
  - 각 단계는 `pipeline/out/chase_center.blend`를 열고 저장한다(court 단계는 새로 만든다). export는 `public/assets/chase_center.glb`를 쓴다.
  - glb 노드 이름 계약:
    - `Court_Floor`
    - `Hoop_home`, `Hoop_away`, 각각의 자식 `Rim`, `Backboard`, `Stanchion`, `Net`
    - `Bench_home`, `Bench_away`, `ScorersTable`
    - `Collider_*`: 렌더하지 않는 박스. 물리 전용이며 extras `{ "collider": "static" }`를 갖는다.
  - `tests/helpers/glb.ts`: `loadGlb(path): Promise<Document>`, `nodeWorldBounds(doc, name): { min: number[]; max: number[] }`

- [ ] **Step 1: Blender 설치.** `winget install BlenderFoundation.Blender --version 5.3.0`. 그다음 `& $BLENDER_EXE --version`으로 확인한다.
- [ ] **Step 2: 실패하는 테스트 작성** `tests/glb-court.test.ts`
  - `Court_Floor spans 28.65+2*apronM by 15.24+2*apronM` (±0.01)
  - `home rim center at hoopCenter('home')` (Rim 바운드 중심, ±0.005)
  - `rim inner diameter 0.457` (바운드 폭 − 2×tube, ±0.005)
  - `backboard bottom at 2.90 and face 1.22 from baseline`
  - `walkable area is enclosed by Collider_* boxes on all four sides`
- [ ] **Step 3: 실패 확인** — Run: `npx vitest run tests/glb-court.test.ts` / Expected: FAIL (glb 없음)
- [ ] **Step 4: `build_court.py`와 `export_glb.py` 구현.**
  - 바닥 재질은 `court_albedo.png`와 `maple_roughness.png`를 쓴다.
  - 림은 토러스, 그물은 저폴리 원뿔 메시로 만든다.
  - 스탠션은 참고 사진을 보고 형태를 근사한다.
  - export는 `+Y up`으로 하고, 커스텀 속성을 extras로 내보내도록 켠다.
  - 그다음 `@gltf-transform/functions`로 meshopt 압축과 중복 제거를 한다. 테스트와 앱 모두 `EXTMeshoptCompression`을 등록하고 읽는다.
  - 좌석은 라이트맵을 따로 가져야 하므로 GPU 인스턴싱 대신 섹션별 병합을 쓴다(spec 5.1의 인스턴싱 대체).
- [ ] **Step 5: 통과 확인** — Run: `pipeline/run.ps1 -Stage court; pipeline/run.ps1 -Stage export; npx vitest run tests/glb-court.test.ts` / Expected: PASS
- [ ] **Step 6: 커밋** — `git commit -m "feat: Blender pipeline and court-level geometry"`

---

### Task 5: 관중석 볼과 좌석

**Files:**
- Create: `pipeline/bowl.json`, `pipeline/blender/build_bowl.py`
- Test: `tests/glb-bowl.test.ts`

**Interfaces:**
- Consumes: Task 4의 run.ps1, common.py, export_glb.py
- Produces:
  - `pipeline/bowl.json`: `{ levels: [{ name, firstRowHeightM, rakeDeg, rowDepthM, rows, innerOffsetM, sections: [{ id, startDeg, endDeg }] }], suites: [...] }`
  - glb 노드: `Bowl_<level>` (콘크리트, 계단, 난간), `Seats_<level>_<section>` (섹션별로 병합한 저폴리 좌석, 좌석당 ≤ 60 tris), `Suites`
  - 각 메시의 extras에 `{ "seatCount": n }`

- [ ] **Step 1: `bowl.json` 작성.** 공개 좌석 배치도, IOMEDIA 화면(보기만), 사진을 보고 레벨, 섹션, 열 수, 경사를 근사한다.
- [ ] **Step 2: 실패하는 테스트 작성** `tests/glb-bowl.test.ts`
  - `total seatCount within 17,500..18,600` (`ARENA.seatTarget` 18064 ±3%)
  - `no seat mesh intersects the walkable area colliders`
  - `bowl outer bounds fit within 120m x 100m and top row below scoreboard top`
  - `total triangle count of Seats_* <= 1,200,000`
- [ ] **Step 3: 실패 확인** — Run: `npx vitest run tests/glb-bowl.test.ts` / Expected: FAIL
- [ ] **Step 4: `build_bowl.py` 구현.** 좌석 색은 참고 사진의 남색에 맞춘다. 좌석은 섹션 안에서 인스턴스로 배치한 뒤 하나의 메시로 병합한다(라이트맵 UV를 위해).
- [ ] **Step 5: 통과 확인** — Run: `pipeline/run.ps1 -Stage all` 후 `npx vitest run` / Expected: 전체 PASS
- [ ] **Step 6: 커밋** — `git commit -m "feat: procedural seating bowl"`

---

### Task 6: 센터 전광판, LED 띠, 천장

**Files:**
- Create: `pipeline/blender/build_overhead.py`, `public/assets/screens/*.png` (전광판 화면 이미지, Task 2 로고로 구성)
- Test: `tests/glb-overhead.test.ts`

**Interfaces:**
- Produces: glb 노드
  - `Scoreboard` (외형) 및 자식 `Scoreboard_Screen_*` (발광 재질, extras `{ "emissive": true }`)
  - `LEDRing_<level>` (발광 띠)
  - `Ceiling`, `Truss`
  - `CourtLights` (조명 기구 메시. 광원 자체는 Task 7에서 만든다)

- [ ] **Step 1: 실패하는 테스트 작성** `tests/glb-overhead.test.ts`
  - `Scoreboard bounds are 25.22 x 16.05 x 14.53` (±0.05, 긴 변은 X축)
  - `Scoreboard is centered over (0, *, 0)` (±0.05)
  - `Scoreboard bottom is above 3.05 + 15m` (슛 궤적을 막지 않도록)
  - `every Scoreboard_Screen_* and LEDRing_* has emissive extras`
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run tests/glb-overhead.test.ts` / Expected: FAIL
- [ ] **Step 3: `build_overhead.py` 구현.** 전광판의 곡선형 패널 구성과 매다는 높이는 사진과 중계 화면을 보고 맞춘다.
- [ ] **Step 4: 통과 확인** — Run: `pipeline/run.ps1 -Stage all; npx vitest run` / Expected: 전체 PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: center-hung scoreboard, LED rings, ceiling"`

---

### Task 7: 경기 날 밤 조명 베이크와 환경맵

**Files:**
- Create: `pipeline/blender/light_bake.py`
- Modify: `pipeline/blender/export_glb.py` (라이트맵 UV와 extras 내보내기)
- Test: `tests/glb-bake.test.ts`

**Interfaces:**
- Produces:
  - 정적 메시마다 두 번째 UV(`TEXCOORD_1`)를 갖고, extras `{ "lightmap": "<name>.png" }`를 갖는다.
  - 라이트맵 파일: `public/assets/lightmaps/<name>.png`. 16-bit PNG이고 선형 값을 0..`lightmapScale`로 정규화한다. `lightmapScale`은 extras에 함께 넣는다.
  - `public/assets/env/court_center.hdr`: 코트 중앙 높이 1.75m에서 렌더링한 등장방형 HDR, 2048×1024
  - `pipeline/out/previews/{center,corner,stands}.png`: 검수용 렌더 3장

- [ ] **Step 1: 실패하는 테스트 작성** `tests/glb-bake.test.ts`
  - `every mesh except Collider_*, Net, emissive screens has TEXCOORD_1 and a lightmap extras entry`
  - `every referenced lightmap file exists and is non-empty`
  - `env map exists with 2:1 aspect`
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run tests/glb-bake.test.ts` / Expected: FAIL
- [ ] **Step 3: `light_bake.py` 구현.**
  - 조명 구성은 코트 위 스폿 배열(강함), 관중석 약한 보조광, 발광 재질(전광판·LED)이다.
  - 밝기 비율은 경기 중 중계 화면을 보고 맞춘다. 관중석은 코트보다 대략 3~4 스톱 어둡게 시작한다.
  - Cycles로 Diffuse(직접 + 간접, 색 제외)를 UV1 라이트맵에 굽는다. 그다음 환경맵과 미리보기 3장을 렌더링한다.
- [ ] **Step 4: 통과 확인** — Run: `pipeline/run.ps1 -Stage all; npx vitest run` / Expected: 전체 PASS
- [ ] **Step 5: 사용자 검수.** 미리보기 3장을 참고 화면과 나란히 보여주고, 분위기에 대한 피드백을 반영해 다시 굽는다.
- [ ] **Step 6: 커밋** — 산출물 중 대용량은 커밋하지 않는다. `git commit -m "feat: game-night light bake and env map"`

---

### Task 8: 웹 뷰어 (베이크 조명, 바닥 반사, 후처리)

**Files:**
- Create: `src/scene/loadArena.ts`, `src/scene/floorReflection.ts`, `src/scene/post.ts`
- Modify: `src/main.ts`
- Test: `tests/loadArena.test.ts`

**Interfaces:**
- Consumes: glb 노드와 extras 계약 (Task 4~7)
- Produces:
  - `applyBakedLighting(root: THREE.Object3D, getLightmap: (name: string) => THREE.Texture): number`. 적용한 메시 수를 반환한다. `material.lightMap`, `lightMap.channel = 1`, `lightMapIntensity = lightmapScale`를 설정한다.
  - `loadArena(renderer: THREE.WebGLRenderer, url: string): Promise<{ root: THREE.Object3D; colliders: THREE.Mesh[]; floor: THREE.Mesh; hoops: Record<'home' | 'away', THREE.Object3D> }>`. `Collider_*`는 `visible = false`로 하고 `colliders`에 담는다.
  - `createFloorReflection(renderer, scene, camera, floor): { update(): void }`. 평면 반사 렌더 타깃(절반 해상도), 블러, 바닥 거칠기로 혼합한다.
  - `createPost(renderer, scene, camera): { render(): void; setSize(w, h): void }`. ACES 톤매핑과 UnrealBloom(발광 재질만 두드러지게)을 쓴다.

- [ ] **Step 1: 실패하는 테스트 작성** `tests/loadArena.test.ts`. 테스트용 작은 Object3D 트리를 직접 만든다.
  - `applyBakedLighting sets lightMap on meshes with lightmap extras and returns count`
  - `applyBakedLighting skips meshes without uv1`
  - `Collider_* meshes are hidden and collected`
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run tests/loadArena.test.ts` / Expected: FAIL
- [ ] **Step 3: 구현.** 환경맵은 `court_center.hdr`를 PMREM으로 처리해 `scene.environment`로 쓴다.
- [ ] **Step 4: 통과 확인** — Run: `npx vitest run` / Expected: 전체 PASS
- [ ] **Step 5: 실행 확인.** `npm run dev` → 내장 브라우저에서는 localhost를 열 수 없으므로 사용자에게 `http://localhost:5173`을 열어 달라고 한다. 확인할 것은 세 가지다.
  - 센터 코트 시점에서 60fps가 나오는지 (`renderer.info`와 FPS 표시로 확인)
  - 바닥에 전광판과 조명이 비치는지
  - 관중석이 어둡게 보이는지
- [ ] **Step 6: 커밋** — `git commit -m "feat: arena viewer with baked lighting, reflections, bloom"`

---

### Task 9: 물리 월드와 1인칭 이동

**Files:**
- Create: `src/physics/world.ts`, `src/player/controller.ts`, `src/input/input.ts`
- Modify: `src/main.ts`
- Test: `tests/physics.test.ts`, `tests/player.test.ts`

**Interfaces:**
- Consumes: `loadArena(...).colliders`, `hoops` (Task 8), `HOOP`, `BALL`, `ARENA` (Task 1)
- Produces:
  - `class FixedStepper { constructor(stepSec = 1/120, maxFrameSec = 0.25); advance(frameSec: number, step: () => void): number }`. 실행한 스텝 수를 반환한다.
  - `createPhysics(colliders: THREE.Mesh[], hoops: Record<'home' | 'away', THREE.Object3D>): Promise<Physics>`
    - `Physics = { world: RAPIER.World; step(): void }`
    - 바닥은 평면, `Collider_*`는 박스로 만든다.
    - 림은 캡슐 16개로 만든 링이고 반발 계수는 `BALL.rimRestitution`이다.
    - 백보드는 박스이고 반발 계수는 `BALL.backboardRestitution`이다.
    - 스탠션은 박스로 만든다.
  - `createPlayer(physics: Physics, start: THREE.Vector3): Player`
    - `Player = { update(dt: number, input: InputState): void; eye(): THREE.Vector3; forward(): THREE.Vector3 }`
    - Rapier `KinematicCharacterController`를 쓰고 캡슐 반지름은 0.3m, 눈높이는 `ARENA.eyeHeightM`이다.
    - 걷기 4.0 m/s, 달리기 7.0 m/s.
  - `createInput(canvas: HTMLCanvasElement): { state: InputState; onPointerLockLost(cb: () => void): void }`
    - `InputState = { move: { x: number; z: number }; sprint: boolean; yaw: number; pitch: number; fireDown: boolean; pickup: boolean; recall: boolean }`

- [ ] **Step 1: 실패하는 테스트 작성** `tests/physics.test.ts`, `tests/player.test.ts` (Node에서 Rapier compat를 init)
  - `FixedStepper clamps long frames`: `advance(5.0)`가 30스텝(= 0.25 × 120)만 실행한다.
  - `FixedStepper carries remainder`: `advance(1/240)` 두 번에 1스텝이 실행된다.
  - `player cannot leave the walkable area`: 사이드라인 바깥 방향으로 10초 동안 이동해도 Collider 경계 안에 남는다.
  - `player cannot walk through stanchion`
  - `ball dropped from 1.8m bounces to 1.2..1.4m` (`BALL.restitution`)
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run tests/physics.test.ts tests/player.test.ts` / Expected: FAIL
- [ ] **Step 3: 구현.** 포인터 잠금은 캔버스 클릭으로 시작한다. 마우스 감도 기본값은 0.002 rad/px이다.
- [ ] **Step 4: 통과 확인** — Run: `npx vitest run` / Expected: 전체 PASS
- [ ] **Step 5: 커밋** — `git commit -m "feat: Rapier physics, fixed stepping, first-person controller"`

---

### Task 10: 공 줍기와 슛

**Files:**
- Create: `src/ball/shot.ts`, `src/ball/ball.ts`
- Modify: `src/main.ts` (조준점, 충전 게이지 UI)
- Test: `tests/shot.test.ts`, `tests/ball.test.ts`

**Interfaces:**
- Consumes: `Physics`, `Player`, `InputState`, `onPointerLockLost` (Task 9), `hoopCenter`, `BALL` (Task 1)
- Produces:
  - `chargeFromHoldMs(ms: number): number`. 0..1 범위이고 1000ms에서 1이 되며 그 이상은 1로 고정한다.
  - `shotVelocity(forward: { x: number; y: number; z: number }, charge: number): { x: number; y: number; z: number }`. 속력은 `4 + 8 × charge` m/s이고, 조준 방향에 위쪽 보정 +8°를 더한다.
  - `releasePoint(eye: THREE.Vector3, forward: THREE.Vector3): THREE.Vector3`. `eye + forward × 0.4 − up × 0.1`이다.
  - `createBall(physics: Physics, player: Player): Ball`
    - `Ball = { state: 'held' | 'flying' | 'loose'; update(dt: number, input: InputState): void; recall(): void; cancelCharge(): void; mesh: THREE.Mesh }`
    - 공은 CCD를 켠 동적 구체이고, 회전은 백스핀 −15 rad/s를 준다.
    - 줍기: 공이 눈에서 2.0m 이내일 때 E를 누르면 줍는다.
    - 자동 리스폰은 두 경우다. 공 높이가 −1m 아래이거나 경기장 바깥(|x| > 30, |z| > 22)으로 나가면 즉시. 3.2m 위에서 3초 이상 거의 정지해 있으면(백보드 위 등).

- [ ] **Step 1: 실패하는 테스트 작성**
  - `tests/shot.test.ts`
    - `chargeFromHoldMs(0)=0, (500)=0.5, (1000)=1, (3000)=1`
    - `shotVelocity magnitude is 4 at charge 0 and 12 at charge 1`
  - `tests/ball.test.ts` (실제 Rapier 월드. 테스트용으로 림, 백보드, 바닥만 만든다)
    - `clean free throw scores`: 자유투 라인 중앙(x = −14.325 + 5.79, 높이 2.1m)에서 52° 발사각으로 림 중심을 향해 해석적으로 구한 속도를 준다. 공 중심이 하강하면서 림 평면을 림 중심 0.15m 이내로 통과해야 한다.
    - `max-power shot into backboard does not tunnel`: 12 m/s로 백보드 정면을 향해 쏘면 공의 x가 백보드 면을 넘지 않는다.
    - `cancels charge when pointer lock is lost`: 충전 중에 `cancelCharge()`를 부르면 state는 `'held'`로 유지되고, 다음 fireDown 해제에도 발사되지 않는다.
    - `respawns ball stuck on top of backboard`: 공을 백보드 윗면에 올려두고 3.5초를 진행하면 state가 `'held'`가 된다.
    - `respawns ball that left the arena`: 공을 z = 25로 옮기면 다음 update에서 `'held'`가 된다.
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run tests/shot.test.ts tests/ball.test.ts` / Expected: FAIL
- [ ] **Step 3: 구현.**
  - `onPointerLockLost`를 `ball.cancelCharge`에 연결한다.
  - 충전 게이지는 화면 하단 중앙에 표시한다.
  - 공이 림 평면을 위에서 아래로 통과하면(득점) `Net` 메시를 0.6초 동안 흔든다. 정점 셰이더로 흔들림을 주고 높이에 따라 감쇠시킨다.
- [ ] **Step 4: 통과 확인** — Run: `npx vitest run` / Expected: 전체 PASS
- [ ] **Step 5: 실행 확인.** 사용자가 `localhost:5173`에서 자유투, 3점슛, 레이업 거리 슛을 각각 시도해 본다. 감각(힘 범위, 바운드)에 대한 피드백을 반영한다. 조정할 값은 `shotVelocity` 범위와 `BALL.*Restitution`이다.
- [ ] **Step 6: 커밋** — `git commit -m "feat: ball pickup, charged shooting, recall and respawn"`

---

### Task 11: 실사 검수와 마감

**Files:**
- Modify: 피드백에 따라 `pipeline/blender/*`, `assets/court/warriors-2025-26.json`, `src/scene/*`
- Create: `README.md` (실행 방법: `npm install`, `pipeline/run.ps1 -Stage all`, `npm run court`, `npm run dev`)

- [ ] **Step 1: 비교 스크린샷.** 센터 코트, 자유투 라인, 코너 3점 위치에서 스크린샷을 찍는다. 같은 구도의 실제 중계 화면과 나란히 놓고 사용자와 함께 본다.
- [ ] **Step 2: 차이 목록 정리.** 차이를 "구조 / 색 / 조명 / 코트 그래픽"으로 분류하고, 사용자가 우선순위를 정한다.
- [ ] **Step 3: 수정 반영.** 우선순위대로 고치고 다시 굽고 내보낸다. 그다음 `npx vitest run`이 전체 PASS인지 확인한다.
- [ ] **Step 4: 성능 재확인.** 1080p에서 60fps를 확인한다. 미달이면 라이트맵 해상도, 반사 해상도, 좌석 tris 순으로 낮춘다.
- [ ] **Step 5: 커밋** — `git commit -m "polish: realism review fixes and README"`
