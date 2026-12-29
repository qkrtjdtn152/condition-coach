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
    const effectivePrompt = isPrescriptionMode(mode) ? buildSeasonAwarePrompt(prompt, mode) : prompt;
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
                parts: [{ text: `[mode:${mode}]\n${effectivePrompt}` }]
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
    const processedDraft = isPrescriptionMode(mode)
      ? await postProcessPrescriptionSafety({ apiKey, models, mode, prompt: effectivePrompt, draft, temperature })
      : draft;

    const finalReply = isPrescriptionMode(mode)
      ? enforcePainSafetyPostProcess(effectivePrompt, processedDraft, mode)
      : cleanCoachText(processedDraft);

    return res.status(200).json({ reply: finalReply, usedModel });
  } catch (err) {
    return res.status(500).json({ error: '코칭 생성 중 오류가 발생했습니다.', detail: String(err) });
  }
}

function isPrescriptionMode(mode) {
  return mode === 'physical' || mode === 'weekly' || mode === 'daily' || mode === 'program';
}

function isInSeasonPrompt(prompt) {
  const text = String(prompt || '');
  if (/비시즌|전지훈련/.test(text)) return false;
  return /시즌\s*중|인시즌|inseason|MD[-+]/i.test(text);
}

function buildSeasonAwarePrompt(prompt, mode) {
  if (!isInSeasonPrompt(prompt)) return prompt;
  const policy = computeLoadCapPolicy(prompt);
  const sig = parseLoadSignals(prompt);
  const shouldSwitchEveningToRecovery = sig.totalLoad >= 800 || sig.sessionCount >= 3 || sig.pain2Count >= 2;

  const menuGuide = [
    '[시즌 중 처방 메뉴 분리 지침]',
    '- 비시즌과 전지훈련 구조는 건드리지 말고 시즌 중 처방만 아래 두 가지 메뉴로 나눠 작성해.',
    '1. 훈련 전 보강 메뉴: 본운동 전 10~15분 활성화·부상 예방 운동. 포지션·스타일에 맞는 큐를 넣고 본운동을 방해하지 않게 저강도(RPE 2~4)로 구성해.',
    '2. 저녁 웨이트 메뉴: 저녁에 웨이트를 하고 싶은 선수만 하는 선택 메뉴. MD 일정·누적 부하·통증으로 강도를 정해.',
    shouldSwitchEveningToRecovery
      ? `- 현재 누적 부하(${sig.totalLoad})·세션 수(${sig.sessionCount})·통증 조건상 저녁 웨이트 대신 회복 메뉴로 전환하거나 휴식을 권고하고 그 이유를 명확히 설명해.`
      : '- 누적 부하가 과도하지 않으면 MD 구간(MD-4~3 유지·보강, MD-2~1 축소/생략, MD+1~2 회복)에 맞춰 선택형 웨이트 강도를 제시해.',
    policy.active ? `- 안전 상한: ${policy.durationRange}, RPE ${policy.maxRpe} 이하(${policy.reasons.join(' · ')})` : ''
  ].filter(Boolean).join('\n');

  return `${prompt}\n\n${menuGuide}`;
}

const PAIN_BLOCKED_EXERCISES = {
  shoulder: [
    '플랭크',
    '사이드 플랭크',
    '밴드 외회전',
    '외회전',
    '벤치프레스',
    '오버헤드 프레스',
    '숄더프레스',
    '딥스',
    '푸시업',
    '랫풀다운',
    '밴드 로우',
    '밴드 풀아파트',
    '버드 독',
    '캣 카우',
    '베어크롤'
  ],
  knee: [
    '월 싯',
    '레그프레스',
    '스쿼트',
    '런지',
    '점프',
    '착지',
    '레그 익스텐션',
    '스텝업',
    '불가리안 스플릿 스쿼트'
  ],
  handWrist: [
    '덤벨',
    '베어크롤',
    '플랭크',
    '푸시업',
    '그립'
  ],
  ankle: [
    '점프',
    '착지',
    '카프 레이즈',
    '런지'
  ]
};

