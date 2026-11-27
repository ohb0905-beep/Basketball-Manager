# Chase Center — 실사형 농구장 체험 (개인용, 로컬 전용)

골든스테이트 워리어스의 Chase Center를 경기 날 밤 조명으로 재현했어요. 브라우저에서 1인칭으로 걸어 다니며 슛을 던질 수 있어요.
실제 로고와 상표가 포함되어 있으니 **인터넷에 공개하거나 배포하지 마세요.**

## 실행

```powershell
npm install
```

```powershell
npm run court; npm run screens
```

```powershell
./pipeline/run.ps1 -Stage all
```

```powershell
npm run dev
```

그다음 브라우저에서 http://127.0.0.1:5173 을 여세요.

- 조명 굽기(`-Stage all`)는 이 PC(RTX 5060 Ti)에서 약 5분 걸려요.
- Blender 5.3이 필요해요. 경로는 `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`이고, `$env:BLENDER_EXE`로 바꿀 수 있어요.

## 조작

| 키 | 동작 |
|---|---|
| 화면 클릭 | 시작 (마우스 잠금) |
| WASD / Shift | 이동 / 달리기 |
| 마우스 | 시점 |
| 왼쪽 버튼 꾹 → 놓기 | 슛 (오래 누를수록 세게, 1초에 최대) |
| E | 2m 안의 공 줍기 |
| R | 공을 손으로 소환 |
| Esc | 일시정지 |

## 구조

- `src/court/spec.ts`: 모든 치수의 단일 원본이에요. `pipeline/spec.json`으로 내보내 Blender도 같은 값을 써요.
- `tools/court`: 코트 바닥 그래픽 생성기(SVG → PNG)예요.
- `tools/screens`: 전광판과 LED 띠 이미지를 만들어요.
- `pipeline/blender/*`: 경기장을 절차적으로 생성하고, Cycles로 라이트맵·환경맵을 구운 뒤 glb로 내보내요.
- `src/scene`: 베이크 조명, 바닥 반사, 블룸, 톤매핑을 담당해요.
- `src/physics`, `src/player`, `src/ball`: Rapier 물리, 1인칭 이동, 슛을 담당해요.
- `assets/LICENSES.md`: 모든 외부 파일의 출처와 라이선스를 기록해요.

테스트는 아래 명령으로 실행해요.

```powershell
npm test
```
