# LA Sunset

산타모니카 베이(Santa Monica Bay)의 노을과 밤바다를 실시간 ASCII 아트로 그려낸 인터랙티브 웹 아트입니다.

## Highlights

- **60초 일몰·밤 순환 사이클**: `afternoon` → `golden hour` → `pink sunset` → `starry night` → `dawn`으로 이어지는 연속 컬러 팔레트 및 대기광 변화
- **인트로 베일 전환**: 하단 코드 콘솔(`la_sunset.py`)이 타이핑된 뒤 미스트 베일이 내려가며 풀스크린 바다 화면으로 자연스럽게 전환
- **연속 수면 반사 및 윤슬**: 노을빛 태양 윤슬(`sunGlitter`)에서 은빛 달 윤슬(`moonGlitter`), 그리고 고요한 밤바다로 끊김 없이 이어지는 이중 레이어 물결 셰이더
- **Santa Monica Coastline**: 점진적으로 불이 들어오는 산타모니카 피어와 대관람차(Pacific Wheel), 수면 LED 반사, 캘리포니아 야자수, 돌고래, 유성, 해변 파라솔·선베드·랜턴 연출
- **Web Audio BGM**: 초기 `4.5s` / 루프 경계 `2.8s` 부드러운 페이드인이 적용된 배경음악 및 상단 `♪ sound` / `♪ muted` 토글
- **인터랙션**: 드래그 패닝, 수면 탭 리플(물결 파문), 마우스 휠 줌, 더블클릭 뷰 초기화

## Getting Started

```bash
npm install
npm run dev
```

### Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Vite 개발 서버 실행 |
| `npm run build` | TypeScript 타입 체크 (`tsc --noEmit`) 및 프로덕션 빌드 (`vite build`) |
| `npm run typecheck` | TypeScript 타입 체크 (`tsc --noEmit`) |
| `npm run preview` | 프로덕션 빌드 로컬 미리보기 (`vite preview`) |

## Structure

```text
la-sunset-ascii/
├── index.html
├── public/
│   └── audio/
│       └── across-the-table.mp3
└── src/
    ├── audio.ts              # Web Audio GainNode 페이드인 / 루프 컨트롤러
    ├── console.ts            # 인트로 코드 타이핑 콘솔
    ├── main.ts               # 입력 이벤트, 풀스크린 전환 및 루프 오케스트레이션
    ├── styles.css            # 풀스크린 스테이지, 미스트 베일 및 HUD 스타일
    └── renderer/
        └── sunset.ts         # ASCII 24-bit RGB + 블룸 셰이더 및 해변 오브젝트 렌더러
```