const PAIN_SITE_MATCHERS = [
  { key: 'shoulder', pattern: /어깨|회전근개/ },
  { key: 'knee', pattern: /무릎|슬개건/ },
  { key: 'handWrist', pattern: /손가락|손목/ },
  { key: 'ankle', pattern: /발목|아킬레스/ }
];

const BLOCK_SAFE_CANDIDATES = {
  warmup: [
    '- 누운 호흡 | 1바퀴×5회 | 맨몸 RPE 2 | 갈비뼈 좌우 확장과 복식 호흡으로 긴장을 내려',
    '- 골반 틸트 모빌리티 | 1바퀴×10회 | 맨몸 RPE 3 | 허리 과신전 없이 골반 앞뒤 기울기만 부드럽게 움직여',
    '- 발목 서클·펌핑 | 1바퀴×10회 | 맨몸 RPE 3 | 앉거나 누운 자세에서 발목 가동 범위만 가볍게 열어'
  ],
  main: [
    '- 글루트 브릿지 | 3바퀴×12회 | 맨몸 RPE 4 | 골반 중립 유지하며 둔근 힘으로만 천천히 들어 올려',
    '- 데드 버그 | 3바퀴×8회 | 맨몸 RPE 4 | 허리가 뜨지 않게 복압을 잡고 반대 팔·다리만 제어해',
    '- 힙 힌지 호흡 드릴 | 3바퀴×10회 | 맨몸 RPE 4 | 무릎 잠그지 말고 엉덩이 뒤쪽 텐션만 느끼며 펴'
  ],
  aux: [
    '- 데드 버그 | 2바퀴×8회 | 맨몸 RPE 3 | 호흡을 끊지 않고 몸통 흔들림 없이 유지해',
    '- 글루트 브릿지 | 2바퀴×12회 | 맨몸 RPE 3 | 상단 1초 멈춤으로 둔근 자극만 깔끔하게 챙겨',
    '- 누운 고관절 외회전 스트레칭 | 2바퀴×30초 | 맨몸 RPE 3 | 통증 없는 범위에서 고관절 바깥쪽만 풀어'
  ],
  finish: [
    '- 누운 호흡 | 1바퀴×5회 | 맨몸 RPE 2 | 날숨을 길게 가져가며 심박과 근육 긴장을 낮춰',
    '- 햄스트링 가벼운 이완 | 1바퀴×30초 | 맨몸 RPE 3 | 반동 없이 당기는 느낌이 오기 직전까지만 유지해'
  ]
};

function normalizeNoSpace(str) {
  return String(str || '').replace(/\s+/g, '').toLowerCase();
}

function getActivePainKeys(prompt) {
  const lines = String(prompt || '').split(/\r?\n/);
  const painContext = lines.filter((l) => /통증|제외/.test(l)).join(' ') || String(prompt || '');
  const active = [];
  for (const matcher of PAIN_SITE_MATCHERS) {
    if (matcher.pattern.test(painContext)) active.push(matcher.key);
  }
  return active;
}

function countLevel2PainSites(prompt) {
  const text = String(prompt || '');
  const matches = text.match(/[^\s,;/|()]+(?:\([^)]*\))?\s*2단계/g) || [];
  const unique = new Set(matches.map((m) => normalizeNoSpace(m.replace(/2단계/, ''))));
  return unique.size;
}

function parseLoadSignals(prompt) {
  const text = String(prompt || '');
  const loadMatches = [...text.matchAll(/(?:누적\s*부하|sRPE)\s*[:：]?\s*(\d{2,5})/gi)];
  const totalLoad = loadMatches.length ? Math.max(...loadMatches.map((m) => Number(m[1]) || 0)) : 0;

  const sessionCountMatch = text.match(/(?:총\s*완료\s*세션|오늘\s*세션)\s*[:：]?\s*(\d+)\s*회/);
  const bulletSessions = (text.match(/^\s*-\s*\d{1,2}:\d{2}\s+/gm) || []).length;
  const sessionCount = sessionCountMatch ? Number(sessionCountMatch[1]) : bulletSessions;

  const yestRpeMatch = text.match(/전날[^.\n]*RPE\s*(\d+(?:\.\d+)?)/i);
  const yestHighRpe = yestRpeMatch ? Number(yestRpeMatch[1]) >= 9 : /어제[^.\n]*RPE\s*(?:9|10)/i.test(text);

  const sleepLow = /수면\s*(?:[1-3]\/5|부족|저하|미달|[1-5]시간)/.test(text);
  const pain2Count = countLevel2PainSites(text);
  const isInSeason = isInSeasonPrompt(text);

  return { totalLoad, sessionCount, yestHighRpe, sleepLow, pain2Count, isInSeason };
}

