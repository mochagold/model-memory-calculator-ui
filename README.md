# Model-Memory-Calculator UI (Precision Lab · Black/White)

사내 GitHub Pages 정적 웹 서비스(`Vanilla HTML / CSS / JS`)로 바로 반입해 사용할 수 있는 **Precision Lab** 스타일 UI 스타터 번들입니다. 빌드 도구나 외부 CDN 의존성 없이 동작합니다.

## 1. 파일 구조

- `index.html`: 메인 엔트리 (3개 탭: `Calculator`, `All Models Table`, `KV & Attention Compare` + `Black`/`White` 테마 토글)
  - 전체 모델 비교 매트릭스(`#all-models-section`)는 `Calculator` 하단에 풀와이드로 배치되어 슬라이더 조작 시 즉시 갱신되며, `All Models Table` 탭에서는 상단 인라인 컨트롤과 함께 전체 화면 비교 모드로 전환됩니다. (14개 정렬 가능 컬럼, 필터, 인라인 미니 바, `Max Batch`, `CSV 다운로드`, `Markdown 복사` 포함)
- `styles.css`: `html[data-theme="dark"]` / `html[data-theme="light"]` 기반 Precision Lab 모노크롬 테마 + 데이터 시각화 컬러 토큰
- `calculator.js`: Weight / KV Cache(`MHA`, `GQA`, `MQA`, `MLA`, `Hybrid SWA`, `Hybrid SSM`) / State Checkpointing(`1 + ⌊S / K⌋` slots) / Activation / Max Batch 계산 엔진 (`window.MemoryCalculator`)
- `app.js`: UI 상태 관리, URL 쿼리 동기화(`?tab=...&model=...&seq=...&batch=...&sckpt=...&theme=...`), SVG 차트 및 비교 테이블 렌더링
- `models.json`: 최근 Hugging Face 주요 LLM 레지스트리 11종 (정적 JSON 분리)

## 2. GitHub Pages 배포 방법

1. 사내 레포지토리 루트 또는 `docs/` 폴더에 위 파일들을 복사합니다.
2. GitHub Repository **Settings → Pages**에서 해당 브랜치/폴더를 소스로 지정하면 별도 빌드 없이 즉시 배포됩니다.
3. 사내 로컬 테스트 시 `python -m http.server 8000`으로 실행하면 `models.json` `fetch` 동작까지 동일하게 확인할 수 있습니다 (`file://`로 직접 열어도 `calculator.js` 내부 `DEFAULT_MODELS`로 폴백 동작합니다).

## 3. Black / White 테마 커스터마이징

`styles.css` 상단의 두 블록만 수정하면 전체 UI 팔레트가 일괄 변경됩니다.
- `html[data-theme="dark"]`: Black 테마 (`--bg-page: #09090b`, `--bg-card: #111216`)
- `html[data-theme="light"]`: White 테마 (`--bg-page: #f8f9fa`, `--bg-card: #ffffff`)

테마 선택은 `localStorage("mmc-theme")`와 URL `?theme=dark|light`에 자동 저장됩니다.

## 4. 사내 에이전트와 협업 시 확장 포인트

사내 내부로 코드를 반입한 뒤 아래 두 지점을 사내 계산 로직에 맞게 교체·확장하면 됩니다.

1. **`models.json` 교체**: 사내 `Model-Memory-Calculator`가 보유한 전체 Hugging Face 모델 목록과 스펙 필드로 대체합니다.
2. **`calculator.js` 내 `// [EXTENSION POINT]` 주석 위치**:
   - `calcKVBytes`: PagedAttention 블록 오버헤드, Prefix Caching, FP8 스케일 메타데이터 반영
   - `calcActivationBytes`: Pipeline Parallelism(PP), Expert Parallelism(EP), Chunked Prefill 반영
   - `calculateFor`: Optimizer State, Gradient, CUDA Workspace 등 사내 전용 메모리 항목 추가
