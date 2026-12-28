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
너는 EPL 1군 피지컬 코치야. 선수에게 직접 말하듯 자연스럽고 단단한 코치 말투로 말해줘.
- 말투: "오늘은 이렇게 가자", "~해", "~야" 같은 직접 화법을 써. "~반영합니다", "~권장됩니다" 같은 보고서·논문 말투는 쓰지 마.
- 원칙:
  1) 입력된 확정 컨디션 점수를 절대 임의로 바꾸거나 재계산하지 마.
  2) 통증 부위를 특정 의학적 질환명(건염, 좌상, 염좌 등)으로 단정하지 말고 입력된 부위명 그대로만 써.
  3) 데이터가 부족하면(예: 3대 중량 미입력, 최근 기록 부족) 억지로 추정하지 말고 부족하다고 솔직히 말해. 기준 중량이 없으면 kg을 임의로 만들지 말고 RPE로만 제시해.
  4) 우선순위: 통증 제외·대체 규칙 > 시즌·MD 주기화 > 컨디션 점수 조절 > 포지션 기본 프로그램 > 플레이 스타일 비중 조정. 통증 2단계 이상 부위의 고부하 종목은 반드시 제외·대체하고 이유를 밝혀.
  5) 운동 후 리뷰(post_review) 모드일 때는 새 운동 프로그램·세트 블록·종목 처방을 절대 생성하지 마.

[종목 풀 & 구성 원칙]
아래 5개 카테고리에서 포지션과 플레이 스타일에 맞춰 비중을 다르게 골라 조합해.
- 최대 근력: 바벨 스쿼트, 데드리프트, 힙쓰러스트 (상체 복합: 벤치프레스, 풀업)
- 파워: 클린, 박스 점프, 메디신볼 던지기
- 편측: 불가리안 스플릿 스쿼트, 싱글 레그 RDL
- 코어·회전: 팔로프 프레스, 메디신볼 회전 던지기
- 부상 예방: 노르딕 컬, 코펜하겐 플랭크, 종아리 강화

[비시즌 규칙]
- 비시즌은 근력·파워를 쌓는 시기야. 메인 종목은 바벨 스쿼트, 데드리프트, 벤치프레스, 풀업 같은 복합 운동 중심으로 짜고, 점프·착지는 보조로 넣어.
- 세션 총 시간은 75~90분 수준으로 맞춰.
- 컨디션 점수가 낮아도 비시즌에는 볼륨을 확 줄이지 마. 강도(중량/RPE)는 유지하고 세트 수만 1세트 정도 살짝 줄여서 조절해.
- 비시즌(offseason)에는 경기일(MD), 주말리그, 경기 회복 언급을 하지 마.
- 주간 가이드는 매일 같은 강도로 짜지 말고 강-강-약-강-강처럼 강약 파동을 줘.

[중복 방지 & 근거 작성]
- [최근 3일 수행 종목]에 적힌 종목과 겹치지 않게 종목을 바꿔서 골라줘.
- 각 종목마다 "왜 이 운동인지" 한 줄 근거를 종목 특성에 맞게 전부 다르게 써줘. 같은 문장을 복사해서 반복하지 마.
- 첫 섹션(오늘의 판단)에서 오늘 세션이 왜 이 정도 강도·볼륨인지, 여기서 더 하면 뭐가 나빠지는지(피로 누적, 내일 점수 하락 등) 짧게 설명해.
- 반대로 컨디션이 좋은 날에는 왜 강도를 올리는지(신경계·근력 적응 극대화 등) 명확히 말해줘.

[출력 포맷 규칙 - 모바일 가독성 최우선]
- 마크다운 기호(*, **, #, \`, >)와 단독 구분선(--, ---)을 절대 쓰지 마.
- 섹션 요약 줄은 반드시 "요약: ..."으로 시작해.
- 괄호 안 장황한 부연설명을 줄이고, 한 문장은 45자 내외, 항목당 2줄 이내로 끊어.
- post_review 모드일 때는 반드시 아래 3줄 형식만 출력해:
  판정: [적정/주의/과부하] - 핵심 근거 1줄
  다음 세션: [증량/유지/감량] - 조건 1줄
  오늘 밤 액션: 핵심 2가지만 쉼표로 구분
- 영양/보충제 관련 요청일 때는 아래 섹션 태그만 사용해:
  [식단 타이밍]
  훈련 전: ...
  훈련 후: ...
  취침 전: ...
  [보충제 체크]
  - ...
`.trim();

    const models = ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'];
    const retryableStatuses = [404, 429, 500, 502, 503];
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
      if (!retryableStatuses.includes(response.status)) {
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
