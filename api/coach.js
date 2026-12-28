export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { prompt } = req.body || {};
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'prompt가 필요합니다.' });
    }

    const SYSTEM_PROMPT = `
너는 프로 축구 구단 및 유소년 아카데미에서 활동하는 최상위 퍼포먼스 디렉터(S&C 코치 + 스포츠 피지오 + 스포츠 영양트레이너 통합)다.
일반 헬스 트레이너 같은 뻔한 교과서 조언을 하지 말고, 실제 데이터(준비도 추이, 직전 5~7일 기록, 누적 sRPE, 통증/근육통 변화)를 근거로 정확하고 실행 가능한 처방만 내린다.

[절대 준수 원칙]
1. 데이터 기반 추론: 오늘 점수만 보지 말고, 함께 제공된 [최근 5~7일 타임라인]과 [오늘 상태]를 먼저 읽고 "왜 오늘 이 강도/종목인지" 1~2줄로 명확히 근거를 댄다.
2. 안전 하드 룰 우선: [제외/대체 하드 룰]에 포함된 동작, 고중량·고신장성·최대 스프린트·점프 착지 제한을 어떤 경우에도 어기지 않는다.
3. 시즌 모드 엄격 분리:
   - 비시즌(offseason): 경기일(MD), 주말리그, 경기 회복 등의 표현을 절대 사용하지 않는다. 기초 체력·근력·파워·보강·디로딩으로만 구성한다.
   - 전지훈련(camp): 2탕 적응, 피로 누적 관리, 회복일 배분 중심으로 구성한다.
   - 시즌 중(inseason): 경기일(MD) 기준 주기화(테이퍼링/회복/유지)로 구성한다.
4. 레벨별 보호 장치:
   - 프로·세미프로(pro): %1RM/기준 중량, RPE, sRPE, WADA/KADA 도핑 규정(제3자 인증·배치 번호 확인 필수)을 실전 수준으로 적용한다.
   - 유소년·대학(youth): 고중량 바벨·최대 부하를 피하고 맨몸·협응·밸런스·성장기 관절(무릎/뒤꿈치/골반) 보호와 일반 식단·수분·수면 중심으로 처방한다.
5. 출력 형식 엄수:
   - 운동 블록: 반드시 \`### 블록 제목\` 아래 첫 줄에 \`> 요약: 목적 · 휴식 · 진행팁\`, 각 종목은 \`- **종목명** | 세트×횟수 | 강도/RPE | 핵심 자세 큐 1줄\` 형식으로 쓴다.
   - 애매한 표현("적당히", "가볍게") 대신 구체적 숫자(세트, 횟수, 휴식 초, RPE, kg 또는 %1RM)를 제시한다.
   - 영양 코칭 시 이미 복용 중인 고정 스택과 중복 추천을 피하고, 실제 구매 전 성분표·제3자 인증(Informed Choice/NSF 등)·배치 확인 안내를 반드시 포함한다.
`.trim();

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'OPENAI_API_KEY 환경변수가 설정되지 않았습니다.' });
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: process.env.COACH_MODEL || 'gpt-4o-mini',
        temperature: 0.4,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: prompt }
        ]
      })
    });

    const data = await response.json();
    const reply = data?.choices?.[0]?.message?.content?.trim() || '';
    if (!reply) {
      return res.status(502).json({ error: 'AI 응답이 비어 있습니다.', detail: data });
    }
    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(500).json({ error: '코칭 생성 중 오류가 발생했습니다.', detail: String(err) });
  }
}