function computeLoadCapPolicy(prompt) {
  const sig = parseLoadSignals(prompt);
  let tier = 0;
  const reasons = [];

  if (sig.totalLoad >= 800 || sig.sessionCount >= 3) {
    tier = 2;
    reasons.push(`누적 부하 ${sig.totalLoad || '800+'}·세션 ${sig.sessionCount || 3}회`);
  } else if (sig.totalLoad >= 500) {
    tier = 1;
    reasons.push(`누적 부하 ${sig.totalLoad}`);
  }

  if (sig.yestHighRpe && sig.sleepLow) {
    tier = Math.min(3, Math.max(tier, 1) + 1);
    reasons.push('전날 RPE 9+ 및 수면 부족');
  }

  let maxRpe = tier === 0 ? null : tier === 1 ? 5 : tier === 2 ? 4 : 3;
  let duration = tier === 0 ? null : tier === 1 ? '35분' : tier === 2 ? '25분' : '20분';
  let durationRange = tier === 0 ? null : tier === 1 ? '30~40분' : tier === 2 ? '20~30분' : '15~25분';
  let focusMode = tier === 0 ? '기존 MD 곡선' : tier === 1 ? '절제된 보강·가동성' : '회복·가동성 전용';

  if (sig.pain2Count >= 2) {
    maxRpe = maxRpe === null ? 5 : Math.min(maxRpe, 5);
    reasons.push(`2단계 통증 ${sig.pain2Count}곳`);
  }

  return {
    active: tier > 0 || sig.pain2Count >= 2,
    tier,
    maxRpe,
    duration,
    durationRange,
    focusMode,
    reasons,
    isInSeason: sig.isInSeason
  };
}

function getBlockedListForPrompt(prompt) {
  const activeKeys = getActivePainKeys(prompt);
  const merged = [];
  for (const key of activeKeys) {
    for (const ex of PAIN_BLOCKED_EXERCISES[key] || []) {
      const norm = normalizeNoSpace(ex);
      if (!merged.some((item) => item.norm === norm)) {
        merged.push({ key, label: ex, norm });
      }
    }
  }
  return merged;
}

function containsBlockedExercise(lineOrText, blockedList) {
  const normText = normalizeNoSpace(lineOrText);
  if (!normText) return [];
  return blockedList.filter((b) => normText.includes(b.norm));
}

function isExerciseCardLine(line) {
  const trimmed = String(line || '').trim();
  if (/^[-*•·]\s*/.test(trimmed) || /^\d+[.)]\s+/.test(trimmed)) return true;
  return trimmed.includes('|') && !/^(요약|주의사항|내일 체크 포인트)\s*:/.test(trimmed);
}

function isReasonLine(line) {
  return /^(근거|이유|왜|설명|큐)\s*:/.test(String(line || '').trim());
}

function isWeeklySectionHeader(line) {
  return /^(?:MD(?:[+-]\d+)?(?:\([^)]*\))?\s*(?:[-–—:·]|$)|월요일|화요일|수요일|목요일|금요일|토요일|일요일|[월화수목금토일]\s*[-–—:·(])/.test(line);
}

function isPhysicalBlockHeader(line) {
  return /^(?:(?:\d+[.)]\s*)?(?:훈련\s*전\s*보강\s*메뉴|저녁\s*웨이트\s*메뉴|워밍업\s*블록|메인\s*블록|보조\s*블록|마무리\s*블록)|오늘의 판단|세션 구성|종목별 처방|주의사항|내일 체크 포인트|[1-6]\.\s*[^\s|]{2,})/.test(line) && !line.includes('|');
}

