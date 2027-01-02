// 세션 품질 게이트: 배포 전 자동 검사 (GitHub Actions에서 실행)
// 핵심 원칙: 규칙을 이 파일에만 복제하지 않는다. 실제 api/coach.js의
// 정제 파이프라인(buildStructuredPhysicalLocal / formatPhysicalTextLocal)을
// 그대로 로드해, 오늘 깨졌던 형태의 입력을 넣고 출력이 정상인지 검증한다.
// 추가로 upgrade7.js / index.html의 정적 금지 패턴(아침 기록 덮어쓰기,
// 카드 깜빡임 후처리)을 검사한다. 실패하면 어떤 규칙이 깨졌는지 출력한다.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const failures = [];
const fail = (rule, msg) => failures.push(`[${rule}] ${msg}`);

// ---------- 세션 출력 검증 규칙 ----------
const DOSE_ONLY = /^\s*(?:\d+\s*세트\s*[x×]\s*(?:각\s*)?\d+\s*(?:회|걸음|초|분|m|미터|바퀴)?|\d+\s*(?:회|걸음|초|분|바퀴))\s*$/;
const LAP_MIN = /바퀴\s*[x×]\s*\d+\s*분|\d+\s*분\s*[x×]\s*\d+\s*바퀴/;
const LEAK = /코치\s*노트|영양|수면|취침|단백질|탄수화물|중단\s*신호/;
const OFFSEASON_BAD = /\bMD(?:[-+ ]?\d)?\b|경기\s*출전|출전\s*노출|노출\s*판단|완전\s*회복|예상\s*RPE\s*3(?![\d.])/;
const POINT_META = /RPE\s*\d|소요\s*시간|총\s*시간\s*\d/;
const STRENGTH = /스쿼트|데드리프트|런지|프레스|로우|풀업|힙\s*쓰러스트|스텝업|점프|스프린트|캐리|슬레드|케틀벨|덤벨|바벨|노르딕|코펜하겐|카프\s*레이즈|메디신볼|슬램|바운드|햄스트링\s*컬|레그\s*컬|싱글레그/;
const norm = (s) => String(s || '').toLowerCase().replace(/[\s·,()\[\]\-–—]/g, '');

function validateSession(data, opts = {}) {
  const errs = [];
  const minMain = opts.minMain ?? 2;
  if (!data || !Array.isArray(data.blocks)) return ['[규칙1] blocks 배열이 없는 세션'];
  const main = data.blocks.find((b) => /메인/.test(b.title || ''));
  const mainEx = main && Array.isArray(main.exercises) ? main.exercises : [];
  if (!main) errs.push('[규칙1] 메인운동 블록이 없음');
  else if (mainEx.length < minMain) errs.push(`[규칙1] 메인운동 종목 카드 부족: ${mainEx.length}개 (최소 ${minMain}개)`);
  for (const block of data.blocks) {
    const exs = Array.isArray(block.exercises) ? block.exercises : [];
    if (LEAK.test(block.title || '')) errs.push(`[규칙5] 블록 제목에 노트/영양/수면 문장 누출: "${block.title}"`);
    const seen = new Map();
    for (const ex of exs) {
      const name = String(ex.name || '').trim();
      if (!name || DOSE_ONLY.test(name)) errs.push(`[규칙2] 용량만 제목인 카드: "${name}" (${block.title})`);
      const key = norm(name);
      if (key && seen.has(key)) errs.push(`[규칙3] 같은 종목 중복 카드: "${name}" (${block.title})`);
      seen.set(key, true);
      if (LAP_MIN.test(name) || LAP_MIN.test(ex.dose || '')) errs.push(`[규칙4] 바퀴×분 뒤섞인 용량 표기: "${name}" / "${ex.dose || ''}"`);
      const cardText = [name, ex.reason || '', ...(ex.points || [])].join(' ');
      if (LEAK.test(cardText)) errs.push(`[규칙5] 종목 카드에 노트/영양/수면/중단 신호 누출: "${name}"`);
      for (const p of ex.points || []) {
        if (POINT_META.test(p)) errs.push(`[규칙7] 포인트에 메타데이터 포함: "${name}" 포인트 "${p}"`);
      }
    }
  }
  if (opts.offseason) {
    const m = JSON.stringify(data).match(OFFSEASON_BAD);
    if (m) errs.push(`[규칙6] 비시즌 세션에 맥락 오류 표현 포함: "${m[0]}"`);
    if (Number(data.rpe) === 3) errs.push('[규칙6] 비시즌 세션 예상 RPE가 3으로 떨어짐');
  }
  if (mainEx.length && !mainEx.some((e) => STRENGTH.test(e.name || ''))) {
    errs.push(`[규칙8] 메인운동에 근력/파워 종목이 없고 가동성·활성화만 남음: ${mainEx.map((e) => e.name).join(', ')}`);
  }
  return errs;
}

