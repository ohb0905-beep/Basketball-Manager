# 농구 감독모드 (Basketball Manager)

감독이 되어 팀을 꾸리고 시즌을 치르는 농구 게임이에요. 경기는 5대5 시뮬레이션 엔진으로 돌아가고, 3D 경기장에서 중계 화면으로 관전할 수 있어요.
실제 로고와 상표가 포함되어 있으니 **인터넷에 공개하거나 배포하지 마세요.**

## 실행

```powershell
npm install
```

```powershell
npm run dev
```

그다음 브라우저에서 http://127.0.0.1:5173/manager.html 을 여세요.

- 감독실(`manager.html`): 시즌 일정, 순위, 로스터, 빠른 진행, 저장을 다뤄요.
- 관전 화면(`match.html`): 감독실의 "관전하기"로 열려요. 배속, 교체, 수비 전술을 바꿀 수 있어요.
- 동작 미리보기(`moves.html`): 선수 동작을 하나씩 확인해요.

## 3D 경기장 만들기

관전 화면은 Blender로 만든 경기장 파일(`public/assets/`)을 읽어요. 완성된 파일이 저장소에 들어 있어서 보통은 바로 실행돼요. 큰 파일(`.glb`, `.hdr`)은 Git LFS로 올려 두었으니, 받은 뒤 경기장이 안 뜨면 `git lfs pull`을 실행하세요. 경기장을 고쳐서 다시 만들 때만 아래 명령을 쓰면 돼요.

```powershell
npm run court; npm run screens
```

```powershell
./pipeline/run.ps1 -Stage all
```

- 조명 굽기(`-Stage all`)는 RTX 5060 Ti에서 약 5분 걸려요.
- Blender 5.3이 필요해요. 경로는 `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`이고, `$env:BLENDER_EXE`로 바꿀 수 있어요.

## 구조

- `src/manager`: 리그 팩, 일정, 시즌, 빠른 시뮬레이션, 저장, 감독실 화면이에요.
- `src/match`: 5대5 경기 엔진, 로스터, 관전 화면, 선수 동작이에요.
- `src/court/spec.ts`: 모든 치수의 단일 원본이에요. `pipeline/spec.json`으로 내보내 Blender도 같은 값을 써요.
- `src/scene`, `src/physics`: 경기장 조명·반사·블룸과 공 물리를 담당해요.
- `pipeline/blender/*`, `tools/*`: 경기장을 절차적으로 만들고 코트·전광판 그래픽을 생성해요.
- `assets/LICENSES.md`: 모든 외부 파일의 출처와 라이선스를 기록해요.

테스트는 아래 명령으로 실행해요.

```powershell
npm test
```