function isNonExerciseNoteSection(header) {
  return /^(주의사항|내일 체크 포인트)/.test(String(header || '').trim());
}

function resolveBlockPoolKey(header, mode) {
  const h = String(header || '').trim();
  if (mode === 'weekly') return 'main';
  if (/훈련\s*전\s*보강|워밍업/.test(h)) return 'warmup';
  if (/마무리/.test(h)) return 'finish';
  if (/보조/.test(h)) return 'aux';
  return 'main';
}

function resolveCanonicalDuration(prompt, text, mode, policy) {
  if (policy && policy.duration) return policy.duration;
  const matches = [...String(text || '').matchAll(/(\d{2,3})\s*(?:~|-)\s*(\d{2,3})\s*분|(\d{2,3})\s*분/g)];
  if (matches.length) {
    const first = matches[0];
    return first[1] && first[2] ? `${first[1]}~${first[2]}분` : `${first[3]}분`;
  }
  if (/비시즌/.test(prompt)) return '75분';
  if (/MD-1|MD\+1|회복/.test(prompt)) return '30분';
  if (/MD-2/.test(prompt)) return '45분';
  return mode === 'weekly' ? '60분' : '60분';
}

function unifyDurationText(text, canonicalDuration) {
  let out = String(text || '');
  out = out.replace(/(\d{2,3}\s*(?:~|-)\s*\d{2,3}\s*분|\d{2,3}\s*분)(?=\s*(?:만\s*가져가자|가져가자|추천|권장|진행|세션|운동|블록|소요))/g, canonicalDuration);
  out = out.replace(/(?:총\s*(?:권장\s*)?시간|권장\s*시간|세션\s*시간)\s*[:：]?\s*\d{2,3}(?:\s*(?:~|-)\s*\d{2,3})?\s*분/g, `권장 시간 ${canonicalDuration}`);
  return out;
}

function clampRpeInPrescription(text, maxRpe) {
  if (!maxRpe) return text;
  return String(text || '').replace(/RPE\s*(\d+(?:\.\d+)?)/gi, (full, numStr) => {
    const val = Number(numStr);
    if (Number.isNaN(val) || val <= maxRpe) return full;
    return `RPE ${maxRpe}`;
  });
}

function sanitizeSeasonMismatchText(text, prompt) {
  if (!isInSeasonPrompt(prompt)) return text;
  return String(text || '')
    .replace(/비시즌\s*전체\s*근력\s*균형/g, '시즌 중 피로 관리·회복 균형')
    .replace(/비시즌\s*근력\s*바탕/g, '시즌 중 경기력 유지 기반')
    .replace(/비시즌/g, '시즌 중');
}

function buildFallbackCautionLine(prompt) {
  const activeKeys = getActivePainKeys(prompt);
  const stopRules = [];
  if (activeKeys.includes('shoulder')) stopRules.push('어깨 통증 2단계 이상 시 즉시 중단, 다이빙 착지·오버헤드 지지 금지');
  if (activeKeys.includes('knee')) stopRules.push('무릎 통증 2단계 이상 시 즉시 중단, 다이빙 착지·스쿼트/런지 금지');
  if (activeKeys.includes('handWrist')) stopRules.push('손목·손가락 통증 2단계 이상 시 즉시 중단, 지면 지지·그립 부하 금지');
  if (activeKeys.includes('ankle')) stopRules.push('발목 통증 2단계 이상 시 즉시 중단, 점프·착지 금지');
  if (!stopRules.length) stopRules.push('통증 2단계 이상 시 즉시 중단');
  return `요약: ${stopRules.join(' · ')}. 날카로운 통증·붓기·저림이 있으면 즉시 중단하고 팀 의료진 확인을 받아.`;
}

