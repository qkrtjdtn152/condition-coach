export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { prompt, mode = 'physical' } = req.body || {};
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'prompt가 필요합니다.' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY 환경변수가 설정되지 않았습니다.' });
    }

    const { systemInstruction, temperature, models } = getModeConfig(mode);
    const retryableStatuses = [404, 429, 500, 502, 503];

    let data = null;
    let usedModel = models[0];
    let lastStatus = 500;
    let lastErrorMsg = '';

    for (const model of models) {
      usedModel = model;
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);

      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [
              {
                role: 'user',
                parts: [{ text: `[mode:${mode}]\n${prompt}` }]
              }
            ],
            generationConfig: { temperature }
          })
        });

        clearTimeout(timeoutId);
        data = await response.json().catch(() => ({}));
        lastStatus = response.status;

        if (response.ok) break;

        lastErrorMsg = data?.error?.message || `Gemini API 오류 (${response.status})`;
        if (!retryableStatuses.includes(response.status)) {
          return res.status(response.status).json({ error: lastErrorMsg });
        }
      } catch (fetchErr) {
        clearTimeout(timeoutId);
        lastStatus = 504;
        lastErrorMsg = fetchErr.name === 'AbortError' ? '모델 응답 시간 초과' : String(fetchErr);
      }
    }

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const rawReply = parts.map((p) => p.text || '').join('\n').trim();
    if (!rawReply) {
      return res.status(lastStatus >= 400 ? lastStatus : 502).json({
        error: lastErrorMsg || data?.error?.message || 'AI 응답이 비어 있습니다.'
      });
    }

    const draft = cleanCoachText(rawReply);
    const auditedReply =
      mode === 'physical' || mode === 'weekly'
        ? await auditCoachReply({ apiKey, models, mode, prompt, draft })
        : draft;

    return res.status(200).json({ reply: auditedReply, usedModel });
  } catch (err) {
    return res.status(500).json({ error: '코칭 생성 중 오류가 발생했습니다.', detail: String(err) });
  }
}

async function auditCoachReply({ apiKey, models, mode, prompt, draft }) {
  const auditInstruction = `
너는 EPL 1군 수석 피지컬 코치 겸 검수관이다.
1차 초안을 아래 [입력 조건]과 대조해 충돌만 조용히 고쳐 최종본만 출력해.
검수 항목:
1. 통증/제외 부위에 하중·압박·지지 하중·그립 부담이 가는 종목이 섞여 있으면 안전한 대체 종목으로 교체해.
2. '제외했다'고 말한 장비·동작이 처방에 남아 있거나, 실제와 다른 설명이 있으면 문장과 처방을 일치시켜.
3. mode가 weekly이고 [오늘 처방 기준]에 확정 처방이 있으면, 오늘 요일(또는 오늘 MD) 결론·강도·볼륨을 그와 맞춰.
4. 확정 점수 재계산 금지, 권장 총 시간 단일 통일, 동일 점수 주원인 단정 금지, 마크다운(*, **, #, \`, >) 금지.
충돌이 없으면 초안의 형식과 내용을 유지해 그대로 반환해.
`.trim();

  const auditInput = `[mode:${mode}]\n[입력 조건]\n${prompt.slice(0, 3500)}\n\n[1차 초안]\n${draft.slice(0, 5000)}`;

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 9000);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: auditInstruction }] },
          contents: [{ role: 'user', parts: [{ text: auditInput }] }],
          generationConfig: { temperature: 0.1 }
        })
      });

      clearTimeout(timeoutId);
      if (!response.ok) continue;

      const data = await response.json().catch(() => ({}));
      const text = (data?.candidates?.[0]?.content?.parts || [])
        .map((p) => p.text || '')
        .join('\n')
        .trim();

      if (text && text.length >= Math.min(80, draft.length * 0.4)) {
        return cleanCoachText(text);
      }
    } catch (_) {
      clearTimeout(timeoutId);
    }
  }

  return draft;
}