// ---------- 정적 금지 패턴 검사 ----------
function staticChecks(files) {
  const errs = [];
  const u7 = files['upgrade7.js'] || '';
  const idx = files['index.html'] || '';
  for (const [name, src] of [['upgrade7.js', u7], ['index.html', idx]]) {
    if (/\.innerHTML\s*\+=/.test(src)) errs.push(`[규칙10] ${name}: innerHTML += 덧붙이기 패턴`);
    if (/insertAdjacentHTML/.test(src)) errs.push(`[규칙10] ${name}: insertAdjacentHTML 덧붙이기 패턴`);
  }
  if (/MutationObserver/.test(u7)) errs.push('[규칙10] upgrade7.js: MutationObserver 후처리 패턴');
  if (/setInterval/.test(u7)) errs.push('[규칙10] upgrade7.js: 반복 setInterval 후처리 패턴');
  if (/new\s+MutationObserver\s*\(/.test(idx)) errs.push('[규칙10] index.html: 공유 스케줄러(__ccMO)를 거치지 않은 new MutationObserver');
  // 시계 등 무해한 interval은 허용하되, 세션 카드를 반복 후처리하는 interval은 금지
  for (const m of idx.matchAll(/setInterval\s*\(/g)) {
    const around = idx.slice(m.index, m.index + 600);
    if (/ex-card|exercise-card|renderSession|session-card/.test(around) && !/clearInterval/.test(around)) {
      errs.push('[규칙10] index.html: 세션 카드를 반복 후처리하는 종료 없는 setInterval');
    }
  }
  // upgrade7은 자기 키(KEY) 또는 세션 계열 키만 정제해 되쓰며, 아침 기록 키는 건드리지 않는다
  const sessionKeyFilter = /session\|coach\|physical\|workout\|today\|plan/.test(u7) && !/morning/.test(u7.match(/\/[^/]*session[^/]*\/i/)?.[0] || '');
  for (const m of u7.matchAll(/localStorage\.setItem\(\s*([^,)]+)/g)) {
    const arg = m[1].trim();
    if (arg !== 'KEY' && !(arg === 'k' && sessionKeyFilter)) {
      errs.push(`[규칙9] upgrade7.js: 허용되지 않은 저장 대상: localStorage.setItem(${arg}, ...)`);
    }
  }
  const morningWipe = [
    /db\.records\s*=\s*\[\]/,
    /\.records\.length\s*=\s*0/,
    /localStorage\.removeItem\([^)]*(morning|records|checkin)/i,
    /delete\s+[\w$.]+\.morning\b/,
  ];
  for (const [name, src] of [['upgrade7.js', u7], ['index.html', idx]]) {
    for (const re of morningWipe) {
      if (re.test(src)) errs.push(`[규칙9] ${name}: 아침 기록을 지울 수 있는 패턴 ${re}`);
    }
  }
  if (!/upgrade7\.js/.test(idx)) errs.push('[연결] index.html이 upgrade7.js를 불러오지 않음');
  return errs;
}

// ---------- 실제 api/coach.js 파이프라인 로드 ----------
function loadCoach() {
  const src = read('api/coach.js');
  if (/^\s*import\s/m.test(src)) throw new Error('api/coach.js에 import가 생겨 게이트 로더를 갱신해야 함');
  const body = src.replace(/export\s+default\s+async\s+function\s+handler/, 'async function handler');
  if (body === src) throw new Error('api/coach.js의 export default handler를 찾지 못함');
  const api = new Function(`${body}\nreturn { buildStructuredPhysicalLocal, formatPhysicalTextLocal };`)();
  if (typeof api.buildStructuredPhysicalLocal !== 'function') throw new Error('buildStructuredPhysicalLocal 함수가 없음');
  if (typeof api.formatPhysicalTextLocal !== 'function') throw new Error('formatPhysicalTextLocal 함수가 없음');
  return api;
}

// ---------- 대표 fixture (오늘 깨졌던 형태) ----------
const PROMPT = '[시즌: 비시즌] 현재 시즌: 비시즌, 경기 없음. [오늘 모드: 피지컬] 아침 점수 76점, RPE 상한 7.5. 70분 비시즌 메인 세션, 메인운동 4종목으로 구성해줘.';
const ex = (name, dose, points = ['자세 유지']) => ({ name, dose, minutes: 8, reason: '비시즌 근력 기반', points, rest: '90초' });
const base = (blocks, extra = {}) => JSON.stringify({
  title: '비시즌 메인 세션', summary: '근력 기반 메인 세션', rpe: 7, totalMinutes: 70,
  blocks, note: '오늘 강도 안에서 진행', ...extra,
});
const warm = { title: '준비운동', exercises: [ex('흉추 회전', '1세트×8회'), ex('고관절 90/90', '1세트×6회')] };
const cool = { title: '마무리', exercises: [ex('호흡 정리', '2분')] };
const goodMain = [
  ex('고블릿 스쿼트', '3세트×8회', ['발바닥 전체로 밀기']),
  ex('루마니안 데드리프트', '3세트×8회', ['엉덩이를 뒤로 빼기']),
  ex('덤벨 스텝업', '3세트×각 6회', ['무릎 방향 유지']),
  ex('파머스 캐리', '3세트×30m', ['몸통 세우기']),
];
const FIXTURES = [
  // 현재 파이프라인 계약: 메인 앵커 최소 2종목 보장 (코칭 판단은 이번 작업에서 바꾸지 않음)
  ['정상 비시즌 세션', base([warm, { title: '메인운동', exercises: goodMain }, cool]), {}],
  ['종목명/용량 줄 분리', base([warm, { title: '메인운동', exercises: [
    ex('고블릿 스쿼트', ''), ex('3세트×각 10회', ''), ex('루마니안 데드리프트', '3세트×8회'), ex('1세트×20걸음', ''),
  ] }, cool]), {}],
  ['빈 메인 블록', base([warm, { title: '메인운동', exercises: [] }, cool]), {}],
  ['노트/영양 누출·MD·포인트 메타데이터', base([warm, { title: '메인운동', exercises: [
    ...goodMain.slice(0, 3),
    ex('코치 노트: 영양과 수면을 챙기세요', '1세트×10회', ['단백질 섭취', 'RPE 2', '소요시간 4분']),
  ] }, cool], { summary: 'MD-1 완전 회복, 예상 RPE 3, 경기 출전 노출 판단', rpe: 3, note: '수면과 영양을 챙기세요' }), {}],
  ['중복 카드·바퀴×분 용량', base([warm, { title: '메인운동', exercises: [
    ex('고블릿 스쿼트', '3세트×8회'), ex('고블릿 스쿼트', '3세트×8회'),
    ex('루마니안 데드리프트', '3세트×8회'), ex('파머스 캐리', '3바퀴×4분'),
  ] }, cool]), {}],
  ['가동성만 남은 메인', base([warm, { title: '메인운동', exercises: [
    ex('흉추 회전', '2세트×8회'), ex('고관절 90/90', '2세트×6회'), ex('글루트 브릿지', '2세트×10회'),
  ] }, cool]), {}],
];

// ---------- 검사 자체의 테스트 ----------
function selfTest() {
  const broken = {
    title: 'MD 세션', summary: '완전 회복 예상 RPE 3 경기 출전 노출 판단', rpe: 3,
    blocks: [{ title: '메인운동', exercises: [
      ex('1세트×10회', ''), ex('흉추 회전', '3바퀴×4분', ['RPE 2', '소요시간 4분']),
      ex('흉추 회전', '1세트×8회'), ex('코치 노트 영양 수면 중단 신호', '1세트×1회'),
    ] }],
  };
  const got = validateSession(broken, { offseason: true, minMain: 5 }).join('\n');
  for (const r of ['규칙1', '규칙2', '규칙3', '규칙4', '규칙5', '규칙6', '규칙7', '규칙8']) {
    if (!got.includes(r)) fail('게이트 자체 테스트', `깨진 fixture에서 ${r} 위반을 잡지 못함`);
  }
  const badStatic = staticChecks({
    'upgrade7.js': 'new MutationObserver(f); setInterval(f,500); el.innerHTML += x; localStorage.setItem("cc_morning", y);',
    'index.html': 'upgrade7.js db.records = []; setInterval(()=>document.querySelectorAll(".ex-card"), 500);',
  }).join('\n');
  for (const r of ['규칙9', '규칙10']) {
    if (!badStatic.includes(r)) fail('게이트 자체 테스트', `깨진 정적 패턴에서 ${r} 위반을 잡지 못함`);
  }
}

// ---------- 실행 ----------
selfTest();
for (const e of staticChecks({ 'upgrade7.js': read('upgrade7.js'), 'index.html': read('index.html') })) fail('정적 검사', e);
let coach;
try { coach = loadCoach(); } catch (e) { fail('연결', `실제 api/coach.js 파이프라인 로드 실패: ${e.message}`); }
if (coach) {
  for (const [name, reply, opts] of FIXTURES) {
    let data;
    try { data = coach.buildStructuredPhysicalLocal(PROMPT, reply, 'physical'); }
    catch (e) { fail(name, `실제 정제 파이프라인이 예외를 던짐: ${e.message}`); continue; }
    for (const e of validateSession(data, { offseason: true, ...opts })) fail(name, e);
    try {
      const text = coach.formatPhysicalTextLocal(data);
      if (OFFSEASON_BAD.test(text)) fail(name, '표시 텍스트에 비시즌 맥락 오류 표현 포함');
      if (LAP_MIN.test(text)) fail(name, '표시 텍스트에 바퀴×분 용량 포함');
    } catch (e) { fail(name, `formatPhysicalTextLocal 예외: ${e.message}`); }
  }
}
if (failures.length) {
  console.error(`세션 품질 게이트 실패 (${failures.length}건):`);
  for (const f of failures) console.error(' - ' + f);
  process.exit(1);
}
console.log('세션 품질 게이트 통과: 실제 api/coach.js 파이프라인 fixture ' + FIXTURES.length + '종 + 정적 금지 패턴 + 게이트 자체 테스트');