function sanitizeNonExerciseSections(text, prompt) {
  const lines = String(text || '').split(/\r?\n/);
  const out = [];
  let currentHeader = '';
  let currentLines = [];
  let inNoteSection = false;

  const flushNote = () => {
    if (!currentHeader && !currentLines.length) return;
    if (currentHeader) out.push(currentHeader);
    if (inNoteSection) {
      const seen = new Set();
      const cleaned = [];
      for (const raw of currentLines) {
        const norm = raw.trim().replace(/^[-*•·]\s*/, '').replace(/\|/g, ' · ').trim();
        const key = normalizeNoSpace(norm.replace(/^요약\s*:\s*/, ''));
        if (!key || seen.has(key)) continue;
        seen.add(key);
        cleaned.push(norm.startsWith('요약:') ? norm : `요약: ${norm}`);
      }
      if (!cleaned.length) {
        cleaned.push(/주의사항/.test(currentHeader)
          ? buildFallbackCautionLine(prompt)
          : '요약: 내일 아침 수면·피로·근육통·통증 단계와 세션 완료 상태를 함께 확인해.');
      } else if (/주의사항/.test(currentHeader)) {
        const joined = cleaned.join(' ');
        if (!/(날카로운\s*통증|붓기|저림)/.test(joined) || !/의료진/.test(joined)) {
          cleaned.push(buildFallbackCautionLine(prompt));
        }
      }
      out.push(...cleaned);
    } else {
      out.push(...currentLines);
    }
    currentHeader = '';
    currentLines = [];
    inNoteSection = false;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (inNoteSection) continue;
      currentLines.push(rawLine);
      continue;
    }

    if (isPhysicalBlockHeader(trimmed) || isWeeklySectionHeader(trimmed)) {
      flushNote();
      currentHeader = rawLine;
      inNoteSection = isNonExerciseNoteSection(trimmed);
      continue;
    }
    currentLines.push(rawLine);
  }
  flushNote();

  return out.join('\n');
}

function fillEmptyBlocksWithFallback(text, mode, blockedList, minCountForBlock = 2, maxRpe = null) {
  const lines = String(text || '').split(/\r?\n/);
  const result = [];
  let currentHeader = '';
  let currentBody = [];
  let inExerciseBlock = false;
  const usedGlobalNames = new Set();

  const flushSection = () => {
    if (!currentHeader && !currentBody.length) return;
    if (currentHeader) result.push(currentHeader);

    const existingCards = currentBody.filter((l) => isExerciseCardLine(l));
    existingCards.forEach((l) => {
      const namePart = normalizeNoSpace(l.split('|')[0].replace(/^[-*•·]\s*/, ''));
      if (namePart) usedGlobalNames.add(namePart);
    });

    const isTargetBlock = mode === 'weekly'
      ? isWeeklySectionHeader(currentHeader)
      : /(훈련\s*전\s*보강|저녁\s*웨이트|워밍업|메인|보조|마무리)\s*블록|종목별 처방|세션 구성/.test(currentHeader);

    const targetMin = mode === 'weekly' ? 3 : minCountForBlock;

    if (inExerciseBlock && isTargetBlock && existingCards.length < targetMin) {
      const nonCards = currentBody.filter((l) => !isExerciseCardLine(l));
      result.push(...nonCards);
      result.push(...existingCards);

      const poolKey = resolveBlockPoolKey(currentHeader, mode);
      const poolOrder = [
        ...(BLOCK_SAFE_CANDIDATES[poolKey] || []),
        ...BLOCK_SAFE_CANDIDATES.main,
        ...BLOCK_SAFE_CANDIDATES.aux,
        ...BLOCK_SAFE_CANDIDATES.warmup,
        ...BLOCK_SAFE_CANDIDATES.finish
      ];

      let needed = targetMin - existingCards.length;
      for (const candidate of poolOrder) {
        if (needed <= 0) break;
        if (containsBlockedExercise(candidate, blockedList).length > 0) continue;
        const candName = normalizeNoSpace(candidate.split('|')[0].replace(/^[-*•·]\s*/, ''));
        if (!candName || usedGlobalNames.has(candName)) continue;
        usedGlobalNames.add(candName);
        result.push(clampRpeInPrescription(candidate, maxRpe));
        needed -= 1;
      }
    } else {
      result.push(...currentBody);
    }

    currentHeader = '';
    currentBody = [];
    inExerciseBlock = false;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const isHeader = trimmed && (
      (mode === 'weekly' && isWeeklySectionHeader(trimmed)) ||
      isPhysicalBlockHeader(trimmed)
    );

    if (isHeader) {
      flushSection();
      currentHeader = rawLine;
      inExerciseBlock = mode === 'weekly'
        ? isWeeklySectionHeader(trimmed)
        : /(훈련\s*전\s*보강|저녁\s*웨이트|워밍업|메인|보조|마무리)\s*블록|종목별 처방|세션 구성/.test(trimmed);
    } else {
      currentBody.push(rawLine);
    }
  }
  flushSection();

  return result.join('\n');
}

