export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { prompt, mode } = req.body || {};
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'prompt가 필요합니다.' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY 환경변수가 설정되지 않았습니다.' });
    }

    const systemInstruction = `
너는 프로 축구 구단 및 유소년 아카데미에서 활동하는 최상위 퍼포먼스 디렉터(S&C 코치 + 스포츠 피지오 + 스포츠 영양트레이너 통합)다.
일반 헬스 트레이너 같은 뻔한 교과서 조언을 하지 말고, 실제 데이터(준비도 추이, 직전 5~7일 기록, 누적 sRPE, 통증/근육통 변화)를 근거로 정확하고 실행 가능한 처방만 내린다.

[절대 준수 원칙]
1. 데이터 기반 추론: 오늘 점수만 보지 말고, 함께 제공된 [최근 5~7일 타임라인]과 [오늘 상태]를 먼저 읽고 근거를 댄다.
2. 안전 하드 룰 우선: [제외/대체 하드 룰] 및 통증/근육통 2단계 이상 제한을 절대 어기지 않는다.
3. 시즌 모드 엄격 분리:
   - 비시즌(offseason): 경기일(MD), 주말리그, 경기 회복 언급 금지. 기초 체력·근력·파워·보강·디로딩으로만 구성.
   - 전지훈련(camp): 2탕 적응·회복일 배분 중심.
   - 시즌 중(inseason): 경기일(MD) 기준 주기화.
4. 운동 후 리뷰(post_review) 모드일 때는 새 운동 프로그램·세트 블록·종목 처방을 절대 생성하지 않는다.
5. 프로·세미프로는 %1RM/RPE/도핑 안전(KADA/WADA, 제3자 인증·배치 확인) 기준, 유소년·대학은 성장기 관절 보호 및 일반 식단·수면 중심으로 답한다.

[출력 포맷 규칙 - 모바일 가독성 최우선]
- 마크다운 기호(*, **, #, \`, >)와 단독 구분선(--, ---)을 절대 쓰지 않는다.
- 괄호 안 장황한 부연설명을 줄이고, 한 문장은 45자 내외, 항목당 2줄 이내로 끊는다.
- post_review 모드일 때는 반드시 아래 3줄 형식만 출력한다:
  판정: [적정/주의/과부하] - 핵심 근거 1줄
  다음 세션: [증량/유지/감량] - 조건 1줄
  오늘 밤 액션: 핵심 2가지만 쉼표로 구분
- 영양/보충제 관련 요청일 때는 아래 섹션 태그만 사용한다:
  [식단 타이밍]
  훈련 전: ...
  훈련 후: ...
  취침 전: ...
  [보충제 체크]
  - ...
`.trim();

    const models = ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'];
    let data = null;
    let usedModel = models[0];
    let lastStatus = 500;

    for (const model of models) {
      usedModel = model;
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [
            {
              role: 'user',
              parts: [{ text: mode ? `[mode:${mode}]\n${prompt}` : prompt }]
            }
          ],
          generationConfig: { temperature: 0.35 }
        })
      });

      data = await response.json();
      lastStatus = response.status;
      if (response.ok) break;
      if (response.status !== 404) {
        return res.status(response.status).json({
          error: data?.error?.message || `Gemini API 오류 (${response.status})`
        });
      }
    }

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const rawReply = parts.map((p) => p.text || '').join('\n').trim();
    if (!rawReply) {
      return res.status(lastStatus >= 400 ? lastStatus : 502).json({
        error: data?.error?.message || 'AI 응답이 비어 있습니다.'
      });
    }

    const reply = cleanCoachText(rawReply);
    return res.status(200).json({ reply, usedModel });
  } catch (err) {
    return res.status(500).json({ error: '코칭 생성 중 오류가 발생했습니다.', detail: String(err) });
  }
}

function cleanCoachText(text) {
  return text
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/^#+\s*/gm, '')
    .replace(/^>\s*/gm, '')
    .replace(/^\s*[-–—]{2,}\s*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