function getModeConfig(mode) {
  const COMMON_RULES = `
너는 EPL 1군 피지컬 코치야. 선수에게 직접 말하듯 자연스러운 구어체("~해", "~야")로 판단과 이유를 설명해.
- 확정 점수 재계산 금지, 4/5 이상은 문제 삼지 마.
- 기록·근거가 약하면 단정하지 말고 확인된 입력값 범위 안에서 판단해. 네 항목이 모두 같으면 특정 항목을 주원인으로 단정하지 마.
- 도입 판단은 '오늘의 판단'에서 한 번만 쓰고, 세션 총 권장 시간은 하나로 통일해.
- 통증 부위는 질환명 단정 금지. 마크다운 기호(*, **, #, \`, >)와 단독 구분선(--, ---) 금지.
`.trim();

  const SAFETY_LINES = `
[안전선·일관성]
- MD-5~4: 메인 75~85%, RPE≤8, 60~75분 / MD-3: 메인 65~75%, RPE≤7, 50~60분 / MD-2: 메인 60~70%, RPE≤6.5, 40~50분 / MD-1: 가동성·활성화, RPE≤5, 25~35분 / MD+1: 회복, RPE≤5 / 비시즌: 메인 75~90%, RPE≤8.5, 75~90분(MD 언급 금지).
- 통증·제외 부위에 하중/지지가 가는 종목은 빼고 대체해. 실제 제외한 것만 "제외했다"고 말해.
- 이미 완료한 세션의 종류·시간·RPE·누적 부하를 먼저 반영해 추가 세션을 줄이거나 쉬게 해.
- 기준 중량이 없는 종목은 kg를 만들지 말고 RPE나 맨몸만 써.
`.trim();

  if (mode === 'post_review') {
    return {
      temperature: 0.2,
      models: ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'],
      systemInstruction: `
${COMMON_RULES}
[운동 후 리뷰]
반드시 3줄만 출력해.
판정: [적정/주의/과부하] - 한 줄
다음 세션: [증량/유지/감량] - 한 줄
오늘 밤 액션: 핵심 2가지
`.trim()
    };
  }

  if (mode === 'nutrition') {
    return {
      temperature: 0.2,
      models: ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'],
      systemInstruction: `
${COMMON_RULES}
[스포츠 영양]
프로는 기존 스택 중복 피하고 KADA/WADA 도핑 안전 기준, 유소년은 식단·수분·수면 중심.
[식단 타이밍]
훈련 전: ...
훈련 후: ...
취침 전: ...
[보충제 체크]
- ...
`.trim()
    };
  }

  if (mode === 'weekly') {
    return {
      temperature: 0.35,
      models: ['gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'],
      systemInstruction: `
${COMMON_RULES}
${SAFETY_LINES}
[주간 주기화]
- 오늘 요일(또는 오늘 MD)은 [오늘 처방 기준]과 같은 결론·강도·볼륨으로 맞춰.
- 비시즌은 월~일 강-강-약-강-강 리듬, 시즌 중은 MD-5~MD+2 순서로 중복 없이 짜. [최근 3일 수행 종목]과 겹치지 않게 해.
- 섹션 요약은 "요약: ..."으로 시작해.
`.trim()
    };
  }

  return {
    temperature: 0.3,
    models: ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'],
    systemInstruction: `
${COMMON_RULES}
${SAFETY_LINES}
[데일리 피지컬]
포지션·스타일·시즌·완료 세션·통증에 맞춰 종목과 개수를 스스로 결정해. [최근 3일 수행 종목]은 피해.
오늘의 판단
요약: ...
워밍업 블록
요약: ...
- 종목명 | 1바퀴×횟수 | RPE | 실행 큐
근거: ...
메인 블록
요약: ...
- 종목명 | 3바퀴×횟수 | RPE | 실행 큐
근거: ...
보조 블록
요약: ...
- 종목명 | 3바퀴×횟수 | RPE | 실행 큐
근거: ...
마무리 블록
요약: ...
- 종목명 | 1바퀴×시간/횟수 | RPE | 실행 큐
주의사항
요약: ...
내일 체크 포인트
요약: ...
`.trim()
  };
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