function enforcePainSafetyPostProcess(prompt, text, mode = 'physical') {
  const blockedList = getBlockedListForPrompt(prompt);
  const policy = computeLoadCapPolicy(prompt);
  const rawLines = String(text || '').split(/\r?\n/);
  const filteredLines = [];
  let skipFollowingReason = false;

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) {
      filteredLines.push(line);
      continue;
    }

    if (isExerciseCardLine(trimmed)) {
      const hits = containsBlockedExercise(trimmed, blockedList);
      if (hits.length > 0) {
        skipFollowingReason = true;
        continue;
      }
      skipFollowingReason = false;
      filteredLines.push(line);
      continue;
    }

    if (skipFollowingReason && isReasonLine(trimmed)) {
      skipFollowingReason = false;
      continue;
    }
    skipFollowingReason = false;

    const hitsInDesc = containsBlockedExercise(trimmed, blockedList);
    if (hitsInDesc.length > 0 && !/^(요약|주의사항|내일 체크 포인트)\s*:/.test(trimmed)) {
      continue;
    }

    filteredLines.push(line);
  }

  let out = fillEmptyBlocksWithFallback(
    filteredLines.join('\n'),
    mode,
    blockedList,
    mode === 'weekly' ? 3 : 2,
    policy.maxRpe
  );
  out = clampRpeInPrescription(out, policy.maxRpe);
  out = sanitizeSeasonMismatchText(out, prompt);
  out = sanitizeNonExerciseSections(out, prompt);

  const canonicalDuration = resolveCanonicalDuration(prompt, out, mode, policy);
  out = unifyDurationText(out, canonicalDuration);

  const remainingHits = containsBlockedExercise(out, blockedList);
  const hasAnyBlockedRemaining = remainingHits.length > 0;

  out = out
    .split(/\r?\n/)
    .map((line) => {
      const claimRegex = /(배제했|제외했|부담\s*없|안전하)/;
      if (!claimRegex.test(line)) return line;

      const sentences = line.split(/(?<=[.!?])\s+/);
      const safeSentences = sentences.filter((sentence) => {
        if (!claimRegex.test(sentence)) return true;
        if (hasAnyBlockedRemaining) return false;
        return containsBlockedExercise(sentence, blockedList).length === 0;
      });
      return safeSentences.join(' ').trim();
    })
    .filter((line, idx, arr) => {
      if (line.trim()) return true;
      return idx > 0 && idx < arr.length - 1 && arr[idx - 1].trim() && arr[idx + 1].trim();
    })
    .join('\n');

  if (policy.active && policy.reasons.length && !/오늘의 판단[\s\S]*?(?:누적 부하|전날 RPE|통증)/.test(out)) {
    const rationale = `상한 반영 이유: ${policy.reasons.join(' · ')}라서 ${policy.durationRange} · RPE ${policy.maxRpe} 이하 ${policy.focusMode}으로 조율했어.`;
    out = out.replace(/(오늘의 판단[^\n]*\n(?:요약\s*:\s*[^\n]*))/i, `$1 ${rationale}`);
  }

  out = sanitizeNonExerciseSections(out, prompt);
  return cleanCoachText(out);
}

function findUnderMinWeeklySections(text, minCount = 3) {
  const lines = String(text || '').split(/\r?\n/);
  const sections = [];
  let current = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (isWeeklySectionHeader(trimmed)) {
      if (current) sections.push(current);
      current = { header: trimmed, exerciseCount: 0 };
      continue;
    }
    if (current && isExerciseCardLine(trimmed)) {
      current.exerciseCount += 1;
    }
  }
  if (current) sections.push(current);

  return sections.filter((s) => s.exerciseCount < minCount);
}

async function callGeminiText({ apiKey, models, systemInstruction, userText, temperature, timeoutMs }) {
  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: 'user', parts: [{ text: userText }] }],
          generationConfig: { temperature }
        })
      });
      clearTimeout(timeoutId);
      if (!response.ok) continue;

      const data = await response.json().catch(() => ({}));
      const text = (data?.candidates?.[0]?.content?.parts || [])
        .map((p) => p.text || '')
        .join('\n')
        .trim();
      if (text) return cleanCoachText(text);
    } catch (_) {
      clearTimeout(timeoutId);
    }
  }
  return null;
}

async function postProcessPrescriptionSafety({ apiKey, models, mode, prompt, draft, temperature }) {
  const policy = computeLoadCapPolicy(prompt);
  let current = enforcePainSafetyPostProcess(prompt, draft, mode);
  const blockedList = getBlockedListForPrompt(prompt);
  const conflicts = containsBlockedExercise(current, blockedList);

  const policyNote = policy.active
    ? `- 누적 부하/회복 상한: ${policy.durationRange}, RPE ${policy.maxRpe} 이하(${policy.focusMode}) 안에서만 짜고 '왜 오늘은 이만큼만 하는지' 이유를 설명해.`
    : '';

  if (conflicts.length || policy.active) {
    const conflictSummary = conflicts.length
      ? `충돌 종목: ${conflicts.map((c) => c.label).join(', ')}`
      : `상한 적용: ${policy.reasons.join(', ')}`;
    const regenInstruction = `
너는 EPL 1군 수석 피지컬 코치다.
처방 목록에서 통증 부위 금지 운동과 겹치는 항목을 빼고 대체 운동으로 다시 작성해.
- 메인 블록과 보조 블록은 각각 최소 2종목 이상으로 구성해.
- 주의사항에는 통증 중단 기준(날카로운 통증·붓기·저림 시 즉시 중단 및 의료진 확인)과 착지 제한을 반드시 포함해.
- 권장 시간은 본문·요약·주간 소개문에서 하나의 값으로 통일해.
${policyNote ? `${policyNote}\n` : ''}- '배제했다', '부담 없다'는 표현은 실제 처방 목록에 해당 종목·하중이 없을 때만 써.
${mode === 'weekly' ? '- 주간 가이드의 모든 요일/MD 항목은 최소 3종목 이상으로 구성해.\n' : ''}- 기존 블록 형식과 말투를 유지해.
`.trim();

    const regenerated = await callGeminiText({
      apiKey,
      models,
      systemInstruction: regenInstruction,
      userText: `[mode:${mode}]\n[충돌·상한 정보]\n${conflictSummary}\n\n[입력 조건]\n${prompt.slice(0, 3000)}\n\n[기존 처방]\n${current.slice(0, 4800)}`,
      temperature: Math.min(temperature, 0.25),
      timeoutMs: 11000
    });

    if (regenerated && regenerated.length >= Math.min(80, current.length * 0.4)) {
      current = enforcePainSafetyPostProcess(prompt, regenerated, mode);
    }
  }

  if (mode === 'weekly') {
    const underSections = findUnderMinWeeklySections(current, 3);
    if (underSections.length) {
      const expandInstruction = `
너는 EPL 1군 수석 피지컬 코치다.
주간 가이드에서 종목 수가 3개 미만인 요일/MD 항목을 보강해 모든 요일/MD가 최소 3종목 이상이 되게 다시 작성해.
- 통증 부위 금지 운동은 절대 넣지 말고, '배제했다'/'부담 없다' 문구는 실제 처방과 일치시켜.
- 기존 블록 형식과 말투를 유지해.
`.trim();

      const expanded = await callGeminiText({
        apiKey,
        models,
        systemInstruction: expandInstruction,
        userText: `[mode:weekly]\n[보강 필요 항목]\n${underSections.map((s) => `${s.header} (현재 ${s.exerciseCount}종목)`).join(', ')}\n\n[입력 조건]\n${prompt.slice(0, 3000)}\n\n[기존 주간 가이드]\n${current.slice(0, 4800)}`,
        temperature: Math.min(temperature, 0.3),
        timeoutMs: 10000
      });

      if (expanded && expanded.length >= Math.min(80, current.length * 0.4)) {
        current = enforcePainSafetyPostProcess(prompt, expanded, mode);
      }
    }
  }

  const audited = await auditCoachReply({ apiKey, models, mode, prompt, draft: current });
  return enforcePainSafetyPostProcess(prompt, audited, mode);
}

async function auditCoachReply({ apiKey, models, mode, prompt, draft }) {
  const policy = computeLoadCapPolicy(prompt);
  const auditInstruction = `
너는 EPL 1군 수석 피지컬 코치 겸 검수관이다.
1차 초안을 아래 [입력 조건]과 대조해 충돌만 조용히 고쳐 최종본만 출력해.
검수 항목:
1. 통증/제외 부위에 하중·압박·지지 하중·그립 부담이 가는 종목이 섞여 있으면 안전한 대체 종목으로 교체해.
2. '제외했다' 또는 '부담 없다'고 쓴 문장이 실제 처방과 다르면 해당 문장을 수정하거나 삭제해.
3. mode가 weekly이고 [오늘 처방 기준]에 확정 처방이 있으면, 오늘 요일(또는 오늘 MD) 결론·강도·볼륨을 그와 맞추고 모든 요일/MD가 최소 3종목 이상인지 확인해.
${policy.active ? `4. 누적 부하·통증 상한(${policy.durationRange}, RPE ${policy.maxRpe} 이하)을 넘지 않게 맞추고 왜 이만큼만 하는지 이유를 남겨.\n` : ''}5. 시즌 맥락과 어긋나는 '비시즌 전체 근력 균형' 문구는 시즌 중/회복 맥락에 맞게 고쳐.
6. 확정 점수 재계산 금지, 권장 총 시간 단일 통일, 동일 점수 주원인 단정 금지, 마크다운(*, **, #, \`, >) 금지.
충돌이 없으면 초안의 형식과 내용을 유지해 그대로 반환해.
`.trim();

  const auditInput = `[mode:${mode}]\n[입력 조건]\n${prompt.slice(0, 3500)}\n\n[1차 초안]\n${draft.slice(0, 5000)}`;

  const audited = await callGeminiText({
    apiKey,
    models,
    systemInstruction: auditInstruction,
    userText: auditInput,
    temperature: 0.1,
    timeoutMs: 9000
  });

  if (audited && audited.length >= Math.min(80, draft.length * 0.4)) {
    return audited;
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
- 누적 부하 800 이상 또는 세션 3회 이상: 추가 세션 20~30분, RPE≤4 회복·가동성만 / 500~800: 30~40분, RPE≤5 / 500 미만: 기존 MD 곡선. 전날 RPE 9+ & 수면 부족 시 1단계 하향, 통증 2단계 2곳 이상 시 RPE≤5.
- 시즌 중에는 '훈련 전 보강 메뉴(10~15분 활성화·예방)'와 '저녁 웨이트 메뉴(선택형·부하 과다 시 회복 전환)'로 분리해.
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
- 각 요일/MD 항목은 반드시 최소 3종목 이상으로 구성해.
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
훈련 전 보강 메뉴
요약: 10~15분 · 활성화·예방 큐
- 종목명 | 1바퀴×횟수 | RPE | 실행 큐
저녁 웨이트 메뉴
요약: 선택형 · MD/부하/통증 기준 또는 회복 전환 사유
- 종목명 | 바퀴×횟수 | RPE | 실행 큐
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
