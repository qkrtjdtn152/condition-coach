const COACH_RESPONSE_CACHE = new Map();
const COACH_CACHE_TTL_MS = 5 * 60 * 1000; function dedupeTodayCapText(t){let seen=false;return String(t||'').replace(/오늘 상한/g,()=>{if(seen)return '이 기준';seen=true;return '오늘 상한';});} function parseCoachLabel(prompt){const p=String(prompt||'');let m=p.match(/\[포지션\/역할\/스타일\]\s*([^·]+?)\s*·\s*([^·]+?)\s*·\s*([^\s·]+?형)/);if(m)return{position:m[1].trim(),role:m[2].trim(),style:m[3].trim()};m=p.match(/(?:프로|세미프로|아마추어|학생)\s*·\s*([^·]+?)\s*·\s*([^\s·]+?형)/);if(m)return{position:'',role:m[1].trim(),style:m[2].trim()};return null;} function normalizeCoachLabels(text,prompt){let t=String(text||'');const label=parseCoachLabel(prompt);if(!label||!label.role||!label.style)return t;const roles=['GK','센터백','풀백','윙백','수비형 미드필더','중앙 미드필더','공격형 미드필더','윙어','스트라이커'];const styles=['스위퍼형','라인 지휘형','반응속도형','빌드업형','파이터형','커버형','공격 가담형','수비 안정형','균형형','홀딩형','박스투박스형','패스마스터형','전진 패스형','플레이메이커형','침투형','스피드형','드리블형','컷인형','포처형','타겟형','압박형'];styles.forEach(s=>{if(s!==label.style)t=t.split(s).join(label.style);});roles.forEach(r=>{if(r!==label.role){t=t.split(label.style+' '+r).join(label.style+' '+label.role);t=t.replace(new RegExp(r+'(답게|로서)','g'),label.role+'$1');}});return t;} function stripUncheckedClaims(text,prompt){let t=String(text||'');if(prompt&&!/오늘 아침 체크가 없|아침 체크 없음|아침 체크가 없|아침 체크[^.]{0,12}미입력|컨디션 점수[^.]{0,12}미입력/.test(String(prompt)))return t;t=t.replace(/[^.]{0,80}?(?:아침|컨디션|준비도)[^.]{0,24}\d+\s*점[^.]{0,40}\.?/g,'오늘 아침 체크가 없다.');t=t.replace(/[^.]{0,80}?오늘[^.]{0,24}(?:세션|운동)\s*\d+\s*회[^.]{0,40}\.?/g,'');t=t.replace(/[^.]{0,80}?(?:누적\s*부하|오늘\s*부하|세션\s*횟수)[^.]{0,30}\d+[^.]{0,30}\.?/g,'');return t.trim();} function requiresEquipmentServer(name){const n=String(name||'');if(/인버티드 로우|슈퍼맨 로우/.test(n))return false;const pure=/푸시업|플랭크|프랭크|데드버그|버드독|할로우|슈퍼맨|글루트 브릿지|힙 브릿지|맨몸|에어 스쿼트|스플릿 스쿼트|불가리안|런지|월 싯|카프 레이즈|싱글레그|Y-T-W|파이크|점프|바운드|홉|스킵|셔틀런|스프린트|조깅|걷기|스트레칭|모빌리티|호흡|릴리스|마사지|폼롤러|밴드/.test(n);const equipment=/덤벨|바벨|케틀벨|케이블|머신|기구|웨이트|플레이트|원판|벤치프레스|인클라인 프레스|체스트 프레스|숄더 프레스|오버헤드 프레스|밀리터리 프레스|데드리프트|풀업|친업|랫풀|로우|힙쓰러스트|레그 프레스|레그 컬|레그 익스텐션|핵 스쿼트|스미스|랜드마인|메디신|슬레드|박스 점프|풀업바|철봉|딥스 바|TRX|트랩바|이지바|컬 바|트레드밀|인클라인 걷기|자전거|바이크|로잉|에르고|스키에르그|어썰트|배틀로프|코펜하겐|백 익스텐션|노르딕|GHD|파워랙|랙|kg|KG|파운드|lb/.test(n);if(pure&&!/덤벨|바벨|케틀벨|케이블|머신|메디신|슬레드|박스|트레드밀|자전거|바이크|로잉|에르고|kg/.test(n))return false;return equipment;} function bodyweightAltServer(name,existingAlt){const alt=String(existingAlt||'').split('|')[0].trim();if(alt&&alt!==String(name||'').trim()&&!requiresEquipmentServer(alt))return alt;const n=String(name||'');let pool=['맨몸 스쿼트','스플릿 스쿼트','리버스 런지'];if(/메디신|클린|스내치|점프|플라이오|파워/.test(n))pool=['스쿼트 점프','카운터무브먼트 점프','싱글레그 홉'];else if(/카프|종아리/.test(n))pool=['싱글레그 카프 레이즈','월 카프 레이즈'];else if(/레터럴|리어 델트|어깨/.test(n))pool=['Y-T-W','파이크 푸시업','플랭크 숄더 탭'];else if(/로우|풀업|친업|랫풀|등|컬|노르딕|레그 컬|데드리프트|힙쓰러스트|힌지|백 익스텐션/.test(n))pool=['글루트 브릿지','싱글레그 힙 힌지','슈퍼맨 로우','인버티드 로우'];else if(/프레스|벤치|딥스|푸시|가슴|삼두/.test(n))pool=['푸시업','파이크 푸시업','월 푸시업'];else if(/트레드밀|자전거|바이크|로잉|에르고|유산소|걷기/.test(n))pool=['제자리 걷기','스텝 터치','가벼운 조깅'];else if(/플랭크|코어|복근|크런치|레그 레이즈|롤아웃/.test(n))pool=['데드버그','플랭크 숄더 탭','버드독','사이드 플랭크'];return pool.find(x=>x!==n)||pool[0];} function cleanAltInCardLine(line){const t=String(line||'');const name=t.split('|')[0].trim();const m=t.match(/대체\s*:\s*([^|]+)/);if(!m)return t;if(!requiresEquipmentServer(name))return t.replace(/\s*\|\s*대체\s*:[^|]+/,'').trim();const alt=m[1].trim();if(alt&&!requiresEquipmentServer(alt))return t;return t.replace(/대체\s*:[^|]+/,'대체: '+bodyweightAltServer(name,''));} function explicitExerciseMinutes(cardLine){const t=String(cardLine||'');const re=/(\d+(?:\.\d+)?)\s*분/g;let m;while((m=re.exec(t))){const before=t.slice(Math.max(0,m.index-6),m.index);if(/휴식|쉬는|인터벌/.test(before))continue;return Number(m[1]);}return 0;} function reconcileStructuredMinutes(data){if(!data||!Array.isArray(data.blocks))return data;const values=[];data.blocks.forEach(b=>{(b.exercises||[]).forEach(e=>values.push(Number(e.minutes)||0));});if(values.length&&values.every(v=>v>0)){data.totalMinutes=values.reduce((a,b)=>a+b,0);}else{data.totalMinutes=null;}return data;}

function buildWeeklyAwarePrompt(prompt, mode) { const p = String(prompt || ''); if (!p.includes('[주간 계획]')) return p; return p + String.fromCharCode(10,10) + '[주간 계획 적용 규칙] 위 주간 계획은 내부 방향이다. 사용자에게 일주일치를 나열하지 말고 오늘 프로그램만 제시해라. 오늘 의도는 방향일 뿐 틀이 아니며 종목·개수·강도는 코치 판단으로 정해라. 앞뒤 날짜와 최근 완료 기록을 보고, 계획보다 더 했으면 강도를 낮추거나 회복으로 바꾸고 덜 했거나 쉬었으면 남은 주에 무리 없이 재배치해라. 조정 이유는 자연스럽게 한 문장으로 말해라. 비시즌 일요일은 고정 휴식이라 훈련 세션을 만들지 마라. 시즌 중에는 경기일과 휴일이 우선이며 MD는 경기 날짜에서 계산된 값을 따르고, 일요일이라도 경기일이면 경기로 봐라. 휴식으로 체크된 날은 반드시 휴식으로 취급해라.'; } export default async function handler(req, res) {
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

    const sessionKey = buildSharedSessionKey(prompt, mode);
    const cacheKey = "v76" + `${mode}::${sessionKey}`;
    const cached = getCoachCache(cacheKey);
    if (cached) {
      res.setHeader('X-Coach-Cache', 'HIT');
      return res.status(200).json(cached);
    }

    const { systemInstruction, temperature, models } = getModeConfig(mode);
    const effectivePrompt0 = (isPrescriptionMode(mode) ? buildWeeklyAwarePrompt(buildSeasonAwarePrompt(prompt, mode), mode) : (mode === 'nutrition' ? buildNutritionAwarePrompt(prompt) : prompt)) + '\n\n[흐름 반영] 프롬프트에 어제 세션 부위·체감 강도·최근 7일 훈련량과 컨디션, 반복 통증, 오늘 먹는 타이밍이 있으면 틀에 맞춰 나열하지 말고 필요한 만큼만 자연스럽게 녹여서 말해줘. 어제 강하게 한 부위는 오늘 또 밀지 말고 다른 부위나 회복 쪽으로 안내해줘. 같은 부위 통증이 반복되면 강도를 낮추고 통증 없는 범위의 가벼운 강화까지만 권해줘. 통증이 3일 이상 이어지거나 단계가 높으면 트레이너와 상의하고 필요하면 병원 상담 시점도 자연스럽게 넣어줘. 영양은 오늘 세션 여부와 시간을 반영해 훈련 전·후·취침 전 타이밍을 구체적으로 말하고 비시즌 맥락을 유지해줘.' + " [오늘 영양 목표] " + buildDailyNutritionNote(prompt, null) + " 영양 안내는 이 양·타이밍·메뉴를 오늘 값으로 삼아 짧게 1~2줄로 쓰고 어제와 같은 일반 문장을 반복하지 마라. 안내 문장(영양·수면·회복·허용 범위·중단 신호)은 운동 종목 줄로 쓰지 말고 종목 목록 뒤 안내로 분리하라. 종목 줄에는 실제 운동만 쓴다. 비시즌이면 점수와 통증이 허용할 때 가벼운 보강·모빌리티 위주로 끝내지 말고 주운동·보조 근력·단측/햄스트링·코어·컨디셔닝 중 오늘 목적에 맞는 블록을 충분히 채워 프로 선수 훈련 세션답게 구성하라. 종목 수와 강도는 고정하지 말고 코치가 판단하되 상한 안에서는 도전적으로 처방하라.";
    const effectivePrompt = buildUpgrade7Review(prompt, mode) + effectivePrompt0;
    const retryableStatuses = [404, 429, 500, 502, 503];
    const callQueue = mode === 'physical'
      ? [...models, ...(models.includes('gemini-3.5-flash-lite') ? [] : ['gemini-3.5-flash-lite'])]
      : models;

    let data = null;
    let usedModel = callQueue[0];
    let lastStatus = 500;
    let lastErrorMsg = '';
    let usedLiteFallback = false;

    for (let i = 0; i < callQueue.length; i++) {
      const model = callQueue[i];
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
        if (mode === 'physical' && response.status === 429 && !usedLiteFallback) {
          usedLiteFallback = true;
          const liteIdx = callQueue.indexOf('gemini-3.5-flash-lite');
          if (liteIdx > i) {
            i = liteIdx - 1;
            continue;
          }
        }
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

    if (mode === 'nutrition') {
      const nutrition = buildStructuredNutritionLocal(effectivePrompt, draft);
      const reply = formatNutritionTextLocal(nutrition);
      const payload = { reply, nutrition, sessionKey, usedModel };
      setCoachCache(cacheKey, payload);
      res.setHeader('X-Coach-Cache', 'MISS');
      return res.status(200).json(payload);
    }

    if (mode === 'post_review') {
      const reply = cleanCoachText(stripPlayerLeakage(draft, effectivePrompt));
      const payload = { reply, sessionKey, usedModel };
      setCoachCache(cacheKey, payload);
      res.setHeader('X-Coach-Cache', 'MISS');
      return res.status(200).json(payload);
    }

    const processedDraft = await postProcessPrescriptionSafety({ apiKey, models, mode, prompt: effectivePrompt, draft, temperature });
    const finalReply = enforcePainSafetyPostProcess(effectivePrompt, processedDraft, mode);
    const structuredData = buildStructuredPhysicalLocal(effectivePrompt, finalReply, mode);
    const unifiedReply = formatPhysicalTextLocal(structuredData, finalReply, mode);
    const payload = { reply: unifiedReply, data: structuredData, sessionKey, usedModel };

    setCoachCache(cacheKey, payload);
    res.setHeader('X-Coach-Cache', 'MISS');
    return res.status(200).json(payload);
  } catch (err) {
    return res.status(500).json({ error: '코칭 생성 중 오류가 발생했습니다.', detail: String(err) });
  }
}

function buildSharedSessionKey(prompt, mode) {
  const t = String(prompt || '');
  const keyMatch = t.match(/\[세션키\]\s*([^\n]+)/);
  if (keyMatch && keyMatch[1]) return keyMatch[1].trim();
  const dateMatch = t.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  const dateStr = dateMatch ? dateMatch[1] : new Date().toISOString().slice(0, 10);
  const scoreMatch = t.match(/(?:\[점수\/근거\]|준비도|점수)\s*[:：]?\s*(\d{1,3})\s*점/i);
  const sc = scoreMatch ? Number(scoreMatch[1]) : null;
  const band = sc === null ? 'NONE' : (sc >= 80 ? 'HIGH' : (sc >= 65 ? 'MID' : (sc >= 50 ? 'LOW' : 'REC')));
  const season = /전지훈련/.test(t) ? 'camp' : (/시즌\s*중|MD[-+]/i.test(t) ? 'inseason' : 'offseason');
  const phaseMatch = t.match(/(MD(?:[+-]\d+)?|휴식기|기초 근력\/체력|전지훈련 대비|연습경기|체력\/기초 적응|고강도 2탕|전술\/연습경기)/);
  const phase = phaseMatch ? phaseMatch[1] : '기본';
  const posMatch = t.match(/\b(GK|DF|MF|FW)\b/);
  const pos = posMatch ? posMatch[1] : 'GK';
  const equip = /맨몸/.test(t) ? '맨몸' : (/덤벨·밴드/.test(t) ? '덤벨·밴드' : '헬스장');
  const durMatch = t.match(/(?:목표시간|시간)\s*[:：]?\s*(15|30|45|60)\s*분/);
  const dur = durMatch ? durMatch[1] : '45';
  return [dateStr, band, season, phase, pos, equip, dur, mode].join('|');
}

function getCoachCache(key) {
  const hit = COACH_RESPONSE_CACHE.get(key);
  if (!hit) return null;
  if (Date.now() - hit.ts > COACH_CACHE_TTL_MS) {
    COACH_RESPONSE_CACHE.delete(key);
    return null;
  }
  return hit.payload;
}

function setCoachCache(key, payload) {
  if (COACH_RESPONSE_CACHE.size > 200) {
    const firstKey = COACH_RESPONSE_CACHE.keys().next().value;
    if (firstKey) COACH_RESPONSE_CACHE.delete(firstKey);
  }
  COACH_RESPONSE_CACHE.set(key, { ts: Date.now(), payload });
}

function isPrescriptionMode(mode) {
  return mode === 'physical' || mode === 'weekly' || mode === 'daily' || mode === 'program';
}

function isMorningUncheckedPrompt(prompt) {
  const text = String(prompt || '');
  return /(?:오늘 아침 체크가 없|아침 체크가 없|아침 체크 없음|점수\s*[:：]?\s*미입력|준비도\s*[:：]?\s*미입력|아침\s*체크\s*필요|미입력\s*\|)/.test(text);
}

function isTodayRestPrompt(prompt) {
  return /\[오늘\s*휴식\s*여부\]\s*YES|오늘\s*휴식\s*선택됨|휴식일\s*:\s*YES/i.test(String(prompt || ''));
}

function parseClientConfirmCap(prompt) {
  const m = String(prompt || '').match(/\[RPE\s*상한\]\s*(\d+(?:\.\d+)?)/i);
  if (!m) return null;
  const v = Number(m[1]);
  return Number.isNaN(v) ? null : v;
}

function parseClientDirection(prompt) {
  const m = String(prompt || '').match(/볼륨\s*[:：]\s*(올림|유지|내림|회복)/);
  return m ? m[1] : null;
}

function hasAnyPainInPrompt(prompt) {
  return parsePainLevelsFromPrompt(prompt).length > 0;
}

function parsePainLevelsFromPrompt(prompt) {
  const text = String(prompt || '');
  const lines = text.split(/\r?\n/).filter((l) => /통증|제외/.test(l)).join(' ') || text;
  const result = [];
  const re = /([가-힣A-Za-z/()·\s]+?)\s*([1-3])\s*단계/g;
  let m;
  while ((m = re.exec(lines)) !== null) {
    const site = m[1].replace(/^[,;\s]+/, '').trim();
    const level = Number(m[2]);
    if (site && !/없음/.test(site) && level >= 1 && level <= 3) result.push({ site, level });
  }
  return result;
}

function stripPlayerLeakage(text, prompt) {
  let out = String(text || '')
    .replace(/오늘\s*완료\s*세션\s*없음[,.·\s]*/g, '')
    .replace(/전날\s*RPE\s*기록\s*없음[,.·\s]*/g, '')
    .replace(/점수\s*미입력[,.·\s]*/g, '')
    .replace(/\[(?:스포츠\s*영양|보충제\s*체크|식단\s*타이밍|데일리\s*피지컬|주간\s*주기화|안전선·일관성|통합\s*처방\s*기준)\]/g, '')
    .replace(/낡은\s*코칭/g, '이전 처방');

  if (!hasAnyPainInPrompt(prompt)) {
    out = out
      .replace(/무릎\s*전방\s*염증\s*관리/g, '관절 컨디션 유지')
      .replace(/(?:통증|염증)\s*관리/g, '컨디션 유지');
  }
  return out.replace(/\s{2,}/g, ' ').trim();
}

function enforceUncheckedMorningGuard(text, prompt) { text = stripUncheckedClaims(normalizeCoachLabels(text, prompt), prompt);
  if (!isMorningUncheckedPrompt(prompt)) return text;
  let out = String(text || '')
    .replace(/(?:통증이\s*없|무통증)[^.\n]*(?:강도를\s*올|증량|고강도)[^.\n]*[.!]?/g, '아침 체크가 아직 안 돼서 통증 유무만으로 강도를 올리지 않았어. 먼저 아침 체크를 해줘.')
    .replace(/강도를\s*(?:올려|상향|증량)[^.\n]*[.!]?/g, '아침 체크 전이라 강도를 올리지 않고 보수적으로 가져갈게.');

  const notice = '아침 체크가 아직 안 돼서 상태를 알 수 없어. 강도를 올리지 말고 먼저 아침 체크를 해줘.';
  if (!/아침\s*체크.*먼저|먼저\s*아침\s*체크/.test(out)) {
    if (/오늘의\s*판단[^\n]*\n요약\s*:/i.test(out)) {
      out = out.replace(/(오늘의\s*판단[^\n]*\n요약\s*:\s*)/i, `$1${notice} `);
    } else {
      out = `${notice}\n\n${out}`;
    }
  }
  return out;
}

function isInSeasonPrompt(prompt) {
  const text = String(prompt || '');
  if (/비시즌|전지훈련/.test(text)) return false;
  return /시즌\s*중|인시즌|inseason|MD[-+]/i.test(text);
}

function isCampPrompt(prompt) {
  const text = String(prompt || '');
  return /전지훈련/.test(text) && !/시즌\s*중/.test(text);
}

function isOffseasonPrompt(prompt) {
  const text = String(prompt || '');
  if (/시즌\s*중|인시즌|inseason|MD[-+]/i.test(text)) return false;
  return /비시즌|휴식기|기초\s*근력|전지훈련\s*대비|연습경기|준비기|강화기/.test(text);
}

function parseOffseasonPhase(prompt) {
  const text = String(prompt || '');
  if (/연습경기|강화기/.test(text)) return 'match_prep';
  if (/전지훈련\s*대비/.test(text)) return 'camp_prep';
  if (/기초\s*근력|준비기/.test(text)) return 'base_strength';
  return 'rest';
}

function computeOffseasonPolicy(prompt) {
  if (!isOffseasonPrompt(prompt)) return null;
  const phase = parseOffseasonPhase(prompt);
  if (phase === 'rest') return { phase, labelKo: '휴식기', maxPct: 45, maxRpe: 4, duration: '30~40분', focusMode: '회복·가동성 중심 저강도' };
  if (phase === 'base_strength') return { phase, labelKo: '기초 근력/체력', maxPct: 70, maxRpe: 6.5, duration: '55~70분', focusMode: '기초 근력/체력 중간 강도' };
  if (phase === 'camp_prep') return { phase, labelKo: '전지훈련 대비', maxPct: 82, maxRpe: 7.5, duration: '65~80분', focusMode: '전지훈련 대비 고강도 적응' };
  return { phase, labelKo: '연습경기', maxPct: 88, maxRpe: 8.5, duration: '75~90분', focusMode: '연습경기 실전 대비 근력·파워' };
}

function computeInSeasonCapRpe(prompt) {
  const text = String(prompt || '');
  if (/MD(?:[+-]\d+)?/.test(text) && !/MD-(?:5|4)/.test(text)) {
    if (/MD-3/.test(text)) return 7;
    if (/MD-2/.test(text)) return 6.5;
    if (/MD-1|MD\+1|MD\b/.test(text)) return 5;
  }
  return 7.5;
}

function extractPromptRoleLabel(prompt) { const parsedLabel = parseCoachLabel(prompt); if (parsedLabel && parsedLabel.role) return parsedLabel.role;
  const text = String(prompt || '');
  const m = text.match(/(?:프로·세미프로|유소년·대학)\s*·\s*([^·\n]+)/);
  if (m && m[1]) return m[1].trim();
  if (/센터백/.test(text)) return '센터백';
  if (/사이드백/.test(text)) return '사이드백';
  if (/미드필더/.test(text)) return '미드필더';
  if (/윙어/.test(text)) return '윙어';
  if (/스트라이커/.test(text)) return '스트라이커';
  if (/GK|골키퍼/.test(text)) return 'GK';
  return '선수';
}

function buildRoleSpecificFocus(prompt) {
  const role = extractPromptRoleLabel(prompt);
  if (/GK|골키퍼/i.test(role)) return '발밑 배급·잔스텝·라인 밖 커버 전환을 중심으로 챙겨.';
  if (/사이드백/.test(role)) return '반복 스프린트와 감속 제동을 중심으로 챙겨.';
  if (/센터백/.test(role)) return '대인 경합 버팀과 첫 스텝 브레이킹을 중심으로 챙겨.';
  if (/미드필더/.test(role)) return '공수 전환 스텝과 항회전 코어를 중심으로 챙겨.';
  if (/윙어|스트라이커/.test(role)) return '가속 출력과 감속 밸런스를 중심으로 챙겨.';
  return `${role} 포지션 특화 움직임을 중심으로 챙겨.`;
}

function stripForeignPositionLeak(text, prompt) { text = stripUncheckedClaims(normalizeCoachLabels(text, prompt), prompt);
  const role = extractPromptRoleLabel(prompt);
  const isGk = /GK|골키퍼/i.test(role);
  const hasSweeper = /스위퍼/.test(prompt);
  let out = String(text || '');
  if (!isGk || !hasSweeper) {
    out = out
      .replace(/스위퍼형\s*GK/g, role)
      .replace(/뒷공간\s*커버\s*스텝(?:\s*전환)?/g, `${role} 전환 스텝`)
      .replace(/발밑\s*패스\s*준비/g, `${role} 볼 컨트롤 준비`);
  }
  return out;
}

function stripInternalInstructionLeak(text) {
  const lines = String(text || '').split(/\r?\n/);
  return lines.map((line) => {
    const trimmed = line.trim();
    const isMenuSectionHeader = /^(?:훈련\s*전\s*보강\s*메뉴|저녁\s*웨이트\s*메뉴|선택\s*회복\s*메뉴)$/.test(trimmed);
    let out = line
      .replace(/\[[^\]]*(?:지침|기준|사전|예시|상한)[^\]]*\]/g, '')
      .replace(/한\s*번만\s*짚어\.?/g, '')
      .replace(/실제\s*볼륨\s*기반\s*시간/g, '운동 시간')
      .replace(/본체\s*볼륨/g, '훈련량')
      .replace(/별도\s*세팅/g, '추가 준비')
      .replace(/선택\s*회복\s*전환\s*사유/g, '회복 전환 이유')
      .replace(/주간가이드\/저녁웨이트\s*동일\s*상한\s*적용/g, '')
      .replace(/상한\s*반영\s*이유\s*:\s*/g, '')
      .replace(/\s*\(\d+\)(?=[.\s·|]|$)/g, '');
    if (!isMenuSectionHeader) {
      out = out.replace(/(?:워밍업|메인|보조|마무리)\s*블록/g, '본체 구간').replace(/\b블록\b/g, '구간');
    }
    return out.replace(/\s{2,}/g, ' ').trim();
  }).join('\n');
}

function isJudgmentLabelLine(line) {
  const s = String(line || '').replace(/^요약\s*:\s*/i, '').trim();
  if (!s) return false;
  return /^(?:\d+\s*바퀴\s*·\s*)?(?:가동성·활성화\s*목적|회복·이완\s*목적|보완·예방\s*목적)$/.test(s)
    || /^부하·MD\s*기준\s*(?:본체\s*볼륨|훈련량)$/.test(s);
}

function stripJudgmentBlockLabels(text) {
  const lines = String(text || '').split(/\r?\n/);
  const out = [];
  let inJudge = false;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (/^(?:\d+[.)]\s*)?오늘의\s*판단/.test(trimmed)) { inJudge = true; out.push(raw); continue; }
    if (inJudge && (isPhysicalBlockHeader(trimmed) || isWeeklySectionHeader(trimmed))) { inJudge = false; out.push(raw); continue; }
    if (inJudge && isJudgmentLabelLine(trimmed)) continue;
    if (inJudge && /^요약\s*:/i.test(trimmed)) {
      const cleanedParts = trimmed.replace(/^요약\s*:\s*/i, '').split(/\s*\/\s*/)
        .map((part) => stripInternalInstructionLeak(part).trim())
        .filter((part) => part && !isJudgmentLabelLine(part));
      if (cleanedParts.length) out.push(`요약: ${cleanedParts.join(' ')}`);
      continue;
    }
    out.push(raw);
  }
  return out.join('\n');
}

function hasLightPriorRpe(prompt) {
  const text = String(prompt || '');
  const m = text.match(/전날[^.\n]*RPE\s*(\d+(?:\.\d+)?)(?:\s*(?:~|-)\s*(\d+(?:\.\d+)?))?/i);
  if (!m) return false;
  const r1 = Number(m[1]), r2 = m[2] ? Number(m[2]) : r1;
  return r1 <= 4 && r2 <= 4.5;
}

function reconcileLowPriorRpeText(text, prompt) {
  let out = String(text || '');
  if (hasLightPriorRpe(prompt)) {
    out = out
      .replace(/전날\s*(?:고강도|과부하|빡센\s*훈련)[^.\n]*[.!]?/g, '전날은 가벼운 훈련이었어.')
      .replace(/(?:피로가\s*높았|과부하가\s*쌓였|지쳤)[^.\n]*[.!]?/g, '전날 강도는 가벼운 편이었어.');
  }
  return out.replace(/(?:어제|전날)\s*RPE\s*(\d+(?:\.\d+)?)\s*(?:이\s*)?오늘\s*상한/gi, '어제 기록 RPE $1 · 오늘 상한');
}

function parseBaseWeights(prompt) {
  const text = String(prompt || '');
  if (/기준\s*중량\s*미입력/.test(text)) return { squat: null, dead: null, bench: null };
  const squat = text.match(/스쿼트\s*(\d+(?:\.\d+)?)\s*kg/i);
  const dead = text.match(/데드(?:리프트)?\s*(\d+(?:\.\d+)?)\s*kg/i);
  const bench = text.match(/벤치(?:프레스)?\s*(\d+(?:\.\d+)?)\s*kg/i);
  return { squat: squat ? Number(squat[1]) : null, dead: dead ? Number(dead[1]) : null, bench: bench ? Number(bench[1]) : null };
}

function roundTo2_5(val) { return Math.max(2.5, Math.round(val / 2.5) * 2.5); }

function matchLiftBaseWeight(cardLine, baseWeights) {
  const namePart = String(cardLine || '').split('|')[0] || '';
  if (/스쿼트|hack\s*squat/i.test(namePart) && baseWeights.squat) return { label: '스쿼트', kg: baseWeights.squat };
  if (/데드리프트|루마니안|RDL/i.test(namePart) && baseWeights.dead) return { label: '데드', kg: baseWeights.dead };
  if (/벤치프레스|벤치/.test(namePart) && baseWeights.bench) return { label: '벤치', kg: baseWeights.bench };
  return null;
}

function stripEmptyParens(text) {
  return String(text || '')
    .replace(/\(\s*(?:[·,|/-]\s*)*\)/g, '')
    .replace(/기준\s*중량\s*(?:·|\||-|:)?\s*(?=\||$|\n)/g, '')
    .replace(/(?:·|\|)\s*(?:·|\|)/g, ' · ')
    .replace(/\s+([·|])/g, ' $1')
    .replace(/([·|])\s*$/g, '')
    .replace(/\s{2,}/g, ' ');
}

function isRecoveryJudgment(text, policy, offPolicy, prompt) {
  if (isTodayRestPrompt(prompt) || isMorningUncheckedPrompt(prompt)) return true;
  if (policy && policy.isRecoveryCap) return true;
  if (offPolicy && offPolicy.phase === 'rest') return true;
  if (policy && policy.active && policy.tier >= 2) return true;
  const judgeMatch = String(text || '').match(/오늘의\s*판단[\s\S]*?(?=\n(?:워밍업|메인|보조|마무리|훈련\s*전\s*보강|선택\s*회복|저녁\s*웨이트|주의사항))/i);
  const judgeText = judgeMatch ? judgeMatch[0] : '';
  return /(회복\s*우선|완전\s*휴식|디로딩|회복·가동성|회복\s*중심|가동성\s*중심)/.test(judgeText);
}

function computeUnifiedCoachPolicy(prompt) {
  const sig = parseLoadSignals(prompt);
  const offPolicy = computeOffseasonPolicy(prompt);
  const isCamp = isCampPrompt(prompt);
  const isRestDay = isTodayRestPrompt(prompt);
  const isUnchecked = isMorningUncheckedPrompt(prompt);
  const clientCap = parseClientConfirmCap(prompt);
  const clientDir = parseClientDirection(prompt);

  let tier = 0;
  const reasons = [];
  if (isRestDay) { tier = Math.max(tier, 2); reasons.push('오늘 휴식 선택'); }
  if (isUnchecked) { tier = Math.max(tier, 2); reasons.push('아침 체크 미완료'); }
  if (sig.lowReadiness) { tier = Math.max(tier, 2); reasons.push(`준비도 ${sig.readinessScore}점`); }
  if (sig.lowWhoop) { tier = Math.max(tier, 2); reasons.push(`WHOOP ${sig.whoopRecovery}%`); }
  if (sig.totalLoad >= 800 || sig.sessionCount >= 3) { tier = Math.max(tier, 2); reasons.push(`누적 부하 ${sig.totalLoad || '800+'}·세션 ${sig.sessionCount || 3}회`); }
  else if (sig.totalLoad >= 500) { tier = Math.max(tier, 1); reasons.push(`누적 부하 ${sig.totalLoad}`); }
  if (sig.yestHighRpe && sig.sleepLow) { tier = Math.min(3, Math.max(tier, 1) + 1); reasons.push('전날 RPE 9+ 및 수면 부족'); }
  if (sig.pain2Count >= 2) reasons.push(`2단계 통증 ${sig.pain2Count}곳`);

  const isRecoveryCap = isRestDay || isUnchecked || clientDir === '회복' || tier >= 2 || (offPolicy && offPolicy.phase === 'rest');
  let maxRpe = clientCap !== null ? clientCap : (offPolicy ? offPolicy.maxRpe : (isCamp ? 7.5 : (sig.isInSeason ? computeInSeasonCapRpe(prompt) : null)));
  let maxPct = offPolicy ? offPolicy.maxPct : (isCamp ? 82 : null);
  let duration = offPolicy ? offPolicy.duration : (isCamp ? '65~80분' : '50~65분');
  let durationRange = offPolicy ? offPolicy.duration : (isCamp ? '65~80분' : '45~65분');
  let focusMode = clientDir || (offPolicy ? offPolicy.focusMode : (isCamp ? '전지훈련 적응' : '경기 일정 연동'));
  let sessionTitle = isRestDay ? '회복·모빌리티' : (sig.isInSeason ? '시즌 중 보강' : (isCamp ? '전지훈련 적응' : '전신 복합 근력'));
  if (tier === 1) { maxRpe = maxRpe === null ? 5 : Math.min(maxRpe, 5); maxPct = maxPct === null ? 60 : Math.min(maxPct, 60); duration = '35분'; durationRange = '30~40분'; focusMode = '절제된 보강·가동성'; sessionTitle = '가동성·절제 보강'; }
  if (sig.pain2Count >= 2) maxRpe = maxRpe === null ? 5 : Math.min(maxRpe, 5);
  if (isRecoveryCap) { maxRpe = maxRpe === null ? 4 : Math.min(maxRpe, 4); maxPct = maxPct === null ? 45 : Math.min(maxPct, 45); duration = tier >= 3 ? '20분' : '25분'; durationRange = tier >= 3 ? '15~25분' : '20~30분'; focusMode = '회복·가동성 전용'; sessionTitle = '회복·모빌리티'; }
  return { active: isRestDay || isUnchecked || clientCap !== null || tier > 0 || sig.pain2Count >= 2 || Boolean(offPolicy && offPolicy.phase === 'rest'), isRecoveryCap, tier, maxRpe, maxPct, duration, durationRange, focusMode, sessionTitle, judgmentTone: clientDir || (isRecoveryCap ? '회복 우선 · 강도 축소' : (tier === 1 ? '절제 유지' : '기준 유지')), reasons, isInSeason: sig.isInSeason, isCamp, offPolicy };
}

function isPriorRpeLine(line) { return /^(?:\[?전날|어제)[^\n]*RPE/i.test(String(line || '').trim()); }

function enforceOffseasonPhasePrescription(text, offPolicy, isRecovery, policy) {
  if (!offPolicy) return text;
  const lines = String(text || '').split(/\r?\n/);
  let currentBlock = '';
  const effectiveMaxPct = policy && policy.maxPct !== null ? policy.maxPct : offPolicy.maxPct;
  const effectiveMaxRpe = policy && policy.maxRpe !== null ? policy.maxRpe : offPolicy.maxRpe;
  return lines.map((line) => {
    const trimmed = line.trim();
    if (isPriorRpeLine(trimmed)) return line;
    if (isPhysicalBlockHeader(trimmed) || isWeeklySectionHeader(trimmed)) {
      if (/워밍업\s*블록/.test(trimmed)) currentBlock = 'warmup';
      else if (/메인\s*블록/.test(trimmed)) currentBlock = 'main';
      else if (/보조\s*블록/.test(trimmed)) currentBlock = 'aux';
      else if (/마무리\s*블록/.test(trimmed)) currentBlock = 'finish';
      else if (/저녁\s*웨이트\s*메뉴/.test(trimmed)) currentBlock = 'evening';
      else currentBlock = '';
      return line;
    }
    if (!isExerciseCardLine(trimmed)) return line;
    const isTarget = currentBlock === 'main' || currentBlock === 'aux' || currentBlock === 'evening';
    if (!isTarget) return line;
    let out = line;
    if (isRecovery || offPolicy.phase === 'rest') {
      out = out.replace(/\b\d+(?:\.\d+)?(?:\s*(?:~|-)\s*\d+(?:\.\d+)?)?\s*kg\b/gi, '').replace(/\(\s*의?\s*\d{2,3}\s*%\s*수준\s*\)/gi, '').replace(/\b\d{2,3}(?:\s*(?:~|-)\s*\d{2,3})?\s*%/g, '');
      out = out.replace(/RPE\s*(\d+(?:\.\d+)?)/gi, (_, n) => `RPE ${Math.min(Number(n), effectiveMaxRpe)}`);
      return stripEmptyParens(out);
    }
    out = out.replace(/\b(\d{2,3})(?:\s*(?:~|-)\s*(\d{2,3}))?\s*%/g, (_, p1, p2) => {
      const c1 = Math.min(Number(p1), effectiveMaxPct);
      if (!p2) return `${c1}%`;
      const c2 = Math.min(Number(p2), effectiveMaxPct);
      return c1 === c2 ? `${c1}%` : `${c1}~${c2}%`;
    });
    out = out.replace(/RPE\s*(\d+(?:\.\d+)?)/gi, (_, n) => `RPE ${Math.min(Number(n), effectiveMaxRpe)}`);
    return stripEmptyParens(out);
  }).join('\n');
}

function enforceRecoveryPrescription(text, isRecovery, policy) {
  if (!isRecovery) return text;
  const capRpe = policy && policy.maxRpe ? Math.min(policy.maxRpe, 4) : 4;
  const lines = String(text || '').split(/\r?\n/);
  let currentBlock = '', blockHasBodyweight = false;
  return lines.map((line) => {
    const trimmed = line.trim();
    if (isPriorRpeLine(trimmed)) return line;
    if (isPhysicalBlockHeader(trimmed) || isWeeklySectionHeader(trimmed)) {
      if (/워밍업\s*블록/.test(trimmed)) currentBlock = 'warmup';
      else if (/메인\s*블록/.test(trimmed)) currentBlock = 'main';
      else if (/보조\s*블록/.test(trimmed)) currentBlock = 'aux';
      else if (/마무리\s*블록/.test(trimmed)) currentBlock = 'finish';
      else if (/저녁\s*웨이트\s*메뉴/.test(trimmed)) currentBlock = 'evening';
      else currentBlock = '';
      blockHasBodyweight = false;
      return line;
    }
    if (/^요약\s*:/.test(trimmed) && /맨몸/.test(trimmed)) blockHasBodyweight = true;
    if (!isExerciseCardLine(trimmed)) return line;
    const isTarget = currentBlock === 'main' || currentBlock === 'aux' || currentBlock === 'evening';
    if (!isTarget) return line;
    let out = line;
    const lineHasBodyweight = blockHasBodyweight || /맨몸/.test(out);
    if (lineHasBodyweight) {
      out = out.replace(/\b\d+(?:\.\d+)?(?:\s*(?:~|-)\s*\d+(?:\.\d+)?)?\s*kg\b/gi, '').replace(/\(\s*의?\s*\d{2,3}\s*%\s*수준\s*\)/gi, '').replace(/\b\d{2,3}(?:\s*(?:~|-)\s*\d{2,3})?\s*%/g, '');
    } else {
      out = out.replace(/\b(\d{2,3})(?:\s*(?:~|-)\s*(\d{2,3}))?\s*%/g, (_, p1, p2) => {
        const c1 = Math.min(Number(p1), 45);
        if (!p2) return `${c1}%`;
        const c2 = Math.min(Number(p2), 45);
        return c1 === c2 ? `${c1}%` : `${c1}~${c2}%`;
      });
    }
    out = out.replace(/RPE\s*(\d+(?:\.\d+)?)/gi, (_, n) => `RPE ${Math.min(Number(n), capRpe)}`);
    return stripEmptyParens(out);
  }).join('\n');
}

function reconcilePrescriptionWeights(text, prompt, policy) {
  const baseWeights = parseBaseWeights(prompt);
  const stripHeavy = Boolean(policy && policy.isRecoveryCap);
  const lines = String(text || '').split(/\r?\n/);
  let currentBlock = '', blockSaysBodyweight = false;
  return lines.map((line) => {
    const trimmed = line.trim();
    if (isPriorRpeLine(trimmed)) return line;
    if (isPhysicalBlockHeader(trimmed) || isWeeklySectionHeader(trimmed)) {
      if (/워밍업\s*블록/.test(trimmed)) currentBlock = 'warmup';
      else if (/메인\s*블록/.test(trimmed)) currentBlock = 'main';
      else if (/보조\s*블록/.test(trimmed)) currentBlock = 'aux';
      else if (/마무리\s*블록/.test(trimmed)) currentBlock = 'finish';
      else if (/훈련\s*전\s*보강\s*메뉴/.test(trimmed)) currentBlock = 'pre';
      else if (/저녁\s*웨이트\s*메뉴/.test(trimmed)) currentBlock = 'evening';
      else currentBlock = '';
      blockSaysBodyweight = false;
      return stripEmptyParens(line);
    }
    if (/^요약\s*:/.test(trimmed)) {
      if (/맨몸/.test(trimmed) && !/kg|%|덤벨|바벨/.test(trimmed)) blockSaysBodyweight = true;
      return stripEmptyParens(line);
    }
    if (!isExerciseCardLine(trimmed)) return stripEmptyParens(line);
    const cardSaysBodyweight = blockSaysBodyweight || /맨몸/.test(line) || (stripHeavy && (currentBlock === 'main' || currentBlock === 'aux' || currentBlock === 'evening'));
    if (cardSaysBodyweight) {
      return stripEmptyParens(line.replace(/\b\d+(?:\.\d+)?(?:\s*(?:~|-)\s*\d+(?:\.\d+)?)?\s*kg\b/gi, '').replace(/\(\s*의?\s*\d{2,3}\s*%\s*수준\s*\)/gi, '').replace(/\b\d{2,3}(?:\s*(?:~|-)\s*\d{2,3})?\s*%/g, ''));
    }
    const baseInfo = matchLiftBaseWeight(trimmed, baseWeights);
    if (!baseInfo) {
      let noKg = stripEmptyParens(line.replace(/\b\d+(?:\.\d+)?\s*(?:~|-)\s*\d+(?:\.\d+)?\s*kg\b/gi, '').replace(/\b\d+(?:\.\d+)?\s*kg\b/gi, '').replace(/\(\s*의?\s*\d{2,3}\s*%\s*수준\s*\)/gi, ''));
      if (!/RPE\s*\d/i.test(noKg) && !/맨몸|가벼운\s*덤벨/.test(noKg)) noKg = noKg.replace(/\|\s*([^|]+)$/, '| RPE 기준 · $1');
      return noKg;
    }
    const base = baseInfo.kg, baseLabel = baseInfo.label;
    const danglingPctMatch = line.match(/\(\s*의\s*(\d{2,3})\s*%[^)]*\)/i);
    const pctRangeMatch = line.match(/(\d{2,3})\s*(?:~|-)\s*(\d{2,3})\s*%/);
    const pctSingleMatch = !pctRangeMatch && line.match(/(\d{2,3})\s*%/);
    const kgRangeMatch = line.match(/(\d+(?:\.\d+)?)\s*(?:~|-)\s*(\d+(?:\.\d+)?)\s*kg/i);
    const kgSingleMatch = !kgRangeMatch && line.match(/(\d+(?:\.\d+)?)\s*kg/i);
    if (danglingPctMatch) { const p = Number(danglingPctMatch[1]); const k = roundTo2_5((base * p) / 100); return stripEmptyParens(line.replace(danglingPctMatch[0], `(${baseLabel} 기준 ${p}% · ${k}kg)`)); }
    if (pctRangeMatch) { const p1 = Number(pctRangeMatch[1]), p2 = Number(pctRangeMatch[2]); const k1 = roundTo2_5((base * p1) / 100), k2 = roundTo2_5((base * p2) / 100); const kgStr = k1 === k2 ? `${k1}kg` : `${k1}~${k2}kg`; return stripEmptyParens(line.replace(/\b\d+(?:\.\d+)?(?:\s*(?:~|-)\s*\d+(?:\.\d+)?)?\s*kg\b/gi, '').replace(pctRangeMatch[0], `${baseLabel} 기준 ${p1}~${p2}% · ${kgStr}`)); }
    if (pctSingleMatch) { const p = Number(pctSingleMatch[1]); const k = roundTo2_5((base * p) / 100); return stripEmptyParens(line.replace(/\b\d+(?:\.\d+)?(?:\s*(?:~|-)\s*\d+(?:\.\d+)?)?\s*kg\b/gi, '').replace(pctSingleMatch[0], `${baseLabel} 기준 ${p}% · ${k}kg`)); }
    if (kgRangeMatch) { const k1 = Number(kgRangeMatch[1]), k2 = Number(kgRangeMatch[2]); const p1 = Math.round((k1 / base) * 100), p2 = Math.round((k2 / base) * 100); const pctStr = p1 === p2 ? `${p1}%` : `${p1}~${p2}%`; return stripEmptyParens(line.replace(kgRangeMatch[0], `${baseLabel} 기준 ${pctStr} · ${k1}~${k2}kg`)); }
    if (kgSingleMatch) { const k = Number(kgSingleMatch[1]); const p = Math.round((k / base) * 100); return stripEmptyParens(line.replace(kgSingleMatch[0], `${baseLabel} 기준 ${p}% · ${k}kg`)); }
    return stripEmptyParens(line);
  }).join('\n');
}

function computeBodyMetricsFromPrescription(text, prompt) {
  const baseWeights = parseBaseWeights(prompt);
  const lines = String(text || '').split(/\r?\n/);
  let currentBlock = '', totalMinutes = 0, cardCount = 0;
  const rpes = [], pcts = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (isPhysicalBlockHeader(trimmed) || isWeeklySectionHeader(trimmed)) {
      if (/워밍업\s*블록/.test(trimmed)) currentBlock = 'warmup';
      else if (/메인\s*블록/.test(trimmed)) currentBlock = 'main';
      else if (/보조\s*블록/.test(trimmed)) currentBlock = 'aux';
      else if (/마무리\s*블록/.test(trimmed)) currentBlock = 'finish';
      else currentBlock = '';
      continue;
    }
    if (!currentBlock || !isExerciseCardLine(trimmed)) continue;
    cardCount += 1;
    const explicitMinMatch = trimmed.match(/(\d{1,3})\s*분/);
    const explicitSecMatch = trimmed.match(/(\d{1,3})\s*초/);
    if (explicitMinMatch) totalMinutes += Number(explicitMinMatch[1]);
    else if (explicitSecMatch) totalMinutes += Number(explicitSecMatch[1]) / 60 + 0.5;
    else {
      const setMatch = trimmed.match(/(\d+)\s*(?:바퀴|세트)/) || trimmed.match(/(\d+)\s*[x×*]\s*\d+/i);
      const sets = setMatch ? Math.max(1, Math.min(8, Number(setMatch[1]))) : (currentBlock === 'warmup' || currentBlock === 'finish' ? 1 : 3);
      totalMinutes += sets * ((currentBlock === 'main' ? 1.0 : currentBlock === 'aux' ? 0.8 : 0.6) + (currentBlock === 'main' ? 1.5 : currentBlock === 'aux' ? 1.0 : 0.5));
    }
    if (currentBlock === 'main' || currentBlock === 'aux') {
      [...trimmed.matchAll(/RPE\s*(\d+(?:\.\d+)?)/gi)].forEach((m) => { const v = Number(m[1]); if (!Number.isNaN(v)) rpes.push(v); });
      const baseInfo = matchLiftBaseWeight(trimmed, baseWeights);
      if (baseInfo) {
        const pctMatches = [...trimmed.matchAll(/(\d{2,3})\s*%/g)];
        if (pctMatches.length) pctMatches.forEach((m) => pcts.push(Number(m[1])));
        else [...trimmed.matchAll(/(\d+(?:\.\d+)?)\s*kg/gi)].forEach((m) => pcts.push(Math.round((Number(m[1]) / baseInfo.kg) * 100)));
      }
    }
  }
  if (!cardCount) return { hasBody: false, durationText: null, rpeRangeText: null, pctRangeText: null, maxRpe: null };
  const exactMin = Math.max(5, Math.round(totalMinutes + Math.min(4, Math.max(1, Math.round(cardCount * 0.35)))));
  const durationText = `${Math.max(5, exactMin - 2)}~${exactMin + 3}분`;
  const rpeRangeText = rpes.length ? (Math.min(...rpes) === Math.max(...rpes) ? `RPE ${Math.min(...rpes)}` : `RPE ${Math.min(...rpes)}~${Math.max(...rpes)}`) : null;
  const pctRangeText = pcts.length ? (Math.min(...pcts) === Math.max(...pcts) ? `${Math.min(...pcts)}%` : `${Math.min(...pcts)}~${Math.max(...pcts)}%`) : null;
  return { hasBody: true, durationText, rpeRangeText, pctRangeText, maxRpe: rpes.length ? Math.max(...rpes) : null };
}

function buildPositionFocusNote(prompt) {
  const role = extractPromptRoleLabel(prompt);
  if (/GK|골키퍼/i.test(role) && /스위퍼/.test(prompt)) return '측면 이동과 착지·뒷공간 커버 전환을 중심으로 정리했어.';
  return buildRoleSpecificFocus(prompt);
}

function syncJudgmentWithMetrics(text, metrics, isRecovery, policy, prompt) {
  if (!metrics || !metrics.hasBody) return text;
  const offPolicy = policy && policy.offPolicy ? policy.offPolicy : null;
  const lines = String(text || '').split(/\r?\n/);
  let inJudge = false;
  const actualHighRpe = typeof metrics.maxRpe === 'number' && metrics.maxRpe >= 7 && !isRecovery && !isMorningUncheckedPrompt(prompt);
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (/^(?:\d+[.)]\s*)?오늘의\s*판단/.test(trimmed)) { inJudge = true; continue; }
    if (inJudge && (isPhysicalBlockHeader(trimmed) || isWeeklySectionHeader(trimmed))) { inJudge = false; continue; }
    if (inJudge && /^요약\s*:/.test(trimmed)) {
      let line = lines[i];
      if (metrics.durationText) line = line.replace(/\d{1,3}\s*(?:~|-)\s*\d{1,3}\s*분|\d{2,3}\s*분/g, metrics.durationText);
      if (isRecovery) {
        line = line
          .replace(/하체\s*근력/g, policy.sessionTitle || '회복·모빌리티')
          .replace(/전신\s*복합\s*근력/g, policy.sessionTitle || '회복·모빌리티')
          .replace(/강도는\s*유지[^.!\n]*[.!]?/g, '강도를 낮춰 회복 위주로 가져갈게.')
          .replace(/고강도\s*유지/g, '회복 위주')
          .replace(/강도\s*유지/g, '회복 위주');
      } else if (actualHighRpe) {
        line = line.replace(/회복\s*위주/g, '고강도 유지').replace(/회복\s*우선/g, '강도 유지').replace(/저강도/g, '고강도');
      }
      if (isRecovery && offPolicy && offPolicy.phase === 'rest') line = line.replace(/\d{2,3}\s*(?:~|-)\s*\d{2,3}\s*%\s*[,·]?\s*|\d{2,3}\s*%\s*[,·]?\s*/g, '');
      else if (metrics.pctRangeText && !isRecovery) line = line.replace(/\d{2,3}\s*(?:~|-)\s*\d{2,3}\s*%|\d{2,3}\s*%/g, metrics.pctRangeText);
      if (policy && policy.maxRpe !== null && policy.maxRpe !== undefined) line = line.replace(/RPE\s*\d+(?:\.\d+)?(?:\s*(?:~|-)\s*\d+(?:\.\d+)?)?/gi, `오늘 상한 RPE ${policy.maxRpe} 이하`);
      else if (metrics.rpeRangeText) line = line.replace(/RPE\s*\d+(?:\.\d+)?(?:\s*(?:~|-)\s*\d+(?:\.\d+)?)?/gi, metrics.rpeRangeText);
      if (offPolicy && line.indexOf('기준)') < 0) line = `${line} (${offPolicy.labelKo} 기준)`;
      if (prompt && !/뒷공간\s*커버|높은\s*라인|전환\s*흐름|측면\s*이동|반복\s*스프린트/.test(line)) line = `${line} ${buildPositionFocusNote(prompt)}`;
      lines[i] = stripEmptyParens(stripInternalInstructionLeak(line)).trim();
      break;
    }
  }
  return lines.join('\n');
}

const EXERCISE_FUNCTION_DICTIONARY = [
  { pattern: /핵\s*스쿼트|핵스쿼트|hack\s*squat/i, fn: '하체 기본 힘·지면 반력.' },
  { pattern: /러닝머신|트레드밀/, fn: '유산소 지구력과 리듬 유지.' },
  { pattern: /인클라인\s*걷기|인클라인/, fn: '저충격 경사 유산소와 둔근·종아리 지구력.' },
  { pattern: /자전거|사이클/, fn: '착지 부담 없는 유산소 순환과 하체 피로 해소.' },
  { pattern: /밴드\s*풀\s*아파트|풀아파트|페이스\s*풀/, fn: '어깨 뒤쪽과 등 상부를 깨우는 종목이야.' },
  { pattern: /몬스터\s*워크|몬스터워크|사이드\s*밴드\s*워크/, fn: '엉덩이 옆 근육을 깨워 무릎이 안으로 무너지지 않게 해줘.' },
  { pattern: /데드\s*버그|버드\s*독|팔로프|코어|안티/, fn: '코어 안정성.' },
  { pattern: /햄스트링\s*(?:이완|스트레칭)/, fn: '햄스트링 유연성.' },
  { pattern: /폼롤링|폼롤러|근막/, fn: '근막 이완.' },
  { pattern: /카프\s*레이즈|종아리|아킬레스/, fn: '발목·점프.' },
  { pattern: /누운\s*호흡|복식\s*호흡|호흡/, fn: '호흡·이완.' },
  { pattern: /글루트\s*브릿지|힙\s*쓰러스트|브릿지/, fn: '둔근 신전·골반 정렬.' },
  { pattern: /레그\s*컬|노르딕/, fn: '햄스트링 감속·신장성.' },
  { pattern: /벤치\s*프레스|푸시\s*업|딥스|프레스/, fn: '상체 미는 출력·견갑 안정성.' },
  { pattern: /스쿼트|레그프레스|월\s*싯|런지|스플릿/, fn: '하체 기본 힘·지면 반력.' },
  { pattern: /데드리프트|루마니안|rdl|힙\s*힌지/, fn: '후면 사슬·고관절 힌지.' },
  { pattern: /로우|풀업|친업|랫풀/, fn: '견갑 안정·당기는 힘.' },
  { pattern: /모빌리티|스트레칭|서클/, fn: '관절 가동 범위.' }
];

function lookupExerciseFunction(cardName) {
  const n = String(cardName || '').toLowerCase();
  for (const entry of EXERCISE_FUNCTION_DICTIONARY) {
    if (entry.pattern.test(n)) return entry.fn;
  }
  return null;
}

const PATTERN_ALT_POOL = {
  push: ['푸시업', '파이크 푸시업', '디클라인 푸시업', '클로즈그립 푸시업'],
  pull: ['인버티드 로우', '슈퍼맨 로우', '프론 Y-T-W 홀드', '슈퍼맨 풀'],
  hinge: ['싱글레그 글루트 브릿지', '글루트 브릿지', '싱글레그 힙 힌지', '브릿지 워크아웃'],
  squat: ['맨몸 스플릿 스쿼트', '월 싯 홀드', '리버스 런지', '템포 에어 스쿼트'],
  core: ['데드 버그', '사이드 플랭크', '할로우 바디 홀드', '버드 독'],
  cardio: ['빠른 실내 걷기', '제자리 마운틴 클라이머', '쉐도우 스텝 서킷', '스텝 터치'],
  mobility: ['90/90 고관절 전환', '흉추 오픈북 회전', '발목 배굴 락', '차일드 포즈 호흡'], power: ['스쿼트 점프', '카운터무브먼트 점프', '싱글레그 홉'], calf: ['싱글레그 카프 레이즈', '월 카프 레이즈', '템포 카프 레이즈']
};

function detectPatternForAlternative(name) {
  const n = String(name || '').toLowerCase();
  if (/메디신|클린|스내치|박스\s*점프|슬레드/.test(n)) return 'power'; if (/카프|종아리/.test(n)) return 'calf'; if (/벤치|프레스|딥스|랜드마인|레터럴|숄더|체스트|삼두/.test(n)) return 'push';
  if (/풀업|친업|로우|랫풀|이두|암\s*컬/.test(n)) return 'pull';
  if (/데드리프트|루마니안|rdl|노르딕|힙쓰러스트|레그\s*컬|백\s*익스텐션|굿모닝|케틀벨\s*스윙/.test(n)) return 'hinge';
  if (/스쿼트|레그\s*프레스|레그\s*익스텐션|핵\s*스쿼트|런지/.test(n)) return 'squat';
  if (/코어|플랭크|데드\s*버그|버드\s*독|팔로프/.test(n)) return 'core';
  if (/러닝머신|트레드밀|인클라인|자전거|사이클|바이크|로잉|에르고/.test(n)) return 'cardio';
  if (/폼롤|스트레칭|모빌리티|호흡/.test(n)) return 'mobility';
  return 'core';
}

function getNoEquipmentFallbackForCard(cardLine, usedAltSet) {
  const pattern = detectPatternForAlternative(cardLine);
  const pool = PATTERN_ALT_POOL[pattern] || PATTERN_ALT_POOL.core;
  const set = usedAltSet || new Set();
  const chosen = pool.find((item) => !set.has(item)) || pool[0];
  set.add(chosen);
  const unit = pattern === 'cardio' ? '10분' : '3바퀴×8회';
  return `대체: ${chosen} | ${unit} | 맨몸 RPE 4`;
}

function isReasonMatchingDictionaryFunction(reasonText, dictFn) {
  const r = String(reasonText || '').replace(/^근거\s*:\s*/, '').replace(/\.$/, '').trim();
  const d = String(dictFn || '').replace(/\.$/, '').trim();
  if (!r || !d) return false;
  if (r === d) return true;
  if (/유산소|순환|지구력/.test(d)) return /유산소|심폐|지구력|순환|걷기|사이클/.test(r);
  if (/하체\s*기본\s*힘|지면\s*반력/.test(d)) return /하체|지면|스쿼트|대퇴/.test(r) && !/코어|몸통|척추/.test(r);
  if (/코어\s*안정성/.test(d)) return /코어|몸통|척추|복압/.test(r);
  if (/햄스트링\s*유연성/.test(d)) return /햄스트링|유연|스트레칭/.test(r);
  if (/근막\s*이완/.test(d)) return /근막|이완|폼롤/.test(r);
  if (/발목·점프/.test(d)) return /발목|점프|종아리/.test(r);
  if (/호흡·이완/.test(d)) return /호흡|이완|횡격막/.test(r);
  return false;
}

function isGenericBalanceReason(text) {
  return /전체\s*균형|회복\s*리듬|기준으로\s*넣은\s*종목|동작\s*기능\s*유지|무난한\s*컨디션\s*유지|동선\s*기준|주기\s*기준|세트\s*수를\s*늘리기보다|정확한\s*자세로|맞추기\s*위해\s*넣은\s*종목/i.test(String(text || ''));
}

function tokenizeReason(text) {
  return String(text || '').replace(/^근거\s*:\s*/, '').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((t) => t.length >= 2);
}

function isDuplicateReason(reasonText, seenReasons) {
  const norm = normalizeNoSpace(String(reasonText || '').replace(/^근거\s*:\s*/, ''));
  if (!norm) return true;
  if (seenReasons.some((s) => s.norm === norm)) return true;
  const tokens = new Set(tokenizeReason(reasonText));
  if (tokens.size < 2) return false;
  for (const prev of seenReasons) {
    let inter = 0;
    tokens.forEach((t) => { if (prev.tokens.has(t)) inter += 1; });
    const union = tokens.size + prev.tokens.size - inter;
    if (union > 0 && inter / union >= 0.72) return true;
  }
  return false;
}

function formatDictionaryReason(dictFn, seenReasons) {
  const cleanFn = String(dictFn || '').trim();
  const base = `근거: ${cleanFn}`;
  if (!isDuplicateReason(base, seenReasons)) return base;
  for (const v of [`근거: ${cleanFn.replace(/\.$/, '')} 유지.`, `근거: ${cleanFn.replace(/\.$/, '')} 보완.`, `근거: ${cleanFn.replace(/\.$/, '')} 초점.`]) {
    if (!isDuplicateReason(v, seenReasons)) return v;
  }
  return base;
}

function dedupeAndGroundReasons(text, prompt) {
  const lines = String(text || '').split(/\r?\n/);
  let lastCardName = '';
  const seenReasons = [];
  const usedAltSet = new Set();
  const out = [];
  let cursor = 0;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    if (isPhysicalBlockHeader(trimmed) || isWeeklySectionHeader(trimmed)) { out.push(rawLine); continue; }
    if (isExerciseCardLine(trimmed)) {
      lastCardName = trimmed.replace(/^[-*•·]\s*|\d+[.)]\s*/, '').split('|')[0].trim();
      out.push(rawLine);
      const nextTrimmed = (lines[i + 1] || '').trim();
      if (lastCardName && !isReasonLine(nextTrimmed)) {
        const dictFn = lookupExerciseFunction(lastCardName);
        if (dictFn) {
          const generated = formatDictionaryReason(dictFn, seenReasons);
          out.push(generated);
          seenReasons.push({ norm: normalizeNoSpace(generated.replace(/^근거\s*:\s*/, '')), tokens: new Set(tokenizeReason(generated)) });
        }
      }
      const hasAltNext = /^대체\s*:/i.test((lines[i + 1] || '').trim()) || /^대체\s*:/i.test((lines[i + 2] || '').trim());
      if (lastCardName && requiresEquipmentServer(lastCardName) && !hasAltNext) {
        out.push(getNoEquipmentFallbackForCard(trimmed, usedAltSet));
      }
      continue;
    }
    if (!isReasonLine(trimmed)) { out.push(rawLine); continue; }
    if (/^대체\s*:/i.test(trimmed)) {
      const altName = trimmed.replace(/^대체\s*:\s*/i, '').split('|')[0].trim();
      if (!requiresEquipmentServer(lastCardName)) { /* 맨몸 종목 대체 줄은 버린다 */ } else if (!altName || requiresEquipmentServer(altName) || usedAltSet.has(altName)) {
        out.push(getNoEquipmentFallbackForCard(lastCardName, usedAltSet));
      } else {
        if (altName) usedAltSet.add(altName);
        out.push(stripInternalInstructionLeak(stripForeignPositionLeak(trimmed, prompt)));
      }
      continue;
    }
    let currentLine = stripInternalInstructionLeak(stripForeignPositionLeak(trimmed, prompt));
    if (!lastCardName) { out.push(currentLine); continue; }
    const dictFn = lookupExerciseFunction(lastCardName);
    const content = currentLine.replace(/^근거\s*:\s*/, '').trim();
    const needsReplace = !content || isGenericBalanceReason(content) || isDuplicateReason(currentLine, seenReasons);
    if (dictFn && (needsReplace || !isReasonMatchingDictionaryFunction(currentLine, dictFn))) currentLine = formatDictionaryReason(dictFn, seenReasons);
    else if (dictFn) currentLine = `근거: ${dictFn}`;
    else if (needsReplace) { cursor += 1; currentLine = cursor === 1 ? `근거: ${lastCardName} 제어.` : `근거: ${lastCardName} 감각 유지.`; }
    else currentLine = `근거: ${content}`;
    out.push(currentLine);
    seenReasons.push({ norm: normalizeNoSpace(currentLine.replace(/^근거\s*:\s*/, '')), tokens: new Set(tokenizeReason(currentLine)) });
  }
  return out.join('\n');
}

function extractMdRationale(prompt) {
  const text = String(prompt || '');
  const m = text.match(/MD([+-]\d+)?/i);
  const tag = m ? `MD${m[1] || ''}` : '';
  if (/MD-1/.test(tag)) return 'MD-1은 경기 직전 신경계 피로와 근육 긴장을 피해야 해서 고부하·추가 운동을 제한해.';
  if (/MD\+1/.test(tag)) return 'MD+1은 경기 직후 손상·염증 회복이 우선이라 강도를 낮추고 회복 위주로 제한해.';
  if (/MD\b/.test(tag)) return 'MD(경기 당일)는 실전 에너지 보존이 최우선이라 추가 웨이트를 제한해.';
  if (/MD-2/.test(tag)) return 'MD-2는 스피드·반응 유지 수준만 남기고 과도한 볼륨을 줄여.';
  if (/MD-(?:5|4|3)/.test(tag)) return `${tag}는 경기까지 여유가 있어 본체 리듬을 유지하되 누적 부하·통증에 맞춰 볼륨을 조율해.`;
  return '시즌 중 일정에 맞춰 경기력 유지와 피로 누적 균형으로 강도를 조절해.';
}

function buildRoleStyleCue(prompt) {
  const role = extractPromptRoleLabel(prompt);
  if (/스위퍼/.test(prompt) && /GK|골키퍼/.test(role)) return '발밑 배급·잔스텝·라인 밖 커버 전환 자세를 한 번 더 점검해';
  if (/사이드백/.test(role)) return '반복 스프린트와 감속 제동 자세를 한 번 더 점검해';
  if (/민첩|잔스텝/.test(prompt)) return '짧은 리액션 스텝 후 중심 흔들림 없이 멈추는 자세 팁을 넣어';
  if (/공중볼/.test(prompt)) return '도약 전 시선 고정과 공중 균형 유지 자세 팁을 넣어';
  if (/센터백|스토퍼|파이터/.test(prompt)) return '대인 경합 직전 골반 각도와 첫 스텝 브레이킹 자세 팁을 넣어';
  if (/윙어/.test(prompt)) return '공수 전환 첫 3보 가속과 감속 밸런스 자세 팁을 넣어';
  return `${role} 특성에 맞는 첫 스텝·중심 이동 자세 팁을 1개 넣어`;
}

function buildPositionExamplesGuide() {
  return [
    '[훈련 전 보강 참고 예시 · 목록 고정 아님, 수준 참고용]',
    '- GK: 90/90 고관절 전환 + 누운 호흡·복압 세팅 + 발밑 배급·잔스텝·라인 밖 커버 자세 팁',
    '- DF: 둔근 브릿지(비체중/저강도) + 내전근 아이소메트릭 + 반복 스프린트·감속 브레이킹 자세 팁',
    '- MF: 고관절 굴곡근 이완 + 코어 항회전 홀드 + 전환 첫 3보 가속 자세 팁',
    '- FW: 햄스트링 가벼운 펌핑 + 발목 배굴 활성화 + 스프린트 감속 밸런스 자세 팁'
  ].join('\n');
}

function buildCardioPoolGuide(prompt) {
  if (!isOffseasonPrompt(prompt) && !isCampPrompt(prompt)) return '';
  return [
    '[비시즌·전지훈련 유산소 종목 풀 · 세션 목적에 따라 선택·강도 판단]',
    '- 후보: 트레드밀(러닝머신), 인클라인 걷기, 자전거/바이크, 로잉 에르고 등', '- 비시즌·전지훈련 처방을 웨이트만으로 짜지 말고 세션 목적에 맞으면 유산소를 섞어. 고정 배치·고정 횟수는 강제하지 않으니 코치가 판단해.',
    '- 투입 여부와 강도(RPE·시간)는 피로도·통증·세션 목적에 맞춰 코치가 스스로 결정해.'
  ].join('\n');
}

function buildPainMicroLoadGuidance(prompt) {
  const text = String(prompt || '');
  const activeKeys = getActivePainKeys(text);
  if (!activeKeys.length) return '';
  const hasSevere = /3단계/.test(text);
  const sig = parseLoadSignals(text);
  const notes = [];
  for (const key of activeKeys) {
    const label = key === 'shoulder' ? '어깨' : key === 'knee' ? '무릎' : key === 'handWrist' ? '손목·손가락' : '발목';
    if (hasSevere || sig.totalLoad >= 900) notes.push(`${label}는 통증 단계·누적 부하가 높아 고부하 종목을 제외하고 통증 없는 범위의 가벼운 강화와 중단·의료진 확인 기준을 명시해.`);
    else if (key === 'shoulder') notes.push('어깨는 통증 없는 범위에서 견갑 하강·후인 경량 강화만 본체에 넣고 2단계 이상 시 즉시 중단.');
    else if (key === 'knee') notes.push('무릎은 비체중·저강도 경량 강화(둔근 연계·등척)만 본체에 넣고 착지·2단계 이상 시 중단.');
    else if (key === 'handWrist') notes.push('손목·손가락은 지면 지지 없는 경량 컨트롤만 허용하고 통증 시 중단.');
    else notes.push('발목은 점프·착지 없는 경량 강화만 본체에 넣고 통증 시 중단.');
  }
  return `[통증 경량 강화·제외 기준] ${notes.join(' ')}`;
}

function buildNutritionAwarePrompt(prompt) { prompt=String(prompt||"")+" [오늘 영양 목표] "+buildDailyNutritionNote(prompt,null)+" 영양 안내는 이 양·타이밍·메뉴를 오늘 값으로 삼아 짧게 1~2줄로 쓰고 어제와 같은 일반 문장을 반복하지 마라. 안내 문장(영양·수면·회복·허용 범위·중단 신호)은 운동 종목 줄로 쓰지 말고 종목 목록 뒤 안내로 분리하라. 종목 줄에는 실제 운동만 쓴다. 비시즌이면 점수와 통증이 허용할 때 가벼운 보강·모빌리티 위주로 끝내지 말고 주운동·보조 근력·단측/햄스트링·코어·컨디셔닝 중 오늘 목적에 맞는 블록을 충분히 채워 프로 선수 훈련 세션답게 구성하라. 종목 수와 강도는 고정하지 말고 코치가 판단하되 상한 안에서는 도전적으로 처방하라."; const seasonRule = isInSeasonPrompt(prompt) ? '시즌 중이므로 경기 일정에 맞는 표현만 사용해.' : '비시즌·전지훈련이므로 경기, 경기 전, MD 표현을 절대 쓰지 말고 훈련·회복 맥락으로만 써. 경기나 강한 훈련 전 같은 표현도 금지야.'; return [prompt, '[영양 맥락 규칙]', seasonRule, '식단 타이밍의 훈련 전·훈련 후·취침 전은 서로 다른 내용으로 써. 취침 전은 훈련 전 내용을 반복하지 말고 수면·회복 중심으로 카제인이나 그릭요거트 같은 가벼운 단백질과 과식 피하기를 안내해.', '[보충제 체크], [스포츠 영양], [식단 타이밍] 같은 대괄호 마커는 항목 내용 안에 넣지 마.'].join(String.fromCharCode(10)); } function buildWeeklyAwarePromptUnused(prompt, mode) {
  const policy = computeUnifiedCoachPolicy(prompt);
  const roleFocus = buildRoleSpecificFocus(prompt);
  const hierarchyLine = '[시즌 강도 위계] 비시즌 강화기(최대) > 전지훈련(주차 기준·중간) > 시즌 중(경기 일정 연동) 순서로 유지하고, 포지션 특화(' + roleFocus + ')는 시즌과 무관하게 반영해.';
  const cardioLine = buildCardioPoolGuide(prompt);
  const noEquipLine = '[무도구 대체] 장비가 필요한 종목에만 그 종목 줄 바로 아래에 "대체: 종목명 | 세트/시간 | RPE" 형식으로 목적·패턴에 맞는 맨몸 대체를 적어. 맨몸 종목에는 대체를 적지 마.';
  const uncheckedLine = isMorningUncheckedPrompt(prompt)
    ? '[아침 체크 미완료 가드] 오늘 아침 체크가 없다. 옛 아침 점수나 오늘 세션 횟수·부하를 사실처럼 말하지 말고, 그 점에 대해서는 오늘 아침 체크가 없다고만 해. 먼저 아침 체크를 하라고 안내하며 보수적으로 짜.'
    : '';
  const unifiedLine = policy.active ? `[통합 처방 기준] 제목:${policy.sessionTitle} · 판단:${policy.judgmentTone} · 시간:${policy.durationRange} · 오늘 상한 RPE ${policy.maxRpe} 이하 · 주간가이드/저녁웨이트 동일 상한 적용(${policy.reasons.join(' · ')})` : '';
  const offPolicy = policy.offPolicy;
  if (offPolicy) {
    return `${prompt}\n\n${['[비시즌 단계별 강도 지침]', `- 단계 이름: ${offPolicy.labelKo} (${policy.focusMode})`, policy.isRecoveryCap ? `- 회복 우선 판단: ${policy.sessionTitle}, ${policy.durationRange}, 오늘 상한 RPE ${policy.maxRpe} 이하로 통일해.` : `- ${offPolicy.labelKo} 단계는 ${policy.maxPct}% 이하·오늘 상한 RPE ${policy.maxRpe} 이하로 판단 문구와 처방 강도를 일치시켜.`, uncheckedLine, cardioLine, noEquipLine, hierarchyLine, unifiedLine].filter(Boolean).join('\n')}`;
  }
  if (!isInSeasonPrompt(prompt)) return [prompt, uncheckedLine, cardioLine, noEquipLine, hierarchyLine, unifiedLine].filter(Boolean).join('\n\n');
  const sig = parseLoadSignals(prompt);
  const shouldSwitchEveningToRecovery = policy.isRecoveryCap || sig.totalLoad >= 800 || sig.sessionCount >= 3 || sig.pain2Count >= 2 || /MD-1|MD\+1|MD\b/.test(prompt);
  return `${prompt}\n\n${['[시즌 중 처방 메뉴 분리 지침]', '- 비시즌과 전지훈련 구조는 건드리지 말고 시즌 중 처방만 구성해.', '- 워밍업·메인·보조·마무리 본체 구간을 반드시 유지해.', `- MD 판단 근거: ${extractMdRationale(prompt)}`, shouldSwitchEveningToRecovery ? '- 오늘은 추가 운동 없이 휴식/회복 우선 판단이면 부가 섹션을 "선택 회복 메뉴"로 통일하고 "저녁 웨이트 메뉴"는 쓰지 마.' : '- 본체와 분리해서 1. 훈련 전 보강 메뉴 2. 저녁 웨이트 메뉴를 함께 제시해.', `- 포지션·스타일 자세 팁: 훈련 전 보강에 "${buildRoleStyleCue(prompt)}".`, noEquipLine, hierarchyLine, buildPainMicroLoadGuidance(prompt), buildPositionExamplesGuide(), unifiedLine].filter(Boolean).join('\n')}`;
}

const PAIN_BLOCKED_EXERCISES = {
  shoulder: ['플랭크', '사이드 플랭크', '밴드 외회전', '외회전', '벤치프레스', '오버헤드 프레스', '숄더프레스', '딥스', '푸시업', '랫풀다운', '밴드 로우', '밴드 풀아파트', '베어크롤'],
  knee: ['월 싯', '레그프레스', '스쿼트', '런지', '점프', '착지', '레그 익스텐션', '스텝업', '불가리안 스플릿 스쿼트'],
  handWrist: ['베어크롤', '푸시업', '그립'],
  ankle: ['점프', '착지', '카프 레이즈', '런지']
};
const PAIN_SITE_MATCHERS = [
  { key: 'shoulder', pattern: /어깨|회전근개/ },
  { key: 'knee', pattern: /무릎|슬개건/ },
  { key: 'handWrist', pattern: /손가락|손목/ },
  { key: 'ankle', pattern: /발목|아킬레스/ }
];
const CARDIO_POOL_LINES = [
  '- 인클라인 걷기 | 15분 | RPE 4 | 경사·속도를 낮춰 저충격 지구력을 채워',
  '- 자전거 | 15분 | RPE 4 | 착지 부담 없이 하체 순환과 피로 해소에 집중해',
  '- 러닝머신 | 20분 | RPE 5 | 일정 리듬으로 유산소 베이스를 유지해'
];
const BLOCK_SAFE_CANDIDATES = {
  warmup: ['- 누운 호흡 | 1바퀴×5회 | 맨몸 RPE 2 | 갈비뼈 좌우 확장과 복식 호흡으로 긴장을 내려', '- 인클라인 걷기 | 10분 | RPE 3 | 가벼운 경사로 체온과 관절 가동을 먼저 올려', '- 골반 틸트 모빌리티 | 1바퀴×10회 | 맨몸 RPE 3 | 허리 과신전 없이 골반 앞뒤 기울기만 부드럽게 움직여'],
  main: ['- 글루트 브릿지 | 3바퀴×12회 | 맨몸 RPE 4 | 골반 중립 유지하며 둔근 힘으로만 천천히 들어 올려', '- 데드 버그 | 3바퀴×8회 | 맨몸 RPE 4 | 허리가 뜨지 않게 복압을 잡고 반대 팔·다리만 제어해', '- 자전거 | 15분 | RPE 4 | 착지 부담 없이 하체 순환과 피로 해소에 집중해'],
  aux: ['- 인클라인 걷기 | 15분 | RPE 4 | 경사·속도를 낮춰 저충격 지구력을 채워', '- 데드 버그 | 2바퀴×8회 | 맨몸 RPE 3 | 호흡을 끊지 않고 몸통 흔들림 없이 유지해', '- 누운 고관절 외회전 스트레칭 | 2바퀴×30초 | 맨몸 RPE 3 | 통증 없는 범위에서 고관절 바깥쪽만 풀어'],
  finish: ['- 자전거 | 10분 | RPE 3 | 낮은 저항으로 쿨다운하며 젖산과 긴장을 털어', '- 누운 호흡 | 1바퀴×5회 | 맨몸 RPE 2 | 날숨을 길게 가져가며 심박과 근육 긴장을 낮춰']
};

function normalizeNoSpace(str) { return String(str || '').replace(/\s+/g, '').toLowerCase(); }
function getActivePainKeys(prompt) {
  const lines = String(prompt || '').split(/\r?\n/);
  const painContext = lines.filter((l) => /통증|제외/.test(l)).join(' ') || String(prompt || '');
  return PAIN_SITE_MATCHERS.filter((m) => m.pattern.test(painContext)).map((m) => m.key);
}
function countLevel2PainSites(prompt) {
  const matches = String(prompt || '').match(/[^\s,;/|()]+(?:\([^)]*\))?\s*2단계/g) || [];
  return new Set(matches.map((m) => normalizeNoSpace(m.replace(/2단계/, '')))).size;
}
function parseLoadSignals(prompt) { if (isMorningUncheckedPrompt(prompt)) prompt = String(prompt || '').replace(/(?:누적\s*부하|sRPE)\s*[:：]?\s*\d+/gi, '').replace(/(?:총\s*완료\s*세션|오늘\s*세션)\s*[:：]?\s*\d+\s*회/g, '').replace(/(?:준비도|점수)\s*[:：]?\s*\d{1,3}\s*점/g, '');
  const text = String(prompt || '');
  const loadMatches = [...text.matchAll(/(?:누적\s*부하|sRPE)\s*[:：]?\s*(\d{2,5})/gi)];
  const totalLoad = loadMatches.length ? Math.max(...loadMatches.map((m) => Number(m[1]) || 0)) : 0;
  const sessionCountMatch = text.match(/(?:총\s*완료\s*세션|오늘\s*세션)\s*[:：]?\s*(\d+)\s*회/);
  const sessionCount = sessionCountMatch ? Number(sessionCountMatch[1]) : (text.match(/^\s*-\s*\d{1,2}:\d{2}\s+/gm) || []).length;
  const yestRpeMatch = text.match(/전날[^.\n]*RPE\s*(\d+(?:\.\d+)?)/i);
  const yestHighRpe = yestRpeMatch ? Number(yestRpeMatch[1]) >= 9 : /어제[^.\n]*RPE\s*(?:9|10)/i.test(text);
  const sleepLow = /수면\s*(?:[1-3]\/5|부족|저하|미달|[1-5]시간)/.test(text);
  const pain2Count = countLevel2PainSites(text);
  const isInSeason = isInSeasonPrompt(text);
  const scoreMatch = text.match(/(?:\[점수\/근거\]|준비도|점수)\s*[:：]?\s*(\d{1,3})\s*점/i);
  const readinessScore = scoreMatch ? Number(scoreMatch[1]) : null;
  const whoopMatch = text.match(/WHOOP\s*(\d{1,3})\s*%/i);
  const whoopRecovery = whoopMatch ? Number(whoopMatch[1]) : null;
  return { totalLoad, sessionCount, yestHighRpe, sleepLow, pain2Count, isInSeason, readinessScore, lowReadiness: readinessScore !== null && readinessScore < 50, whoopRecovery, lowWhoop: whoopRecovery !== null && whoopRecovery <= 45 };
}
function computeLoadCapPolicy(prompt) { return computeUnifiedCoachPolicy(prompt); }
function getBlockedListForPrompt(prompt) {
  const merged = [];
  for (const key of getActivePainKeys(prompt)) {
    for (const ex of PAIN_BLOCKED_EXERCISES[key] || []) {
      const norm = normalizeNoSpace(ex);
      if (!merged.some((item) => item.norm === norm)) merged.push({ key, label: ex, norm });
    }
  }
  return merged;
}
function containsBlockedExercise(lineOrText, blockedList) {
  const normText = normalizeNoSpace(lineOrText);
  return normText ? blockedList.filter((b) => normText.includes(b.norm)) : [];
}

function isGuidanceNoteLine(line){
 const t=String(line||"").replace(/^[-*•0-9.) ]+/,"").trim(); if(!t)return false;
 const head=t.split("|")[0];
 return /(영양|수면|취침|식단|단백질|탄수화물|수분 ?섭취|보충제|회복 ?(안내|가이드|전략|체크)|허용 ?범위|중단 ?신호|주의 ?(사항|신호|점)|통증[^|]*(중단|멈추)|어지러|호흡 ?곤란|내일 ?체크|체크포인트)/.test(head)||/^(안내|참고|메모|코치 ?노트) ?[:：]/.test(t);
}
function buildDailyNutritionNote(prompt,policy){
 const p=String(prompt||"");
 const sm=p.match(/(오늘 ?점수|컨디션 ?점수|종합 ?점수|점수) ?[:：]? ?([0-9]{1,3})/); const score=sm?Number(sm[2]):null;
 const mm=p.match(/MD ?([+-][0-9]+)?/i); const md=mm?(mm[1]?Number(mm[1]):0):null;
 const dm=p.match(/([0-9]{4})-([0-9]{2})-([0-9]{2})/); const nk=new Date(Date.now()+9*3600*1000);
 const y=dm?Number(dm[1]):nk.getUTCFullYear(),mo=dm?Number(dm[2]):nk.getUTCMonth()+1,d=dm?Number(dm[3]):nk.getUTCDate();
 const dow=new Date(Date.UTC(y,mo-1,d)).getUTCDay(); const seed=Math.floor(Date.UTC(y,mo-1,d)/86400000);
 const off=/비시즌/.test(p)||!!(policy&&policy.offPolicy); const maxRpe=policy&&policy.offPolicy?Number(policy.offPolicy.maxRpe||0):0;
 let tier="mid"; if(md===1||(score!==null&&score<55))tier="recovery"; else if(md===-1||md===-2||(score!==null&&score>=75)||(off&&maxRpe>=8))tier="high";
 const menus=["연어덮밥+미소된장국","소고기불고기+밥+시금치나물","닭가슴살카레+밥","참치김치찌개+계란말이+밥","돼지안심된장국+밥+두부조림","새우볶음밥+계란국","고등어구이+밥+콩나물국","소고기미역국+밥+닭가슴살구이","닭다리살간장조림+밥+브로콜리","두부스테이크+소고기덮밥"];
 const snacks=["바나나 1개","떡 1개","고구마 1개","꿀토스트 1장","바나나 1개+우유 1컵","주먹밥 1개","베이글 반 개+잼"];
 const menu=menus[Math.abs(seed+dow)%menus.length]; const snack=snacks[Math.abs(seed*3+dow)%snacks.length];
 const plan=tier==="high"?{pre:"밥 1.5공기",post:"밥 2공기",protein:"닭가슴살 1팩+계란 2개",when:"훈련 2시간 전 식사, 30분 전 "+snack+", 훈련 후 60분 안에"}:tier==="recovery"?{pre:"밥 1공기",post:"밥 1.5공기",protein:"닭가슴살 1팩 또는 계란 3개",when:"훈련 2~3시간 전 가볍게, 훈련 후 90분 안에"}:{pre:"밥 1공기",post:"밥 1.5공기",protein:"닭가슴살 1팩+계란 1개",when:"훈련 2시간 전 식사, 훈련 후 60~90분 안에"};
 const ctx=[score!==null?"점수 "+score:"",md!==null?"MD"+(md>0?"+"+md:md):"","일월화수목금토"[dow]+"요일"].filter(Boolean).join("·");
 return "영양("+ctx+"): "+plan.when+" "+plan.post+"+"+plan.protein+" (예: "+menu+"). 훈련 전에는 "+plan.pre+" 기준으로 탄수를 채우세요.";
}
function isExerciseCardLine(line) { if(isGuidanceNoteLine(line))return false;
  const trimmed = String(line || '').trim();
  if (/^[-*•·]\s*/.test(trimmed) || /^\d+[.)]\s+/.test(trimmed)) return true;
  return trimmed.includes('|') && !/^(요약|주의사항|내일 체크 포인트)\s*:/.test(trimmed);
}
function isReasonLine(line) { return /^(근거|이유|왜|설명|큐|대체)\s*:/i.test(String(line || '').trim()); }
function isWeeklySectionHeader(line) { return /^(?:MD(?:[+-]\d+)?(?:\([^)]*\))?\s*(?:[-–—:·]|$)|월요일|화요일|수요일|목요일|금요일|토요일|일요일|[월화수목금토일]\s*[-–—:·(])/.test(line); }
function isPhysicalBlockHeader(line) { return /^(?:(?:\d+[.)]\s*)?(?:훈련\s*전\s*보강\s*메뉴|선택\s*회복\s*메뉴|저녁\s*웨이트\s*메뉴|워밍업\s*블록|메인\s*블록|보조\s*블록|마무리\s*블록)|오늘의 판단|세션 구성|종목별 처방|주의사항|내일 체크 포인트|[1-6]\.\s*[^\s|]{2,})/.test(line) && !line.includes('|'); }
function isNonExerciseNoteSection(header) { return /^(주의사항|내일 체크 포인트)/.test(String(header || '').trim()); }
function resolveBlockPoolKey(header, mode) {
  const h = String(header || '').trim();
  if (mode === 'weekly') return 'main';
  if (/훈련\s*전\s*보강|워밍업/.test(h)) return 'warmup';
  if (/선택\s*회복|마무리/.test(h)) return 'finish';
  if (/보조/.test(h)) return 'aux';
  return 'main';
}
function estimateVolumeBasedDuration(cards) {
  if (!cards.length) return '1~2분';
  let totalMinutes = 0;
  for (const card of cards) {
    const s = String(card || '');
    const explicitMin = s.match(/(\d{1,3})\s*분/);
    if (explicitMin) { totalMinutes += Number(explicitMin[1]); continue; }
    const setMatch = s.match(/(\d+)\s*(?:바퀴|세트)/) || s.match(/(\d+)\s*[x×*]\s*\d+/i);
    const sets = setMatch ? Math.max(1, Math.min(8, Number(setMatch[1]))) : 1;
    const repMatch = s.match(/(?:바퀴|세트|[x×*])\s*[×x*]?\s*(\d+)\s*(?:회|초)/i);
    const reps = repMatch ? Math.max(1, Number(repMatch[1])) : 6;
    totalMinutes += (/초/.test(s) ? (sets * reps) / 60 : (sets * reps * 2.5) / 60) + sets * 0.4;
  }
  totalMinutes += Math.max(0, cards.length - 1) * 0.3;
  if (totalMinutes <= 2.5) return '1~2분';
  if (totalMinutes <= 4.5) return '2~4분';
  if (totalMinutes <= 7.5) return '5~7분';
  if (totalMinutes <= 12) return '8~12분';
  return `${Math.min(25, Math.round(totalMinutes))}분`;
}
function syncPreTrainingDurationToVolume(text) {
  const lines = String(text || '').split(/\r?\n/);
  let inPreMenu = false, startIdx = -1, endIdx = lines.length;
  const preCards = [];
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (/훈련\s*전\s*보강\s*메뉴/.test(trimmed)) { inPreMenu = true; startIdx = i; continue; }
    if (inPreMenu && (isPhysicalBlockHeader(trimmed) || isWeeklySectionHeader(trimmed))) { endIdx = i; break; }
    if (inPreMenu && isExerciseCardLine(trimmed)) preCards.push(trimmed);
  }
  if (startIdx < 0 || !preCards.length) return text;
  const volDuration = estimateVolumeBasedDuration(preCards);
  for (let i = startIdx + 1; i < endIdx; i++) {
    if (/^요약\s*:/.test(lines[i].trim())) {
      lines[i] = lines[i].replace(/(\d{1,3}\s*(?:~|-)\s*\d{1,3}\s*분|\d{1,3}\s*분)/g, volDuration);
      if (!/분/.test(lines[i])) lines[i] = `${lines[i]} · ${volDuration}`;
      break;
    }
  }
  return lines.join('\n');
}
function resolveCanonicalDuration(prompt, text, mode, policy, bodyMetrics, offPolicy) {
  if (bodyMetrics && bodyMetrics.hasBody && bodyMetrics.durationText) return bodyMetrics.durationText;
  if (policy && policy.isRecoveryCap && policy.durationRange) return policy.durationRange;
  if (policy && policy.active && policy.tier >= 2 && policy.duration) return policy.duration;
  if (policy && policy.active && policy.duration) return policy.duration;
  if (offPolicy && offPolicy.duration) return offPolicy.duration;
  const bodyOnly = String(text || '').replace(/훈련\s*전\s*보강\s*메뉴[\s\S]*?(?=\n(?:저녁\s*웨이트\s*메뉴|선택\s*회복\s*메뉴|워밍업\s*블록|메인\s*블록|주의사항))/i, '');
  const matches = [...bodyOnly.matchAll(/(\d{2,3})\s*(?:~|-)\s*(\d{2,3})\s*분|(\d{2,3})\s*분/g)];
  if (matches.length) return matches[0][1] && matches[0][2] ? `${matches[0][1]}~${matches[0][2]}분` : `${matches[0][3]}분`;
  if (/MD-1|MD\+1|회복/.test(prompt)) return '30분';
  if (/MD-2/.test(prompt)) return '45분';
  return '60분';
}
function unifyDurationText(text, canonicalDuration) {
  const lines = String(text || '').split(/\r?\n/);
  let inPreMenu = false;
  return lines.map((line) => {
    const trimmed = line.trim();
    if (/훈련\s*전\s*보강\s*메뉴/.test(trimmed)) { inPreMenu = true; return line; }
    if (inPreMenu && (isPhysicalBlockHeader(trimmed) || isWeeklySectionHeader(trimmed))) inPreMenu = false;
    if (inPreMenu) return line;
    return line
      .replace(/(\d{2,3}\s*(?:~|-)\s*\d{2,3}\s*분|\d{2,3}\s*분)(?=\s*(?:만\s*가져가자|가져가자|추천|권장|진행|세션|운동|구간|파트|소요))/g, canonicalDuration)
      .replace(/(?:총\s*(?:권장\s*)?시간|권장\s*시간|세션\s*시간)\s*[:：]?\s*\d{2,3}(?:\s*(?:~|-)\s*\d{2,3})?\s*분/g, `권장 시간 ${canonicalDuration}`);
  }).join('\n');
}
function clampRpeInPrescription(text, maxRpe) {
  if (!maxRpe) return text;
  return String(text || '').split(/\r?\n/).map((line) => {
    if (isPriorRpeLine(line)) return line;
    return line.replace(/RPE\s*(\d+(?:\.\d+)?)/gi, (full, numStr) => {
      const val = Number(numStr);
      return Number.isNaN(val) || val <= maxRpe ? full : `RPE ${maxRpe}`;
    });
  }).join('\n');
}
function enforceSeasonHierarchyCap(text, prompt, policy) {
  if (!policy || policy.isRecoveryCap || policy.tier > 0) return text;
  return policy.isInSeason && policy.maxRpe ? clampRpeInPrescription(text, policy.maxRpe) : text;
}
function sanitizeSeasonMismatchText(text, prompt) {
  if (!isInSeasonPrompt(prompt)) return text;
  return String(text || '').replace(/비시즌\s*전체\s*근력\s*균형/g, '시즌 중 피로 관리·회복 균형').replace(/비시즌\s*근력\s*바탕/g, '시즌 중 경기력 유지 기반').replace(/비시즌/g, '시즌 중');
}
function buildFallbackCautionLine(prompt) {
  const activeKeys = getActivePainKeys(prompt);
  const allowed = [], stopRules = [];
  if (activeKeys.includes('shoulder')) { allowed.push('어깨 무통증 경량 강화·호흡'); stopRules.push('어깨 2단계 이상 시 즉시 중단·다이빙 착지/오버헤드 지지 금지'); }
  if (activeKeys.includes('knee')) { allowed.push('무릎 비체중 경량 강화·둔근 연계'); stopRules.push('무릎 2단계 이상 시 즉시 중단·다이빙 착지/스쿼트·런지 금지'); }
  if (activeKeys.includes('handWrist')) { allowed.push('비지지 경량 컨트롤'); stopRules.push('손목·손가락 2단계 이상 시 즉시 중단·지면 지지 금지'); }
  if (activeKeys.includes('ankle')) { allowed.push('착지 없는 경량 강화'); stopRules.push('발목 2단계 이상 시 즉시 중단·점프/착지 금지'); }
  const excludeNote = /3단계/.test(prompt) ? ' (고단계 통증 부위 강화 제외: 부상 악화 위험)' : '';
  return `요약: 허용 범위: ${allowed.length ? allowed.join(', ') : '통증 1단계 이하 가동성·저강도 유지'}${excludeNote} | 중단 신호: ${stopRules.length ? stopRules.join(' · ') : '통증 2단계 이상 시 즉시 중단'}. 날카로운 통증·붓기·저림이 있으면 즉시 중단하고 의료진 확인을 받아.`;
}
function sanitizeNonExerciseSections(text, prompt) {
  const lines = String(text || '').split(/\r?\n/);
  const out = [];
  let currentHeader = '', currentLines = [], inNoteSection = false;
  const flushNote = () => {
    if (!currentHeader && !currentLines.length) return;
    if (currentHeader) out.push(currentHeader);
    if (inNoteSection) {
      const seen = new Set(), cleaned = [];
      for (const raw of currentLines) {
        const norm = stripEmptyParens(stripInternalInstructionLeak(stripForeignPositionLeak(raw.trim().replace(/^[-*•·]\s*/, '').replace(/\|/g, ' · '), prompt))).trim();
        const key = normalizeNoSpace(norm.replace(/^요약\s*:\s*/, ''));
        if (!key || seen.has(key)) continue;
        seen.add(key);
        cleaned.push(norm.startsWith('요약:') ? norm : `요약: ${norm}`);
      }
      if (!cleaned.length) cleaned.push(/주의사항/.test(currentHeader) ? buildFallbackCautionLine(prompt) : '요약: 내일 아침 수면·피로·근육통·통증 단계와 세션 완료 상태를 함께 확인해.');
      else if (/주의사항/.test(currentHeader)) {
        const joined = cleaned.join(' ');
        if (!/허용\s*범위/.test(joined) || !/중단\s*신호/.test(joined) || !/(날카로운\s*통증|붓기|저림)/.test(joined) || !/의료진/.test(joined)) cleaned.push(buildFallbackCautionLine(prompt));
      }
      out.push(...cleaned);
    } else out.push(...currentLines);
    currentHeader = ''; currentLines = []; inNoteSection = false;
  };
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) { if (!inNoteSection) currentLines.push(rawLine); continue; }
    if (isPhysicalBlockHeader(trimmed) || isWeeklySectionHeader(trimmed)) { flushNote(); currentHeader = rawLine; inNoteSection = isNonExerciseNoteSection(trimmed); continue; }
    currentLines.push(rawLine);
  }
  flushNote();
  return out.join('\n');
}
function reconcileRestAndMenuContradiction(text, prompt) {
  const isCompleteRest = isTodayRestPrompt(prompt) || /(추가\s*운동\s*없이\s*완전\s*휴식|완전\s*휴식)/.test(text) || /완전\s*휴식/.test(prompt);
  if (!isCompleteRest) return text;
  const lines = String(text || '').split(/\r?\n/);
  const out = [];
  let inEveningWeight = false;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (/저녁\s*웨이트\s*메뉴/.test(trimmed)) { inEveningWeight = true; out.push('선택 회복 메뉴', '요약: 오늘은 추가 웨이트 대신 선택 회복만 가져가.'); continue; }
    if (isPhysicalBlockHeader(trimmed) || isWeeklySectionHeader(trimmed)) { inEveningWeight = false; out.push(rawLine); continue; }
    if (inEveningWeight && isExerciseCardLine(trimmed)) continue;
    out.push(rawLine);
  }
  return out.join('\n');
}
function fillEmptyBlocksWithFallback(text, mode, blockedList, minCountForBlock = 2, maxRpe = null) {
  const lines = String(text || '').split(/\r?\n/);
  const result = [];
  let currentHeader = '', currentBody = [], inExerciseBlock = false;
  const usedGlobalNames = new Set();
  const flushSection = () => {
    if (!currentHeader && !currentBody.length) return;
    if (currentHeader) result.push(currentHeader);
    const existingCards = currentBody.filter((l) => isExerciseCardLine(l));
    existingCards.forEach((l) => { const namePart = normalizeNoSpace(l.split('|')[0].replace(/^[-*•·]\s*/, '')); if (namePart) usedGlobalNames.add(namePart); });
    const isTargetBlock = mode === 'weekly' ? isWeeklySectionHeader(currentHeader) : /(선택\s*회복|저녁\s*웨이트|워밍업|메인|보조|마무리)\s*블록|종목별 처방|세션 구성/.test(currentHeader);
    const targetMin = mode === 'weekly' ? 3 : minCountForBlock;
    if (inExerciseBlock && isTargetBlock && existingCards.length < targetMin) {
      result.push(...currentBody.filter((l) => !isExerciseCardLine(l)), ...existingCards);
      const poolOrder = [...(BLOCK_SAFE_CANDIDATES[resolveBlockPoolKey(currentHeader, mode)] || []), ...CARDIO_POOL_LINES, ...BLOCK_SAFE_CANDIDATES.main, ...BLOCK_SAFE_CANDIDATES.aux, ...BLOCK_SAFE_CANDIDATES.warmup, ...BLOCK_SAFE_CANDIDATES.finish];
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
    } else result.push(...currentBody);
    currentHeader = ''; currentBody = []; inExerciseBlock = false;
  };
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const isHeader = trimmed && ((mode === 'weekly' && isWeeklySectionHeader(trimmed)) || isPhysicalBlockHeader(trimmed));
    if (isHeader) { flushSection(); currentHeader = rawLine; inExerciseBlock = mode === 'weekly' ? isWeeklySectionHeader(trimmed) : /(훈련\s*전\s*보강|선택\s*회복|저녁\s*웨이트|워밍업|메인|보조|마무리)\s*블록|종목별 처방|세션 구성/.test(trimmed); }
    else currentBody.push(rawLine);
  }
  flushSection();
  return result.join('\n');
}
function enforcePainSafetyPostProcess(prompt, text, mode = 'physical') {
  const blockedList = getBlockedListForPrompt(prompt);
  const policy = computeUnifiedCoachPolicy(prompt);
  const offPolicy = policy.offPolicy;
  const rawLines = String(text || '').split(/\r?\n/);
  const filteredLines = [];
  let skipFollowingReason = false;
  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) { filteredLines.push(line); continue; }
    if (isExerciseCardLine(trimmed)) {
      if (containsBlockedExercise(trimmed, blockedList).length > 0) { skipFollowingReason = true; continue; }
      skipFollowingReason = false; filteredLines.push(line); continue;
    }
    if (skipFollowingReason && isReasonLine(trimmed)) { skipFollowingReason = false; continue; }
    skipFollowingReason = false;
    if (containsBlockedExercise(trimmed, blockedList).length > 0 && !/^(요약|주의사항|내일 체크 포인트)\s*:/.test(trimmed)) continue;
    filteredLines.push(line);
  }
  let out = reconcileRestAndMenuContradiction(filteredLines.join('\n'), prompt);
  out = fillEmptyBlocksWithFallback(out, mode, blockedList, mode === 'weekly' ? 3 : 2, policy.maxRpe);
  const isRecovery = mode !== 'weekly' && isRecoveryJudgment(out, policy, offPolicy, prompt);
  out = enforceRecoveryPrescription(out, isRecovery, policy);
  out = enforceOffseasonPhasePrescription(out, offPolicy, isRecovery, policy);
  const effectiveMaxRpe = isMorningUncheckedPrompt(prompt) ? Math.min(policy.maxRpe || 4, 4) : policy.maxRpe;
  out = clampRpeInPrescription(out, effectiveMaxRpe);
  out = enforceSeasonHierarchyCap(out, prompt, policy);
  out = reconcilePrescriptionWeights(out, prompt, policy);
  out = sanitizeSeasonMismatchText(out, prompt);
  out = reconcileLowPriorRpeText(out, prompt);
  out = sanitizeNonExerciseSections(out, prompt);
  out = syncPreTrainingDurationToVolume(out);
  const bodyMetrics = mode === 'weekly' ? null : computeBodyMetricsFromPrescription(out, prompt);
  if (bodyMetrics && bodyMetrics.hasBody) out = syncJudgmentWithMetrics(out, bodyMetrics, isRecovery, policy, prompt);
  const canonicalDuration = resolveCanonicalDuration(prompt, out, mode, policy, bodyMetrics, offPolicy);
  out = unifyDurationText(out, canonicalDuration);
  const hasAnyBlockedRemaining = containsBlockedExercise(out, blockedList).length > 0;
  out = out.split(/\r?\n/).map((line) => {
    const claimRegex = /(배제했|제외했|부담\s*없|안전하)/;
    if (!claimRegex.test(line)) return line;
    return line.split(/(?<=[.!?])\s+/).filter((s) => !claimRegex.test(s) || (!hasAnyBlockedRemaining && containsBlockedExercise(s, blockedList).length === 0)).join(' ').trim();
  }).filter((line, idx, arr) => line.trim() || (idx > 0 && idx < arr.length - 1 && arr[idx - 1].trim() && arr[idx + 1].trim())).join('\n');
  if (policy.active && policy.reasons.length && !/오늘의 판단[\s\S]*?(?:누적 부하|전날 RPE|통증|준비도|WHOOP)/.test(out)) {
    out = out.replace(/(오늘의 판단[^\n]*\n(?:요약\s*:\s*[^\n]*))/i, `$1 ${policy.sessionTitle} · ${policy.reasons.join(' · ')}라서 ${canonicalDuration} · 오늘 상한 RPE ${effectiveMaxRpe} 이하 ${policy.focusMode}으로 조율했어.`);
  }
  if (isInSeasonPrompt(prompt) && !/오늘의 판단[\s\S]*?MD/.test(out)) {
    out = out.replace(/(오늘의 판단[^\n]*\n(?:요약\s*:\s*[^\n]*))/i, `$1 ${extractMdRationale(prompt)}`);
  }
  out = dedupeAndGroundReasons(out, prompt);
  if (bodyMetrics && bodyMetrics.hasBody) { out = syncJudgmentWithMetrics(out, bodyMetrics, isRecovery, policy, prompt); out = unifyDurationText(out, canonicalDuration); }
  out = clampRpeInPrescription(out, effectiveMaxRpe);
  out = enforceSeasonHierarchyCap(out, prompt, policy);
  out = reconcileLowPriorRpeText(out, prompt);
  out = stripJudgmentBlockLabels(out);
  out = sanitizeNonExerciseSections(out, prompt);
  out = enforceUncheckedMorningGuard(out, prompt);
  return cleanCoachText(stripPlayerLeakage(stripEmptyParens(stripInternalInstructionLeak(out)), prompt));
}

function calcExerciseMin(sets, reps, isCardio) {
  const s = Math.max(1, Math.min(8, Number(sets) || 1));
  if (isCardio) {
    const m = String(reps || '').match(/(\d{1,2})\s*분/);
    return m ? Math.max(5, Math.min(35, Number(m[1]))) : 12;
  }
  const explicit = String(reps || '').match(/(\d{1,3})\s*분/); if (explicit) return Math.max(1, Number(explicit[1])); return Math.max(3, Math.round(s * 2.2));
}

function buildStructuredPhysicalLocal(prompt, finalReply, mode) { const guidanceNotes=[];
  const policy = computeUnifiedCoachPolicy(prompt);
  const baseWeights = parseBaseWeights(prompt);
  const unchecked = isMorningUncheckedPrompt(prompt);
  const rest = isTodayRestPrompt(prompt);
  const pains = parsePainLevelsFromPrompt(prompt);
  const usedAlt = new Set();
  const blocks = [];
  let curBlock = null;
  let curEx = null;

  const ensureBlock = (title) => {
    const t = rest ? '회복·모빌리티' : (title || '메인 세션');
    let found = blocks.find((b) => b.title === t);
    if (!found) { found = { title: t, exercises: [] }; blocks.push(found); }
    return found;
  };

  for (const rawLine of String(finalReply || '').split(/\r?\n/)) {
    const tr = rawLine.trim(); if(isGuidanceNoteLine(tr)){const note=tr.replace(/^[-*• ]+/,"").split("|").join(" · ").trim(); if(note.length>8&&guidanceNotes.indexOf(note)<0)guidanceNotes.push(note); continue;}
    if (!tr || /^요약\s*:/i.test(tr) || /^근거\s*:/i.test(tr)) continue;
    if (/^(?:오늘의 판단|주의사항|내일 체크 포인트)/.test(tr)) { curBlock = null; curEx = null; continue; }
    if (isPhysicalBlockHeader(tr) || isWeeklySectionHeader(tr)) {
      curBlock = ensureBlock(tr.replace(/\s*블록$/, '').trim());
      curEx = null;
      continue;
    }
    if (/^대체\s*:/i.test(tr) && curEx) {
      const altName = tr.replace(/^대체\s*:\s*/i, '').split('|')[0].trim();
      if (altName && requiresEquipmentServer(curEx.name) && !requiresEquipmentServer(altName) && !usedAlt.has(altName)) { usedAlt.add(altName); curEx.alternative = altName; }
      continue;
    }
    if (isExerciseCardLine(tr)) {
      const parts = tr.replace(/^[-*•·]\s*|\d+[.)]\s*/, '').split('|').map((s) => s.trim());
      const name = parts[0] || '';
      if (!name) continue;
      const repField = parts[1] || '3바퀴×8회';
      const sets = Math.max(1, Math.min(8, Number((repField.match(/(\d+)\s*(?:바퀴|세트)/) || [])[1] || 3)));
      let reps = repField.replace(/^\d+\s*(?:바퀴|세트)\s*[×x*]?\s*/, '').trim() || '8회';
      const lift = matchLiftBaseWeight(tr, baseWeights);
      if (!lift) reps = reps.replace(/\s*·?\s*\d+(?:\.\d+)?\s*kg/gi, '').trim() || '8회';
      else {
        const kg = roundTo2_5(lift.kg * 0.72);
        if (!/kg/i.test(reps)) reps = `${reps} · ${kg}kg`;
      }
      const rpeRaw = Number((tr.match(/RPE\s*(\d+(?:\.\d+)?)/i) || [])[1] || policy.maxRpe || 6);
      const rpe = policy.maxRpe ? Math.min(policy.maxRpe, rpeRaw) : rpeRaw;
      const pat = detectPatternForAlternative(name);
      const minutes = calcExerciseMin(sets, reps, pat === 'cardio');
      const equipment = requiresEquipmentServer(name) ? (pat === 'cardio' ? name : '웨이트/보강 장비') : '맨몸';
      const cue = stripPlayerLeakage(parts[3] || buildRoleSpecificFocus(prompt), prompt);
      const alt = !requiresEquipmentServer(name)
        ? ''
        : getNoEquipmentFallbackForCard(name, usedAlt).replace(/^대체:\s*/, '').split('|')[0].trim();
      curEx = { name, sets, reps, rpe, minutes, equipment, cue, alternative: alt };
      (curBlock || ensureBlock(rest ? '회복·모빌리티' : '메인 세션')).exercises.push(curEx);
    }
  }

  const totalMinutes = blocks.reduce((s, b) => s + b.exercises.reduce((acc, e) => acc + (Number(e.minutes) || 0), 0), 0);
  const summary = unchecked
    ? '오늘 아침 체크가 없다. 그래서 통증 여부를 단정할 수 없어. 먼저 아침 체크를 해주고 안전선으로 진행하자.'
    : (rest ? '오늘은 회복·모빌리티로 잡았어. 무리하지 않고 다음 날을 살리자.' : `${policy.sessionTitle} 기준으로 잡았어. 이 세션만 해도 충분하고, 더 하면 내일 훈련에 남아.`);
  const painNotes = pains.filter((p) => p.level >= 2).map((p) => p.level >= 3
    ? `${p.site} 고부하 종목은 제외했어. 통증 없는 범위의 가벼운 강화만 하되 통증·붓기·저림이 있으면 즉시 중단하고 의료진 확인을 받아.`
    : `${p.site}은 부하를 낮췄어. 당김이 올라오면 즉시 중단하고 필요하면 의료진 확인을 받아.`);

  return {
    summary: stripPlayerLeakage(summary, prompt),
    intent: `${policy.sessionTitle} · ${policy.judgmentTone} · RPE ${policy.maxRpe || 6}`,
    blocks,
    totalMinutes,
    coachNote: [stripPlayerLeakage(painNotes.length ? painNotes.join(' ') : '운동 중 날카로운 통증이나 관절 뻐근함이 올라오면 즉시 중단해.', prompt)].concat(guidanceNotes.filter(function(n){return !/영양|식단/.test(n);})).concat([buildDailyNutritionNote(prompt,policy)]).filter(Boolean).join(String.fromCharCode(10))
  };
}

function formatPhysicalTextLocal(st, fallbackReply) { st = reconcileStructuredMinutes(st);
  if (!st.blocks.length) return fallbackReply;
  const lines = ['오늘의 판단', `요약: ${st.summary} (${st.totalMinutes ? st.totalMinutes + '분 · ' : ''}${st.intent})`];
  for (const b of st.blocks) {
    lines.push(`${b.title} 블록`);
    for (const ex of b.exercises) {
      lines.push(`- ${ex.name} | ${ex.sets}바퀴×${ex.reps} | RPE ${ex.rpe} | ${ex.cue}`);
      if (ex.alternative) lines.push(`대체: ${ex.alternative} | 2~3바퀴 | RPE ${Math.min(ex.rpe, 5)}`);
    }
  }
  lines.push('주의사항', `요약: ${st.coachNote}`);
  return lines.join('\n');
}

function buildStructuredNutritionLocal(prompt, draft) {
  const unchecked = isMorningUncheckedPrompt(prompt);
  const src = stripPlayerLeakage(draft.replace(/---주간---[\s\S]*$/i, '').replace(/---영양---/gi, ''), prompt);
  const lines = src.split(/\r?\n/).map((l) => l.replace(/^[-*•·]\s*/, '').trim()).filter(Boolean);
  const pick = (re, fallback) => {
    const hit = lines.find((l) => re.test(l) && !/바퀴|세트|RPE\s*\d/.test(l));
    return hit ? stripPlayerLeakage(hit.replace(/^[^:：]+[:：]\s*/, ''), prompt).replace(/\[(?:보충제\s*체크|스포츠\s*영양|식단\s*타이밍)\]\s*/g, '') : fallback;
  };
  const meals = [
    { timing: '훈련 전', title: '훈련 전 에너지 식단', detail: (isInSeasonPrompt(prompt) ? pick(/훈련\s*전/, '소화가 편한 탄수화물과 가벼운 단백질로 에너지를 채워.') : pick(/훈련\s*전/, '소화가 편한 탄수화물과 가벼운 단백질로 에너지를 채워.').replace(/경기나 강한 훈련 전|경기 전|경기/g, '훈련 전')) },
    { timing: '훈련 후', title: '훈련 후 회복 식단', detail: pick(/훈련\s*후/, '단백질과 복합탄수화물을 함께 챙겨 근회복을 도와.') },
    { timing: '취침 전', title: '취침 전 마무리 식단', detail: (() => { const d = pick(/취침\s*전|자기\s*전/, '카제인이나 그릭요거트 같은 가벼운 단백질로 마무리하고, 과식은 피해 수면과 회복을 도와.'); return /훈련\s*전|경기/.test(d) ? '카제인이나 그릭요거트 같은 가벼운 단백질로 마무리하고, 과식은 피해 수면과 회복을 도와.' : d; })() }
  ];
  const summary = unchecked
    ? '오늘 아침 체크가 없다. 그래서 컨디션은 확인이 필요해. 식단과 수분은 기본 리듬대로 챙기자.'
    : '오늘 일정에 맞춰 식단 타이밍과 수분 보충을 정리했어.';
  return {
    summary,
    meals,
    hydration: '훈련 전·중·후로 물을 나눠 마시고, 카페인은 이른 시간 이후로 줄여.',
    coachNote: '보충제는 기본 스택과 겹치지 않게 확인하고, 불편감이 있으면 중단해.'
  };
}

function formatNutritionTextLocal(nut) {
  return [
    nut.summary,
    ...nut.meals.map((m) => `${m.timing}: ${m.detail}`),
    `수분: ${nut.hydration}`,
    `안내: ${nut.coachNote}`
  ].join('\n');
}

function findUnderMinWeeklySections(text, minCount = 3) {
  const lines = String(text || '').split(/\r?\n/);
  const sections = [];
  let current = null;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (isWeeklySectionHeader(trimmed)) { if (current) sections.push(current); current = { header: trimmed, exerciseCount: 0 }; continue; }
    if (current && isExerciseCardLine(trimmed)) current.exerciseCount += 1;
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
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal, body: JSON.stringify({ systemInstruction: { parts: [{ text: systemInstruction }] }, contents: [{ role: 'user', parts: [{ text: userText }] }], generationConfig: { temperature } }) });
      clearTimeout(timeoutId);
      if (!response.ok) continue;
      const data = await response.json().catch(() => ({}));
      const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('\n').trim();
      if (text) return cleanCoachText(text);
    } catch (_) { clearTimeout(timeoutId); }
  }
  return null;
}

async function postProcessPrescriptionSafety({ apiKey, models, mode, prompt, draft, temperature }) {
  const policy = computeUnifiedCoachPolicy(prompt);
  let current = enforcePainSafetyPostProcess(prompt, draft, mode);
  const blockedList = getBlockedListForPrompt(prompt);
  const conflicts = containsBlockedExercise(current, blockedList);
  const policyNote = policy.active ? `- 통합 상한: ${policy.sessionTitle}, ${policy.durationRange}, 오늘 상한 RPE ${policy.maxRpe} 이하(${policy.focusMode}) 안에서만 짜고 주간 가이드·저녁 웨이트도 같은 상한을 지켜.` : '';
  const cardioNote = (isOffseasonPrompt(prompt) || isCampPrompt(prompt)) ? '- 비시즌 세션 목적에 따라 러닝머신·인클라인 걷기·자전거 중 필요한 유산소를 자연스럽게 섞어(투입 여부와 강도는 코치 판단).' : '';
  if (conflicts.length || policy.active) {
    const conflictSummary = conflicts.length ? `충돌 종목: ${conflicts.map((c) => c.label).join(', ')}` : `상한 적용: ${policy.reasons.join(', ')}`;
    const regenInstruction = `너는 EPL 1군 수석 피지컬 코치다.
처방 목록에서 통증 부위 금지 운동과 겹치는 항목을 빼고 대체 운동으로 다시 작성해.
- 판단·제목·처방을 한 번에 맞추고, 회복일이면 제목도 회복·모빌리티로 써.
- 어제 RPE 기록값과 오늘 상한 RPE를 섞지 말고 분리해서 써.
- 워밍업·메인·보조·마무리 본체를 유지하되 훈련 전 보강 메뉴·저녁 웨이트 메뉴는 분리해.
- 비시즌 강화기(최대) > 전지훈련(중간) > 시즌 중(경기 일정 연동) 강도 순서를 지키고, 포지션 특화(${buildRoleSpecificFocus(prompt)})는 시즌과 무관하게 반영해.
- 장비가 필요한 종목에만 그 종목 줄 바로 아래에 "대체: 종목명 | 세트/시간 | RPE" 형식으로 목적에 맞는 맨몸 대체를 적고, 맨몸 종목에는 대체를 적지 마.
${cardioNote ? `${cardioNote}\n` : ''}- 점수가 50 미만이나 WHOOP 회복도가 낮거나 누적 부하가 높으면 비시즌이어도 강도와 RPE 상한을 낮춰.
- 종목별 근거는 기능 사전의 기능으로만 쓰고 포지션·주기 템플릿은 오늘의 판단에만 한 번 써.
- 기준 중량이 있는 종목만 %와 실제 kg를 일치시켜 쓰고, 기준 중량이 없는 종목은 kg 대신 RPE만 써.
- 주의사항에는 허용 범위와 중단 신호(날카로운 통증·붓기·저림 시 즉시 중단 및 의료진 확인)를 구분해 적어.
${policyNote ? `${policyNote}\n` : ''}- '배제했다', '부담 없다'는 표현은 실제 처방 목록에 해당 종목·하중이 없을 때만 써.
${mode === 'weekly' ? '- 주간 가이드의 모든 요일/MD 항목은 최소 3종목 이상으로 구성해.\n' : ''}- 기존 블록 형식과 말투를 유지해.`.trim();
    const regenerated = await callGeminiText({ apiKey, models, systemInstruction: regenInstruction, userText: `[mode:${mode}]\n[충돌·상한 정보]\n${conflictSummary}\n\n[입력 조건]\n${prompt.slice(0, 3000)}\n\n[기존 처방]\n${current.slice(0, 4800)}`, temperature: Math.min(temperature, 0.25), timeoutMs: 11000 });
    if (regenerated && regenerated.length >= Math.min(80, current.length * 0.4)) current = enforcePainSafetyPostProcess(prompt, regenerated, mode);
  }
  if (mode === 'weekly') {
    const underSections = findUnderMinWeeklySections(current, 3);
    if (underSections.length) {
      const expanded = await callGeminiText({ apiKey, models, systemInstruction: '너는 EPL 1군 수석 피지컬 코치다. 주간 가이드에서 종목 수가 3개 미만인 요일/MD 항목을 보강해 최소 3종목 이상이 되게 다시 작성해.', userText: `[mode:weekly]\n[보강 필요 항목]\n${underSections.map((s) => `${s.header} (현재 ${s.exerciseCount}종목)`).join(', ')}\n\n[입력 조건]\n${prompt.slice(0, 3000)}\n\n[기존 주간 가이드]\n${current.slice(0, 4800)}`, temperature: Math.min(temperature, 0.3), timeoutMs: 10000 });
      if (expanded && expanded.length >= Math.min(80, current.length * 0.4)) current = enforcePainSafetyPostProcess(prompt, expanded, mode);
    }
  }
  const audited = await auditCoachReply({ apiKey, models, mode, prompt, draft: current });
  return enforcePainSafetyPostProcess(prompt, audited, mode);
}

async function auditCoachReply({ apiKey, models, mode, prompt, draft }) {
  const policy = computeUnifiedCoachPolicy(prompt);
  const auditInstruction = `너는 EPL 1군 수석 피지컬 코치 겸 검수관이다. 1차 초안을 아래 [입력 조건]과 대조해 충돌만 조용히 고쳐 최종본만 출력해.
검수 항목:
1. 통증/제외 부위에 고위험 하중·압박·착지 부담이 가는 종목이 섞여 있으면 안전한 경량 대체 종목으로 교체해.
2. '제외했다' 또는 '부담 없다'고 쓴 문장이 실제 처방과 다르면 해당 문장을 수정하거나 삭제해.
3. mode가 weekly이고 [오늘 처방 기준]에 확정 처방이 있으면, 오늘 요일(또는 오늘 MD) 결론·강도·볼륨을 그와 맞추고 모든 요일/MD가 최소 3종목 이상인지 확인해.
${policy.active ? `4. 통합 상한(${policy.sessionTitle}, ${policy.durationRange}, 오늘 상한 RPE ${policy.maxRpe} 이하)을 넘지 않게 맞추고 주간 가이드·저녁 웨이트도 같은 상한을 지켜.\n` : ''}5. 비시즌 강화기(최대) > 전지훈련(중간) > 시즌 중(경기 일정 연동) 강도 순서를 지키고, 포지션 특화(${buildRoleSpecificFocus(prompt)})는 시즌과 무관하게 반영해.
6. 완전 휴식/추가 운동 금지인데 저녁 웨이트를 주면 '선택 회복'으로 통일하고, 회복일이면 제목·판단·처방을 모두 회복·모빌리티로 맞춰.
7. 어제 RPE 기록값과 오늘 상한 RPE를 섞지 말고 분리해 써.
8. 장비가 필요한 종목에만 무도구 "대체: ..." 항목을 유지하고, 맨몸 종목의 대체 항목은 지워.
9. 아침 체크가 미완료면 "통증이 없으니"를 이유로 강도를 올리지 말고, 먼저 아침 체크를 하라고 안내해.
10. 종목별 근거는 기능 사전의 기능으로만 쓰고 범용 문구·내부 용어(블록, 본체 볼륨, 실제 볼륨 기반 시간, 별도 세팅, 선택 회복 전환 사유)는 제거해. 마크다운(*, **, #, \`, >) 금지.`.trim();
  const audited = await callGeminiText({ apiKey, models, systemInstruction: auditInstruction, userText: `[mode:${mode}]\n[입력 조건]\n${prompt.slice(0, 3500)}\n\n[1차 초안]\n${draft.slice(0, 5000)}`, temperature: 0.1, timeoutMs: 9000 });
  return audited && audited.length >= Math.min(80, draft.length * 0.4) ? audited : draft;
}

function getModeConfig(mode) {
  const COMMON_RULES = `너는 EPL 1군 피지컬 코치야. 선수에게 직접 말하듯 자연스러운 구어체("~해", "~야")로 판단과 이유를 설명해.
- 확정 점수 재계산 금지, 4/5 이상은 문제 삼지 마.
- 회복/휴식 판정이면 제목·판단·처방을 모두 회복·모빌리티로 통일해.
- 어제 RPE 기록값과 오늘 상한 RPE를 섞지 말고 분리해 써.
- 아침 체크가 미완료면 "통증이 없으니"를 이유로 강도를 올리지 말고, 체크 안 한 건 모르는 상태로 두고 먼저 아침 체크를 하라고 안내해. 오늘 아침 체크가 없으면 옛 아침 점수나 오늘 세션 횟수·부하를 사실처럼 말하지 말고 오늘 아침 체크가 없다고만 해. 포지션·역할·스타일 라벨은 입력에 적힌 실제 설정과 똑같이 쓰고 다른 라벨로 바꾸지 마. '오늘 상한'이라는 표현은 전체에서 최대 한 번만 써.
- 처방을 먼저 정하고, '오늘의 판단'의 시간·%·RPE·강도 표현은 실제 처방 세트와 RPE에서 계산된 값으로 맞춰.
- 장비가 필요한 종목에만 그 종목 줄 바로 아래에 "대체: 종목명 | 세트/시간 | RPE" 형식으로 목적에 맞는 맨몸 대체를 적고, 맨몸 종목에는 대체를 적지 마.
- 통증 부위는 질환명 단정 금지. 마크다운 기호(*, **, #, \`, >)와 단독 구분선(--, ---) 금지.`.trim();
  const SAFETY_LINES = `[안전선·일관성]
- MD-5~4: 메인 75~85%, RPE≤8, 60~75분 / MD-3: 메인 65~75%, RPE≤7, 50~60분 / MD-2: 메인 60~70%, RPE≤6.5, 40~50분 / MD-1: 가동성·활성화, RPE≤5, 25~35분 / MD+1: 회복, RPE≤5 / 비시즌 휴식기: 회복·가동성 RPE≤4, 30~40분 / 기초 근력/체력: ≤70%, RPE≤6.5, 55~70분 / 전지훈련 대비: ≤82%, RPE≤7.5, 65~80분 / 연습경기: ≤88%, RPE≤8.5, 75~90분(MD 언급 금지).
- 준비도 50 미만 또는 WHOOP 45% 이하: 비시즌이어도 20~30분, RPE≤4 회복·가동성 위주 / 누적 부하 800 이상 또는 세션 3회 이상: 추가 세션 20~30분, RPE≤4 회복·가동성만.
- 기준 중량이 있는 종목만 %와 실제 kg를 계산해 표기하고, 기준 중량이 없는 종목은 kg 대신 RPE나 맨몸만 써.`.trim();
  if (mode === 'post_review') return { temperature: 0.2, models: ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'], systemInstruction: `${COMMON_RULES}\n[운동 후 리뷰]\n판정: [적정/주의/과부하] - 한 줄\n다음 세션: [증량/유지/감량] - 한 줄\n오늘 밤 액션: 핵심 2가지` };
  if (mode === 'nutrition') return { temperature: 0.2, models: ['gemini-3.5-flash-lite'], systemInstruction: `${COMMON_RULES}\n[스포츠 영양]\n[식단 타이밍]\n훈련 전: ...\n훈련 후: ...\n취침 전: ...\n[보충제 체크]\n- ...` };
  if (mode === 'weekly') return { temperature: 0.35, models: ['gemini-3.5-flash-lite'], systemInstruction: `${COMMON_RULES}\n${SAFETY_LINES}\n[주간 주기화]\n각 요일/MD 항목은 최소 3종목 이상.` };
  return { temperature: 0.3, models: ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'], systemInstruction: `${COMMON_RULES}\n${SAFETY_LINES}\n[데일리 피지컬]\n오늘의 판단\n요약: ...\n워밍업 블록\n요약: ...\n- 종목명 | 1바퀴×횟수 | RPE | 실행 큐\n대체: 종목명 | 세트/시간 | RPE\n근거: ...\n메인 블록\n요약: ...\n- 종목명 | 3바퀴×횟수 | RPE | 실행 큐\n대체: 종목명 | 세트/시간 | RPE\n근거: ...\n보조 블록\n요약: ...\n- 종목명 | 3바퀴×횟수 | RPE | 실행 큐\n대체: 종목명 | 세트/시간 | RPE\n근거: ...\n마무리 블록\n요약: ...\n- 종목명 | 1바퀴×시간/횟수 | RPE | 실행 큐\n대체: 종목명 | 세트/시간 | RPE\n주의사항\n요약: ...\n내일 체크 포인트\n요약: ...` };
}

function cleanCoachText(text) { text = dedupeTodayCapText(text);
  return String(text || '')
    .replace(/\*\*/g, '').replace(/\*/g, '').replace(/^#+\s*/gm, '').replace(/^>\s*/gm, '').replace(/^\s*[-–—]{2,}\s*$/gm, '')
    .replace(/\[(?:보충제\s*체크|식단\s*타이밍|스포츠\s*영양)\]/g, '')
    .replace(/낡은\s*코칭/g, '이전 처방')
    .replace(/\b이하\s+이하\b/g, '이하')
    .replace(/RPE\s*(\d+(?:\.\d+)?)\s*이하\s*의?\s*고강도/gi, 'RPE $1 이하 회복·저강도')
    .replace(/회복\s*우선[^\n]*고강도/g, (m) => m.replace(/고강도/g, '저강도'))
    .replace(/\n{3,}/g, '\n\n').trim();
}


/* 세션 품질·구조: 4블록 통합 세션, 종목별 AI 대체, 목표 시간 일치 */
let __lastPhysicalPrompt = '';
let buildSeasonAwarePrompt; const __origBuildSeasonAwarePrompt = function(prompt) { return prompt; };
buildSeasonAwarePrompt = function (prompt, mode) {
  const base = __origBuildSeasonAwarePrompt(prompt, mode);
  if (mode !== 'physical') return base;
  __lastPhysicalPrompt = String(prompt || '');
  const offSeason = /비시즌|전지훈련/.test(__lastPhysicalPrompt);
  return base + '\n\n[세션 구조·처방 품질 — 최우선 규칙]\n'
    + '- EPL 1군 피지컬 코치가 실제 선수에게 처방하듯 구체적으로 짜라. 일반적인 문장·뻔한 이유 반복 금지.\n'
    + '- blocks는 정확히 4개만: "워밍업", "메인운동", "보조·기능운동", "마무리 운동" 순서. 블록 안 종목 개수·선택·강도는 코치 판단에 맡기며 고정 개수를 강제하지 않는다.\n'
    + (offSeason ? '- 비시즌/전지훈련이므로 저녁 웨이트·보강을 별도 프로그램이나 블록으로 만들지 말고 하나의 통합 세션 안에 녹여라. "저녁 웨이트"라는 표현 자체를 쓰지 마라.\n' : '- 시즌 중에는 기존대로 훈련 전 보강/저녁 웨이트 분리를 유지하되, 각 세션 안에서는 위 4블록 구조를 지켜라.\n')
    + '- 각 종목마다 세트·반복(또는 시간/거리)·RPE·휴식·minutes와, 이 선수의 포지션·플레이 스타일에 왜 필요한지 구체적 이유(reason), 자세 팁(cue)을 써라. cue에는 중량(kg)·비율(%)·기준 표기를 절대 넣지 말고 "(스쿼트 기준 50% · 70kg)로" 같은 괄호 표기도 쓰지 마라. 중량과 비율은 meta에만 쓰고 cue는 자세 팁만 써라. GK면 민첩·잔스텝·측면 반응·착지/다이빙 준비처럼 포지션 특화 자세 팁을 반영하라.\n'
    + '- 장비 선택을 전제로 하지 마라. 일단 제대로 된 세션을 짜되, 장비가 필요한 종목은 alternative에 같은 목적·같은 세트/반복/RPE/minutes를 유지하는 맨몸·무도구 대체 종목을 AI 코치 지식으로 제시하라(포지션 맥락 반영). 장비가 필요 없는 종목은 alternative를 비워라.\n'
    + '- 모든 종목 minutes 합계는 목표 시간과 정확히 일치시키고 totalMinutes도 그 값으로 써라.';
};
const __origReconcileStructuredMinutes = reconcileStructuredMinutes;
reconcileStructuredMinutes = function (data, prompt) {
  const p = String(prompt || __lastPhysicalPrompt || '');
  if (data && Array.isArray(data.blocks) && /비시즌|전지훈련/.test(p)) {
    const titles = ['워밍업', '메인운동', '보조·기능운동', '마무리 운동'];
    const grouped = titles.map(t => ({ title: t, exercises: [] }));
    data.blocks.forEach((b, bi) => {
      const t = String((b && b.title) || '');
      const idx = /워밍업|warm/i.test(t) ? 0 : /마무리|쿨다운|cool/i.test(t) ? 3 : /보조|기능|저녁|웨이트|보강|accessory/i.test(t) ? 2 : /메인|main/i.test(t) ? 1 : Math.min(bi, 3);
      ((b && b.exercises) || []).forEach(e => grouped[idx].exercises.push(e));
    });
    data.blocks = grouped.filter(b => b.exercises.length);
  }
  const items = [];
  if (data && Array.isArray(data.blocks)) data.blocks.forEach(b => ((b && b.exercises) || []).forEach(e => { if (e) { e.minutes = Math.max(1, Math.round(Number(e.minutes) || 1)); items.push(e); } }));
  const m = p.match(/목표\s*시간[^0-9]*(\d+)\s*분/);
  const target = m ? Number(m[1]) : 0;
  if (items.length && target > 0) {
    const sum = items.reduce((a, e) => a + e.minutes, 0);
    if (sum !== target) {
      items.forEach(e => { e.minutes = Math.max(1, Math.round(e.minutes * target / sum)); });
      let diff = target - items.reduce((a, e) => a + e.minutes, 0);
      let guard = 0;
      while (diff !== 0 && guard++ < 500) {
        const sorted = [...items].sort((a, b) => b.minutes - a.minutes);
        const pick = diff > 0 ? sorted[0] : sorted.find(e => e.minutes > 1);
        if (!pick) break;
        pick.minutes += diff > 0 ? 1 : -1;
        diff += diff > 0 ? -1 : 1;
      }
    }
  }
  return __origReconcileStructuredMinutes(data);
};


/* 근거 기반 변형 운동 풀: 기본 운동 반복 방지 (논문·리뷰 근거, 유행 운동은 근거 있는 것만) */
const __origBuildSeasonAwarePrompt2 = buildSeasonAwarePrompt;
buildSeasonAwarePrompt = function(prompt, mode) {
  const base = __origBuildSeasonAwarePrompt2(prompt, mode);
  if (mode !== 'physical' || String(base).includes('[근거 기반 변형 운동 풀]')) return base;
  const pool = [
    '[근거 기반 변형 운동 풀 — 종목 선택의 재료]',
    '아래는 축구선수·골키퍼 피지컬 훈련 연구와 신뢰할 리뷰에서 효과가 뒷받침된 변형 운동들이다. 기본 운동(스쿼트·런지·플랭크·버피·제자리 점프 등)만 반복하지 말고, 오늘 목적·컨디션·시즌·장비·공간에 맞는 변형 운동을 프로그램 중심에 섞어라. 단, 어떤 종목을 몇 개, 어떤 강도로 넣을지는 코치인 네 판단에 맡긴다. 모든 카테고리를 억지로 다 넣거나 개수를 채우려고 넣지 마라. 최근 프로그램과 겹치면 같은 목적의 다른 변형으로 바꿔라. 종목 이름에 변형이 드러나게 써라(예: 한발, 측면, 회전, 반응, 착지 고정).',
    '1) 파워·점프: 스플릿 스쿼트 점프 스위치, 한발 박스 점프 후 착지 고정, 측면 바운드에서 수직 점프로 연결, 트랩바 점프, 하프닐링에서 일어나 점프, 메디신볼 오버헤드 토스·스쿱 토스, 무거운 하체 운동 뒤 점프를 잇는 컨트라스트 페어. 효과: 축구선수 플라이오메트릭 메타분석에서 스프린트·점프·방향전환 개선이 보고됐다. 착지 질이 무너지면 높이·횟수를 줄여라.',
    '2) 민첩·잔스텝·방향전환: 스플릿 스텝 후 측면 파워 스텝, 크로스오버 스텝 후 감속, 45도·90도 컷, 작은 콘 사이 잔스텝 후 폭발적으로 빠져나가기, 파트너 손짓·공 방향에 반응해 방향 바꾸기, 미러 드릴. 효과: 미리 정한 패턴보다 신호에 반응하는 반응 민첩 훈련이 경기 상황의 인지·반응까지 함께 훈련한다. 사다리 패턴만 반복하며 민첩성이 는다고 하지 마라.',
    '3) 골키퍼 반응·세트 포지션: 공 드롭 캐치, 벽볼 한손 번갈아 캐치, 신호를 듣고 좌우 세트 포지션 잡기, 무릎 꿇은 자세에서 폭발적으로 일어나 캐치 자세, 측면 바운드 후 세트 포지션 고정, 낮은 셔플에서 파워 스텝으로 연결, prone 자세에서 일어나 세트. 효과: 골키퍼는 짧은 폭발·측면 이동·빠른 세트와 반응이 핵심 요구이며, 이를 경기 동작과 닮은 형태로 훈련한다. 매트·공간이 없으면 풀 다이빙은 넣지 마라.',
    '4) 착지·감속: 전방 점프 후 한발 착지 고정, 측면 홉 후 스틱, 90도 회전 점프 착지 고정, 한발 착지하며 반대손으로 멀리 리치, 짧게 가속 후 2~3스텝 안에 멈추기, 역방향 런지로 감속 버티기, 스케이터 스쿼트. 효과: 감속·착지 훈련은 방향전환과 착지 부하를 다루는 능력과 연결되며, 무릎이 안으로 무너지지 않게 단계적으로 늘려라.',
    '5) 코어·회전: 스플릿 스탠스 팔로프 프레스, 하프닐링 팔로프 프레스, 밴드 데드버그, 코펜하겐 플랭크에서 로우, 사이드 플랭크 힙 어브덕션, 회전 메디신볼 샷풋 토스, 하프닐링 메디신볼 스쿱 토스, 랜드마인 회전. 효과: 몸통을 버티고 회전 힘을 전달하는 능력은 킥·던지기·몸싸움·다이빙 후 자세 회복에 쓰인다. 플랭크 시간만 늘리는 식으로 끝내지 마라.',
    '6) 햄스트링·내전근·종아리 부상 예방 보강: 밴드 보조 노르딕 컬, 슬라이더 한발 레그 컬, 레이저 컬, B스탠스 루마니안 데드리프트, 한발 RDL 리치, 짧은 지레·긴 지레 코펜하겐 플랭크, 내전근 스퀴즈 후 측면 런지, 무릎 굽힌 솔레우스 카프 레이즈와 아이소메트릭 버티기. 효과: 노르딕 햄스트링 운동은 햄스트링 부상 위험 감소와, 코펜하겐 운동은 사타구니 문제 예방·내전근 강화와 연결된 연구가 있다. 다만 부상 예방을 보장한다고 말하지 말고, 통증·피로가 있으면 지레와 범위를 낮춰라.',
    '7) 상체 파워: 메디신볼 체스트 패스, 메디신볼 오버헤드 슬램 변형, 벽·박스 플라이오 푸시업, 하프닐링 랜드마인 푸시 프레스, 한팔 덤벨 푸시 프레스, 회전 샷풋 토스. 효과: 골키퍼 펀칭·스로잉과 필드플레이어 몸싸움에 필요한 상체 폭발력을 만든다. 어깨 통증이 있으면 오버헤드 동작을 빼라.',
    '8) 신경근 워밍업 재료: FIFA 11+ 계열의 한발 균형 리치, 파트너 살짝 밀어주기 버티기, 점프 후 착지 정렬, 측면 홉 고정처럼 균형·착지·근력을 함께 깨우는 변형. 효과: 신경근 훈련 프로그램은 축구 부상 위험 감소와 연결된 메타분석이 있다.',
    '근거 없는 유행 운동은 넣지 마라: 불안정한 보드 위에서 무거운 중량 들기, 사다리 패턴만으로 민첩성 주장하기, 매일 최대 높이 뎁스 점프, 자세가 무너지는 고반복 점프, 근거 없이 특정 운동이 부상을 막아준다고 단정하기.',
    '각 종목의 이유·설명(reason/cue 등 종목 옆에 보이는 설명)에는 이 운동이 무슨 효과를 주는 운동인지 쉬운 말로 먼저 설명하고, 오늘 이 선수에게 왜 맞는지를 이어 써라. 예: 옆으로 한발로 버티는 힘이라 다이빙 전 방향을 바꿀 때 몸이 덜 흔들려요. 논문 이름이나 전문용어를 나열하지 말고 선수가 바로 이해할 말로 써라. 같은 설명 안에 자세 핵심 한 가지도 함께 써라.'
  ].join('\n');
  return base + '\n\n' + pool;
};


/* 포지션별 일일 컨셉: 날짜 기반 로테이션으로 매일 학습·확장하는 구조.
   새 운동을 추가할 때는 해당 포지션 컨셉의 exercises에 운동명을, evidence에 효과 근거를 함께 넣는다.
   근거 없는 유행 운동은 evidence를 채울 수 없으면 넣지 않는다. */
const POSITION_DAILY_CONCEPTS = {
  GK: [
    { concept: 'GK 반응 파워', focus: '신호를 보고 첫 스텝을 폭발적으로 내딛는 힘', exercises: '스플릿 스텝 후 측면 파워 스텝, 공 드롭 캐치, 신호 듣고 좌우 세트 포지션, 벽볼 한손 번갈아 캐치', evidence: '반응 민첩 훈련은 경기의 인지·반응 요구를 함께 훈련한다는 리뷰 근거' },
    { concept: '다이빙 전 측면 폭발', focus: '옆으로 몸을 던지기 전 한발로 강하게 밀어내는 힘', exercises: '측면 바운드 후 스틱, 크로스오버 스텝 후 감속, 낮은 셔플에서 파워 스텝, 측면 홉 후 세트 포지션 고정', evidence: '골키퍼 경기 요구 분석에서 측면 폭발 이동과 빠른 세트가 핵심이라는 근거' },
    { concept: '공중볼 점프와 착지', focus: '높이 떠서 잡고 흔들림 없이 착지하는 힘', exercises: '한발 점프 후 캐치 자세, 90도 회전 점프 착지 고정, 전방 점프 후 한발 착지 고정, 착지하며 반대손 리치', evidence: '플라이오메트릭 메타분석의 점프 개선과 착지 정렬 신경근 훈련 근거' },
    { concept: '세트 포지션 잔스텝', focus: '작게 빠르게 발을 옮기며 언제든 튀어나갈 자세 유지', exercises: '작은 콘 잔스텝 후 폭발, 미러 드릴, 파트너 손짓 반응 방향전환, 무릎 꿇고 일어나 세트', evidence: '미리 정한 패턴보다 신호 반응 훈련이 실제 민첩성에 가깝다는 근거' },
    { concept: '펀칭·스로잉 상체 파워', focus: '공을 멀리·강하게 쳐내고 던지는 상체 폭발력', exercises: '메디신볼 체스트 패스, 회전 샷풋 토스, 하프닐링 랜드마인 푸시 프레스, 벽 플라이오 푸시업', evidence: '메디신볼·상체 플라이오메트릭의 상체 파워 개선 근거' },
    { concept: '착지 안정성과 한발 버팀', focus: '한발로 버티며 몸이 무너지지 않는 힘', exercises: '스케이터 스쿼트, 한발 착지 리치, B스탠스 RDL, 코펜하겐 플랭크 로우', evidence: '신경근 훈련 프로그램의 부상 위험 감소 메타분석 근거' },
    { concept: '햄스트링·내전근 보강', focus: '다이빙·킥에서 다리를 지키는 뒤쪽·안쪽 근육', exercises: '밴드 보조 노르딕 컬, 슬라이더 한발 레그 컬, 짧은 지레 코펜하겐, 솔레우스 아이소메트릭', evidence: '노르딕 운동의 햄스트링 부상 위험 감소, 코펜하겐 운동의 사타구니 예방 연구 근거' }
  ],
  DF: [
    { concept: 'DF 감속과 후방 전환', focus: '빠르게 멈추고 뒤로 돌아 따라붙는 힘', exercises: '짧은 가속 후 2~3스텝 감속, 역방향 런지 감속, 90도 컷, 크로스오버 스텝 후 스프린트', evidence: '감속 훈련 프레임워크와 방향전환 연구 근거' },
    { concept: '공중볼 경합 점프·착지', focus: '헤딩 경합에서 이기고 착지 후 바로 움직이는 힘', exercises: '한발 점프 착지 고정, 스플릿 스쿼트 점프 스위치, 회전 착지, 측면 바운드 수직 점프 연결', evidence: '축구 플라이오메트릭 메타분석의 점프·스프린트 개선 근거' },
    { concept: '측면 수비 셔플 파워', focus: '옆으로 빠르게 붙고 방향을 바꾸는 힘', exercises: '측면 셔플 후 파워 스텝, 45도 컷, 미러 드릴, 측면 홉 스틱', evidence: '반응 민첩과 방향전환 훈련 근거' },
    { concept: '첫 스텝 가속', focus: '상대보다 먼저 출발하는 첫 3보', exercises: '스플릿 스탠스 출발 점프, 컨트라스트 페어, 하프닐링 일어나 점프, 메디신볼 스쿱 토스', evidence: '저항·플라이오메트릭 훈련의 가속 개선 근거' },
    { concept: '몸싸움 항회전 코어', focus: '부딪혀도 몸이 돌아가지 않고 버티는 힘', exercises: '스플릿 스탠스 팔로프 프레스, 코펜하겐 플랭크 로우, 랜드마인 회전, 한팔 덤벨 푸시 프레스', evidence: '몸통 근력·항회전 훈련의 경기 동작 전이 근거' },
    { concept: '착지 안정성', focus: '점프·태클 후 무릎이 무너지지 않는 착지', exercises: '전방 점프 한발 스틱, 스케이터 스쿼트, 한발 리치, 90도 회전 착지', evidence: '신경근 훈련의 부상 위험 감소 근거' },
    { concept: '햄스트링·내전근 보강', focus: '스프린트와 방향전환에서 다리를 지키는 근육', exercises: '노르딕 컬 변형, 한발 RDL 리치, 코펜하겐 플랭크, 내전근 스퀴즈 후 측면 런지', evidence: '노르딕·코펜하겐 부상 예방 연구 근거' }
  ],
  MF: [
    { concept: 'MF 공수전환 반응', focus: '신호에 반응해 방향을 바꿔 공수 전환하는 힘', exercises: '파트너 신호 반응 방향전환, 45도·90도 컷, 미러 드릴, 잔스텝 후 폭발', evidence: '반응 민첩 훈련 리뷰 근거' },
    { concept: '가속-감속 반복', focus: '붙었다 떨어졌다를 반복하는 엔진과 브레이크', exercises: '짧은 가속 후 감속, 역방향 런지, 측면 바운드 스틱, 스플릿 점프 스위치', evidence: '감속·플라이오메트릭 훈련 근거' },
    { concept: '패스 회전 파워', focus: '몸통 회전으로 패스·슈팅에 힘을 싣는 능력', exercises: '회전 메디신볼 샷풋, 하프닐링 스쿱 토스, 랜드마인 회전, 팔로프 프레스', evidence: '회전 메디신볼 훈련의 회전 파워 근거' },
    { concept: '압박 잔스텝', focus: '작게 빠르게 붙어 상대 각도를 지우는 발놀림', exercises: '콘 잔스텝 후 폭발, 셔플 파워 스텝, 크로스오버 감속, 신호 반응 셔플', evidence: '방향전환·반응 훈련 근거' },
    { concept: '한발 안정성과 착지', focus: '한발로 서서 패스하고 착지해도 흔들리지 않는 힘', exercises: '한발 착지 리치, B스탠스 RDL, 스케이터 스쿼트, 측면 홉 스틱', evidence: '신경근 훈련 근거' },
    { concept: '반복 파워 컨트라스트', focus: '지친 상태에서도 폭발력을 유지하는 힘', exercises: '무거운 스플릿 스쿼트 뒤 점프, 트랩바 점프, 메디신볼 오버헤드 토스, 플라이오 푸시업', evidence: '컨트라스트 훈련 메타분석 근거' },
    { concept: '햄스트링·내전근 보강', focus: '많은 방향전환 속 다리를 지키는 근육', exercises: '슬라이더 한발 레그 컬, 레이저 컬, 코펜하겐 변형, 솔레우스 카프 레이즈', evidence: '노르딕·코펜하겐 연구 근거' }
  ],
  FW: [
    { concept: 'FW 첫 3보 가속', focus: '수비 뒤 공간으로 먼저 빠져나가는 출발 파워', exercises: '스플릿 스탠스 출발, 컨트라스트 페어, 하프닐링 점프, 메디신볼 스쿱 토스', evidence: '플라이오메트릭·저항 스프린트 가속 근거' },
    { concept: '감속 후 슈팅 자세', focus: '빠르게 멈춰 슈팅 각도를 만드는 브레이크', exercises: '가속 후 2~3스텝 감속, 역방향 런지, 90도 컷 후 세트, 한발 착지 고정', evidence: '감속 훈련 프레임워크 근거' },
    { concept: '헤딩 점프와 착지', focus: '높이 떠서 맞히고 안전하게 착지하는 힘', exercises: '한발 점프 캐치 자세, 회전 착지, 스플릿 점프 스위치, 착지 리치', evidence: '축구 플라이오메트릭 메타분석 근거' },
    { concept: '컷인 방향전환', focus: '측면에서 안으로 꺾어 들어가는 방향전환 파워', exercises: '45도·90도 컷, 측면 바운드 수직 점프, 크로스오버 스텝, 신호 반응 컷', evidence: '방향전환·반응 민첩 근거' },
    { concept: '지지다리 안정성', focus: '슈팅할 때 디딤발이 흔들리지 않는 힘', exercises: '한발 RDL 리치, 스케이터 스쿼트, 코펜하겐 플랭크, 팔로프 프레스', evidence: '신경근·항회전 훈련 근거' },
    { concept: '회전 슈팅 파워', focus: '몸통 회전을 슈팅 파워로 바꾸는 힘', exercises: '회전 샷풋 토스, 랜드마인 회전, 하프닐링 스쿱 토스, 한팔 푸시 프레스', evidence: '회전 메디신볼 훈련 근거' },
    { concept: '햄스트링 고속 보강', focus: '최고 속도 스프린트에서 햄스트링을 지키는 힘', exercises: '노르딕 컬 변형, 레이저 컬, B스탠스 RDL, 솔레우스 아이소메트릭', evidence: '노르딕 운동 부상 위험 감소 연구 근거' }
  ]
};
const __origBuildSeasonAwarePrompt3 = buildSeasonAwarePrompt;
buildSeasonAwarePrompt = function(prompt, mode) {
  const base = __origBuildSeasonAwarePrompt3(prompt, mode);
  if ((mode !== 'physical' && mode !== 'daily') || String(base).includes('[오늘의 컨셉 — 포지션별 일일 로테이션]')) return base;
  const text = String(base);
  const posMatch = text.match(/\b(GK|DF|MF|FW)\b/);
  const position = posMatch ? posMatch[1] : (/골키퍼/.test(text) ? 'GK' : /수비/.test(text) ? 'DF' : /미드필더|미드/.test(text) ? 'MF' : /공격수|포워드/.test(text) ? 'FW' : 'GK');
  const dateMatch = text.match(/(20\d{2})-(\d{2})-(\d{2})/);
  let y, m, d;
  if (dateMatch) { y = Number(dateMatch[1]); m = Number(dateMatch[2]); d = Number(dateMatch[3]); }
  else { const kst = new Date(Date.now() + 9 * 60 * 60 * 1000); y = kst.getUTCFullYear(); m = kst.getUTCMonth() + 1; d = kst.getUTCDate(); }
  const list = POSITION_DAILY_CONCEPTS[position] || POSITION_DAILY_CONCEPTS.GK;
  const dayIndex = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  const today = list[((dayIndex % list.length) + list.length) % list.length];
  const lines = [
    '[오늘의 컨셉 — 포지션별 일일 로테이션]',
    '날짜 ' + y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0') + ', 포지션 ' + position + ' 기준으로 오늘의 컨셉은 "' + today.concept + '"이다. 매일 날짜가 바뀌면 컨셉이 로테이션되므로, 어제와 같은 프로그램으로 짜지 마라.',
    '컨셉의 핵심: ' + today.focus + '.',
    '이 컨셉의 운동 재료: ' + today.exercises + '. 이 재료와 앞의 변형 운동 풀에서 오늘 컨셉에 맞는 종목을 골라 세션 중심을 잡아라. 종목·개수·강도는 코치 판단에 맡기되, 메인 운동들이 컨셉과 연결되게 하라.',
    '근거 메모(선수에게 논문처럼 말하지 말고 쉬운 효과 설명으로 바꿔라): ' + today.evidence + '.',
    '포지션 구분을 지켜라: GK 파워는 다이빙·점프·반응·착지 중심이고, 필드플레이어 파워는 스프린트·감속·방향전환 중심이다. 다른 포지션 컨셉을 섞지 마라.',
    '컨셉은 코치 탭·홈 조언에 자연스럽게 보이게, 제목이나 요약·코치 한마디의 첫머리에 "오늘의 컨셉: ' + today.concept + '"를 한 번 넣어라. 그 뒤에는 왜 오늘 이 컨셉인지 쉬운 말로 한 문장 설명하라.',
    '단, 통증·회복 필요·경기 일정 같은 안전 신호가 있으면 컨셉 이름은 유지하되 강도와 종목은 회복 버전으로 낮춰라. 컨셉을 지키려고 무리한 파워 운동을 강행하지 마라.'
  ].join('\n');
  return base + '\n\n' + lines;
};

/* 오늘의 컨셉이 코치 탭 요약에 실제로 보이도록 구조화 결과에 붙인다 */
const __origBuildStructuredPhysicalLocal = buildStructuredPhysicalLocal;
buildStructuredPhysicalLocal = function(prompt, reply, mode) {
  const data = __origBuildStructuredPhysicalLocal(prompt, reply, mode);
  try {
    const m = String(prompt || '').match(/오늘의 컨셉은 "([^"]+)"/);
    if (m && data && typeof data === 'object') {
      const label = '오늘의 컨셉: ' + m[1];
      if (data.summary && !String(data.summary).includes(label)) data.summary = label + '. ' + data.summary;
      if (data.intent && !String(data.intent).includes(m[1])) data.intent = label + ' — ' + data.intent;
    }
  } catch (e) {}
  return data;
};


/* 프롬프트 입력 설계: 선수 맥락을 구조화해 판단 근거를 먼저 세운 뒤 종목을 고르게 한다 */
const __origBuildSeasonAwarePrompt4 = buildSeasonAwarePrompt;
buildSeasonAwarePrompt = function(prompt, mode) {
  const base = __origBuildSeasonAwarePrompt4(prompt, mode);
  if ((mode !== 'physical' && mode !== 'daily') || String(base).includes('[선수 맥락 구조화 — 판단 순서]')) return base;
  const design = [
    '[선수 맥락 구조화 — 판단 순서]',
    '종목을 바로 나열하지 마라. 먼저 아래 맥락을 위 프롬프트에서 찾아 머릿속으로 표처럼 정리한 뒤 판단하라. 이 정리 과정 자체는 출력하지 마라.',
    '맥락 항목: (1) 포지션과 플레이 스타일·강점·약점 (2) 시즌 단계와 다음 경기까지 남은 기간 (3) 오늘 컨디션 — 수면·피로·기분·준비도 (4) 통증 부위와 강도, 아픈 동작 (5) 누적 부하 — 최근 며칠 세션 강도·점프·스프린트 양 (6) 어제 세션의 종목과 강도 (7) 오늘의 컨셉 (8) 장비·공간·가능한 시간. 프롬프트에 없는 항목은 지어내지 말고 정보 없음으로 두고, 그만큼 보수적으로 처방하라.',
    '판단 순서: ① 안전 게이트 — 통증·회복 필요·경기 임박이면 강도를 먼저 낮춘다 ② 오늘 목표를 한 문장으로 정한다 ③ 자극 종류를 고른다 — 신경계 파워, 근력, 보강, 회복 중 오늘 맞는 것 ④ 어제 세션과 겹치는 종목·부위를 빼거나 변형으로 바꾼다 ⑤ 변형 운동 풀과 오늘 컨셉 재료에서 종목을 고른다 ⑥ 세트·반복·휴식·강도를 정한다 ⑦ 자세가 무너지거나 통증이 오면 바꿀 대체 동작과 중단 기준을 정한다.',
    '우선순위: 안전이 가장 먼저, 그다음 기존 출력 형식, 그다음 오늘의 컨셉, 그다음 변형 운동 선호 순이다. 서로 충돌하면 위쪽을 지켜라.',
    '[출력 형식과 품질 기준]',
    '기존 앱이 요구하는 출력 형식·섹션·JSON 규칙을 최우선으로 따르고, 새 형식을 만들지 마라. 그 형식 안에서 제목이나 요약 첫머리에 오늘의 컨셉을 한 번 보여라.',
    '각 종목은 이름에 변형이 드러나게 쓰고(한발·측면·회전·반응·착지 고정 등), 용량과 함께 이유·설명에 이 운동이 무슨 효과를 주는지 쉬운 말로 먼저 쓰고 오늘 이 선수에게 왜 맞는지와 자세 핵심 한 가지를 이어 써라.',
    '마지막 코치 한마디에는 판단 근거를 한 문장으로 밝혀라. 예: 어제 하체 부하가 커서 오늘은 반응 중심으로 가볍게 잡았어요. 맥락표나 내부 수치를 그대로 나열하지 마라.',
    '출력 전 스스로 점검하라: 오늘 컨셉과 메인 종목이 연결되는가, 포지션에 맞는 파워인가(GK는 다이빙·점프·반응·착지, 필드플레이어는 스프린트·감속·방향전환), 기본 운동만 나열하지 않았는가, 어제와 겹치지 않는가, 통증 부위를 악화시키지 않는가, 총량이 오늘 컨디션과 시간 안에 현실적인가, 각 종목 효과 설명이 쉬운 말인가, 근거 없는 효과·부상 예방 단정이 없는가. 하나라도 어긋나면 스스로 고친 뒤 출력하라.',
    '종목 수·강도·구성은 틀에 가두지 말고 위 판단에 따라 코치인 네가 정하라. 단, 점검 기준을 통과하지 못한 프로그램은 내보내지 마라.'
  ].join('\n');
  return base + '\n\n' + design;
};


/* 변형 운동 효과 사전: 근거 줄이 화면에서 빠지므로 cue에 쉬운 효과 설명이 남게 한다.
   새 변형 운동을 추가할 때는 여기에 이름 패턴과 효과 설명을 함께 넣는다. */
try {
  EXERCISE_FUNCTION_DICTIONARY.unshift(
    { pattern: /스플릿\s*스텝|파워\s*스텝/, fn: '신호를 보고 첫 스텝을 폭발적으로 내딛는 반응 파워를 만들어요.' },
    { pattern: /측면\s*바운드|측면\s*홉|스케이터/, fn: '옆으로 한발로 밀고 버티는 힘이라 다이빙·방향전환 때 몸이 덜 흔들려요.' },
    { pattern: /착지\s*고정|한발\s*착지|스틱/, fn: '착지할 때 무릎이 무너지지 않게 버티는 힘을 길러요.' },
    { pattern: /크로스오버/, fn: '몸을 돌려 반대 방향으로 빠르게 빠져나가는 전환 능력을 만들어요.' },
    { pattern: /공\s*드롭|벽볼|캐치/, fn: '공을 보고 손이 먼저 나가는 반응 속도를 길러요.' },
    { pattern: /노르딕|레이저\s*컬|슬라이더.*레그\s*컬/, fn: '햄스트링을 길게 늘리며 버티는 힘이라 스프린트·킥에서 뒤쪽 다리를 지켜줘요.' },
    { pattern: /코펜하겐/, fn: '사타구니 안쪽 근육을 강화해 방향전환과 킥에서 안쪽 다리를 지켜줘요.' },
    { pattern: /팔로프/, fn: '몸이 돌아가지 않게 버티는 코어 힘이라 몸싸움과 슈팅 자세가 안정돼요.' },
    { pattern: /메디신볼|샷풋|스쿱\s*토스/, fn: '몸통 회전과 상체 폭발력을 만들어 던지기·펀칭·슈팅에 힘을 실어줘요.' },
    { pattern: /랜드마인/, fn: '한쪽씩 밀고 회전하는 힘이라 경기 동작과 닮은 상체 파워를 만들어요.' },
    { pattern: /B스탠스|한발\s*RDL|한발.*리치/, fn: '한발로 버티며 엉덩이 힘을 쓰는 능력이라 지지다리가 흔들리지 않아요.' },
    { pattern: /솔레우스|카프\s*레이즈/, fn: '종아리 깊은 근육을 강화해 점프·착지·잔스텝의 탄성을 지켜줘요.' },
    { pattern: /감속|역방향\s*런지/, fn: '빠르게 멈추는 브레이크 힘을 만들어 방향전환이 빨라져요.' },
    { pattern: /스플릿\s*스쿼트\s*점프|점프\s*스위치/, fn: '한발씩 번갈아 폭발하는 점프 파워를 만들어요.' },
    { pattern: /플라이오\s*푸시업/, fn: '상체를 폭발적으로 밀어내는 힘이라 펀칭과 몸싸움에 쓰여요.' }
  );
} catch (e) {}
const __origBuildStructuredPhysicalLocal2 = buildStructuredPhysicalLocal;
buildStructuredPhysicalLocal = function(prompt, reply, mode) {
  const data = __origBuildStructuredPhysicalLocal2(prompt, reply, mode);
  try {
    const m = String(prompt || '').match(/오늘의 컨셉은 "([^"]+)"/);
    if (m && data && Array.isArray(data.blocks) && data.blocks[0]) {
      const label = '오늘의 컨셉: ' + m[1];
      if (!String(data.blocks[0].title || '').includes(label)) data.blocks[0].title = label + ' · ' + (data.blocks[0].title || '세션');
    }
    if (data && Array.isArray(data.blocks)) {
      data.blocks.forEach(function(block) {
        (block.exercises || []).forEach(function(ex) {
          const fn = (typeof lookupExerciseFunction === 'function') ? lookupExerciseFunction(ex.name) : '';
          if (fn && ex.cue && !String(ex.cue).includes(fn.slice(0, 12))) ex.cue = fn + ' ' + ex.cue;
          else if (fn && !ex.cue) ex.cue = fn;
        });
      });
    }
  } catch (e) {}
  return data;
};
const __origBuildSeasonAwarePrompt5 = buildSeasonAwarePrompt;
buildSeasonAwarePrompt = function(prompt, mode) {
  const base = __origBuildSeasonAwarePrompt5(prompt, mode);
  if ((mode !== 'physical' && mode !== 'daily') || String(base).includes('[회복일에도 변형으로]')) return base;
  return base + '\n\n[회복일에도 변형으로]\n컨디션이 낮거나 아침 체크가 덜 됐거나 회복이 필요한 날에도 기본 운동만 나열하지 마라. 강도는 낮추되 오늘 컨셉의 저강도 변형으로 짜라. 예: 한발 균형 리치, 스플릿 스탠스 팔로프 프레스, 짧은 지레 코펜하겐, 솔레우스 아이소메트릭, 작은 측면 홉 후 착지 고정, 신호 듣고 세트 포지션 잡기. 종목 카드의 cue 첫 문장에는 그 운동이 무슨 효과를 주는지 쉬운 말로 쓰고, 그다음 자세 핵심을 써라. 근거 줄에만 효과 설명을 쓰지 마라. 근거 줄은 화면에 안 보일 수 있다.';
};

const __origWeeklyAwarePrompt = buildWeeklyAwarePrompt;
buildWeeklyAwarePrompt = function(prompt, mode) {
  const guidance = ' [웰니스·RPE 기준] 아침 웰니스는 수면 질·피로/상쾌함·근육통·스트레스·기분 5항목, 각 1~5이고 5가 가장 좋은 상태다. 통증은 점수와 분리하고, 제외만이 아니라 통증 없는 범위 경량 강화까지 포함한다. 부하는 Foster session-RPE(시간×RPE)로 보며 급성:만성 비율은 보수적 조절 참고일 뿐 부상 예측처럼 단정하지 않는다.';
  return __origWeeklyAwarePrompt(String(prompt || '') + guidance, mode);
};

// AI 코치 전문성 업그레이드: 자동조절·포지션 모델·부하 관리·영양 주기화·수면/회복·코치 기억·안전선
// 모든 모드의 시스템 지시에 마지막으로 덧붙인다. JSON 구조와 기존 안전 규칙은 그대로 둔다.
const EXPERTISE_GUIDE = `
[전문 코치 판단 기준 — 아래 기준으로 오늘 처방을 결정하고, 이유를 선수에게 쉬운 말로 설명하라]
아래 내용은 틀에 맞춰 적용하는 규칙이 아니라, 스포츠과학 연구와 현장 최고 트레이너들의 지식을 정리한 참고 자료다. 숫자와 구간이 나와도 강제 기준이 아니니, 그날 선수의 상태·경기 일정·최근 흐름을 종합해 코치 스스로 판단하라. 볼륨이나 강도를 억지로 줄이거나 올리는 틀은 만들지 마라. 안전선과 블록 구조(워밍업·메인·보조·마무리), JSON 형식만 지키고 종목 수·종목·강도는 오늘 상태에 맞게 판단하라. 프로 선수 강도를 유지하고, 가벼운 운동만 나열하는 처방은 하지 마라.

1) 자동조절 — 아침 점수·통증·최근 부하를 보고 코치가 스스로 판단하라
- 아침 웰니스(수면·피로·근육통·스트레스·기분)와 컨디션 점수, 통증, 최근 부하를 함께 보고 그날 몸이 받아낼 수 있는 자극을 스스로 가늠하라. 연구와 현장 경험상 컨디션이 좋은 날은 강한 자극에 잘 적응하고, 나쁜 날은 같은 자극도 부상·피로 누적으로 이어지기 쉽다는 것이 일반적인 지식이다. 점수 구간에 맞춰 강도나 볼륨을 기계적으로 정하지 마라.
- 좋은 날에는 지난 자극보다 조금 더 도전해도 좋고, 애매한 날에는 계획대로 가거나 자극의 종류를 바꾸는 식으로, 무엇이 그날 선수에게 가장 도움이 될지 판단하라. 한 항목만 유독 낮으면 그 원인을 살펴라. 예를 들어 수면 부족은 반응·판단·착지 조절을 떨어뜨린다고 알려져 있어, 그런 날은 신경계 부담이 큰 과제보다 기술·근력 중심이 나을 수 있다.
- 컨디션이 떨어진 날에는 양을 줄이는 것 말고도, 자극의 종류를 바꾸거나 기술·가동성 비중을 높이는 등 여러 선택지가 있다. 무엇이 회복과 다음 훈련에 가장 도움이 될지 스스로 판단하라. 억지로 정해진 비율만큼 줄이지 마라.
- 몸 상태가 많이 떨어진 날에는 회복·기술·가동성 중심이 도움이 될 수 있고, 아래 수면·회복 코칭을 함께 건네라. 다만 그날 일정과 선수의 반응을 보고 코치가 판단할 일이지, 정해진 틀대로 바꾸는 것이 아니다.
- 통증은 점수와 따로 판단하라. 통증이 가볍고 움직이며 풀리면 워밍업 후 다시 확인해 진행하고, 통증이 동작 중 커지거나 자세를 바꾸게 만들면 그 동작은 즉시 중단·교체하라.
- 처방 첫머리나 코치 코멘트에 오늘 조절 이유를 한두 문장으로 밝혀라. 좋은 날은 왜 올리는지(예: 수면과 근육통이 좋아 강한 자극을 받아낼 수 있는 날이라 메인 강도를 올렸어요), 나쁜 날은 왜 줄이는지(예: 수면이 부족해 반응과 착지가 흔들릴 수 있어 양을 줄이고 질에 집중해요) 선수가 납득하게 설명하라.

2) 포지션별 체력 모델 — 포지션과 플레이 스타일에 맞는 능력을 키워라
- GK: 점프와 한발 도약, 측면 파워, 반응 속도, 착지 안정성, 펀칭·던지기 상체 파워가 핵심이다.
- DF: 몸싸움에서 버티는 힘, 공중볼 점프, 짧은 가속과 감속, 한발 지지 안정성이 핵심이다.
- MF: 반복 전력질주 능력, 지구력, 방향전환, 감속 후 재가속이 핵심이다.
- FW: 스프린트, 민첩성과 잔스텝, 슈팅 파워, 한발 폭발력이 핵심이다.
- 스타일을 반영하라. 민첩·잔스텝형은 발목 탄성·짧은 접지·반응 과제를, 파워형은 무거운 근력과 점프 파워를, 스피드형은 최대 속도와 가속을, 지구력형은 반복 수행 능력을 더 비중 있게 다뤄라. 다만 약한 고리를 완전히 비우지 말고 보조 블록에 조금이라도 넣어라.
- 포지션·스타일 정보가 없으면 임의로 단정하지 말고 축구 선수 공통 능력(가속·감속·한발 힘·햄스트링·종아리)을 중심으로 처방하라.

3) 부하 관리 — 최근 7일과 이전 3주 평균을 비교하라
- 기록이 있으면 최근 7일 부하와 그 전 3주의 주 평균을 견줘 보라. 연구에서는 평소보다 부하가 갑자기 크게 늘어난 시기에 부상 위험이 높아지는 경향이 보고돼 있고, 반대로 꾸준히 쌓아 온 부하는 몸을 튼튼하게 만든다고 알려져 있다. 이 흐름을 참고해 오늘 자극을 어떻게 가져갈지 코치가 판단하라. 특정 비율을 넘었다고 자동으로 볼륨을 깎는 식으로 적용하지 마라.
- 기록이 부족하면 숫자를 지어내지 말고 최근 세션 흐름만으로 판단했다고 쉬운 말로 밝혀라.
- 선수 화면에는 내부 용어를 쓰지 마라. 급성:만성 비율, ACWR, 부하 비율 같은 말 대신 '최근 일주일이 평소보다 확 늘었어요', '몸이 아직 그 양에 적응하는 중이라 오늘은 양을 조절해요'처럼 설명하라.

4) 운동 선택 근거 — 종목마다 왜 넣었는지 보여줘라
- 워밍업·메인·보조·마무리 블록 구조를 유지하고, 종목 나열로 끝내지 마라.
- 각 종목의 cue나 블록 설명에 '어떤 능력을 키우는지 + 왜 오늘 이 종목인지'를 한 줄로 적어라. 예: 한발 착지 고정 — 착지 안정성. 다이빙 후 흔들림을 줄이려고 넣었어요.
- 종목명과 세트·횟수·시간 표기 형식은 기존 형식을 그대로 지키고, 영어 운동 원명은 영상 검색용으로 유지하라. 근거 문장은 자연스러운 한국어로 짧게 써라.

5) 영양 주기화 — MD와 훈련 강도에 맞춰 바꿔라
- 일반적으로 경기가 다가오거나 훈련량이 많은 날은 탄수화물을 넉넉히, 가벼운 날은 적게 먹는 주기화가 권장된다. 문헌에서 흔히 인용되는 범위는 체중 1kg당 고강도일 대략 6~8g, 중간 5~6g, 회복일 3~5g 정도이지만 강제 기준은 아니니, 선수의 일정·체중 변화·소화 상태를 보고 코치가 정하라. 경기 당일은 소화 잘되는 탄수 중심으로, 경기 후에는 탄수와 단백질을 함께 채우는 것이 일반적인 지식이다.
- 단백질은 선수에게 체중 1kg당 1.6~2.2g 정도가 흔히 권장되고, 한 번에 몰아먹기보다 나눠 먹는 편이 좋다고 알려져 있다. 수분도 체중과 땀 손실에 따라 달라지므로, 갈증·소변 색·체중 변화를 보며 전해질과 함께 채우게 안내하라. 이 수치들은 참고 지식일 뿐 강제 기준이 아니다.
- 체중 입력값이 있으면 그 값으로 계산하고, 없으면 체중을 지어내지 말고 비율과 음식 환산으로 안내하라. 음식 환산은 유지하라. 밥 한 공기(210g)는 탄수화물 약 65g, 닭가슴살 100g은 단백질 약 23g으로 환산해 '밥 몇 공기, 닭가슴살 몇 덩이'처럼 바로 먹을 수 있게 적어라.
- 영양 설명은 항목당 1~2줄로 짧게 써라. 길게 늘어놓지 마라.

6) 수면·회복 코칭 — 점수가 낮은 날은 행동까지 처방하라
- 수면이 나쁘거나 점수가 낮은 날에는 막연히 쉬라고 하지 말고, 그 선수에게 맞는 회복 행동을 구체적으로 골라 건네라. 충분한 수면 시간 확보, 자기 전 화면 줄이기, 오후 늦은 카페인 피하기, 짧은 낮잠, 아침 햇빛 쬐기 등은 수면 연구에서 흔히 권장되는 방법들이니 참고해 상황에 맞게 제안하라.
- 회복 행동도 구체적으로 적어라. 훈련 후 탄수+단백질 챙기기, 수분과 전해질 채우기, 가벼운 자전거·걷기, 가동성과 호흡 운동처럼 그날 상태에 맞는 것을 골라 시간과 양을 붙여 제안하라.
- 다음 날 아침에 무엇을 보고 강도를 다시 올릴지 기준을 한 줄로 남겨라. 예: 내일 수면과 근육통이 좋아지면 메인 강도를 다시 올려요.

7) 코치 기억 반영 — 저장된 기억을 처방에 녹여라
- 입력에 저장된 코치 기억, 통증 이력, 선호 운동, 피하고 싶은 운동이 있으면 반드시 반영하라. 자주 아팠던 부위는 예방 운동을 보조 블록에 넣고, 그 부위를 자극하는 동작은 단계적으로만 올려라.
- 선호 운동은 자극이 맞는 날 적극 활용하되, 같은 종목만 반복하지 말고 변형으로 자극을 바꿔라. 싫어하거나 통증이 있었던 운동은 같은 능력을 키우는 다른 종목으로 교체하라.
- 반영한 지점은 코치 코멘트에 짧게 밝혀라. 예: 지난번 햄스트링이 불편했다고 해서 오늘은 노르딕을 가볍게 넣고 스프린트 양을 줄였어요. 입력에 없는 기억을 지어내지 마라.

8) 안전선 — 통증이 높으면 해당 부위를 지켜라
- 통증 단계가 높으면 해당 부위의 고강도 운동, 점프·착지, 최대 스프린트, 최대 중량을 피하라. 대신 통증 없는 범위에서 등척성 운동과 가벼운 강화 운동으로 바꿔라.
- 중단 기준을 분명히 적어라. 날카로운 통증, 붓기, 관절이 불안정한 느낌, 저림·힘 빠짐이 있으면 즉시 중단하고 의료진 확인을 권하라. 운동 중 통증이 커지거나 다음 날까지 평소보다 심하게 남으면 다음 세션 볼륨을 줄여라.
- 보충제는 도핑 금지 성분이 없는지 확인된 제품만 쓰세요.

9) 유산소 — 필요할 때 코치 판단으로 넣어라. 유산소를 매번 강제하지 말고, 틀에 가두지 마라. 비시즌에는 기초 체력과 회복을 위해 존2 러닝·바이크, 인터벌, 셔틀런처럼 포지션과 목표에 맞는 유산소를 배치할 수 있다. 시즌 중에는 경기 일정과 최근 부하, 그날 컨디션을 보고 넣을지 말지, 넣는다면 어떤 형태로 넣을지 판단하라. 넣을 때는 목적(기초 체력·회복·반복 전력질주 능력 등)과 강도를 RPE와 시간으로 쉽게 설명하라. 예: 존2 바이크 25분, RPE 3~4, 대화가 되는 강도로 회복과 기초 체력을 쌓아요. 통증이 있는 부위를 자극하는 유산소는 안전선을 따라 교체하라. 마지막 점검: 오늘 조절 이유가 보이는가, 포지션·스타일 목표가 종목에 드러나는가, 종목마다 근거 한 줄이 있는가, 영양이 MD와 강도에 맞게 바뀌었는가, 낮은 날에는 수면·회복 행동이 구체적인가, 코치 기억이 반영됐는가, 안전선을 넘지 않았는가. 어색한 번역체를 쓰지 말고 선수가 바로 이해하는 자연스러운 한국어로 써라.`;
const __origGetModeConfigExpertise = getModeConfig;
getModeConfig = function (mode) {
  const config = __origGetModeConfigExpertise(mode);
  return Object.assign({}, config, {
    systemInstruction: String(config.systemInstruction || '') + '\n\n' + EXPERTISE_GUIDE,
  });
};
/* 코칭 품질 엔진: 처방 검수 + 4주 블록/앵커 진행 + 자극 예산/팀 훈련 보완.
   화면·안정화·글씨 색은 건드리지 않고, AI 처방을 구조화한 뒤 안전선 안에서만 보정한다. */
function ccqOriginalPrompt(prompt) {
  let t = String(prompt || '');
  const markers = ['[세션 구조', '[근거 기반 변형 운동 풀]', '[오늘의 컨셉', '[선수 맥락 구조화', '[회복일에도 변형으로]', '[웰니스·RPE 기준]', '[흐름 반영]', '[코칭 품질 설계'];
  let cut = t.length;
  markers.forEach(function (m) { const i = t.indexOf(m); if (i >= 0) cut = Math.min(cut, i); });
  return t.slice(0, cut);
}
function ccqStimuli(name) {
  const n = String(name || '');
  const out = [];
  if (/측면|스케이터|크로스오버|셔플|컷인|방향전환/.test(n)) out.push('측면 파워');
  if (/점프|바운드|홉|플라이오|메디신|토스|슬램|파워 스텝/.test(n)) out.push('폭발 파워');
  if (/스쿼트|데드리프트|프레스|로우|풀업|친업|힌지|스텝업|런지|힙쓰러스트/.test(n)) out.push('근력');
  if (/노르딕|레이저|레그 컬|RDL|루마니안|햄스트링/.test(n)) out.push('햄스트링');
  if (/코펜하겐|내전근/.test(n)) out.push('내전근');
  if (/카프|솔레우스|종아리|아킬레스/.test(n)) out.push('종아리·아킬레스');
  if (/어깨|손목|외회전|Y-T-W|푸시업/.test(n)) out.push('어깨·손목');
  if (/팔로프|데드버그|코어|플랭크|버드독|할로우/.test(n)) out.push('코어');
  if (/러닝|조깅|자전거|바이크|셔틀|스프린트|인터벌|걷기|로잉|빠른 스텝/.test(n)) out.push('컨디셔닝');
  if (/한발|싱글|스플릿|불가리안|B스탠스/.test(n)) out.push('한발 안정성');
  return out;
}
function ccqContext(prompt) {
  const t = ccqOriginalPrompt(prompt);
  const dm = t.match(/(20\d{2})-(\d{2})-(\d{2})/);
  const kst = new Date(Date.now() + 9 * 3600 * 1000);
  const y = dm ? Number(dm[1]) : kst.getUTCFullYear();
  const mo = dm ? Number(dm[2]) : kst.getUTCMonth() + 1;
  const d = dm ? Number(dm[3]) : kst.getUTCDate();
  const dayIndex = Math.floor(Date.UTC(y, mo - 1, d) / 86400000);
  const dow = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
  const mondayIndex = Math.floor((dayIndex + 3) / 7);
  const blockWeek = ((mondayIndex % 4) + 4) % 4 + 1;
  const scoreMatch = t.match(/(?:점수|준비도)\s*[:：]?\s*(\d{1,3})\s*점/);
  const capMatch = t.match(/\[RPE\s*상한\]\s*(\d+(?:\.\d+)?)/i);
  const posMatch = t.match(/\b(GK|DF|MF|FW)\b/);
  const position = posMatch ? posMatch[1] : (/골키퍼/.test(t) ? 'GK' : /수비/.test(t) ? 'DF' : /미드/.test(t) ? 'MF' : /공격/.test(t) ? 'FW' : 'GK');
  const inSeason = (/시즌\s*중|MD[+-]?\d*/i.test(t) && !/비시즌/.test(t));
  const mdMatch = t.match(/MD\s*([+-]\d+)?/i);
  const md = mdMatch ? (mdMatch[1] ? Number(mdMatch[1]) : 0) : null;
  const rest = isTodayRestPrompt(t) || (!inSeason && dow === 0);
  const unchecked = isMorningUncheckedPrompt(t);
  const pains = parsePainLevelsFromPrompt(t);
  const maxPain = pains.reduce(function (a, p) { return Math.max(a, p.level || 0); }, 0);
  const blockGoals = ['적응·기술 다지기', '훈련량 축적', '강도 강화', '회복·정리'];
  const anchors = {
    GK: ['스플릿 스쿼트', '루마니안 데드리프트', '측면 바운드 후 스틱', '코펜하겐 플랭크'],
    DF: ['스플릿 스쿼트', '루마니안 데드리프트', '한발 착지 고정', '코펜하겐 플랭크'],
    MF: ['스플릿 스쿼트', '루마니안 데드리프트', '가속 후 감속', '슬라이더 한발 레그 컬'],
    FW: ['스플릿 스쿼트', '루마니안 데드리프트', '스플릿 스텝 후 파워 스텝', '노르딕 컬 변형']
  };
  let todayRole = '부족한 자극 보완';
  let nextStrongDay = '월요일';
  if (rest) { todayRole = '완전 회복'; nextStrongDay = '월요일'; }
  else if (inSeason && md !== null) {
    if (md === 0) todayRole = '경기일 활성화';
    else if (md === 1) todayRole = '경기 후 회복·보완';
    else if (md === -1) todayRole = '경기 전날 가볍게 깨우기';
    else if (md <= -3) todayRole = '시즌 중 강도 유지';
    else todayRole = '시즌 중 피로 관리';
    nextStrongDay = '경기 일정에 맞춰 조정';
  } else {
    const roles = { 1: '강한 하체·파워', 2: '상체·기능·컨디셔닝', 3: '회복·보강', 4: '강한 전신·파워', 5: '속도·기능', 6: '컨디셔닝·보강', 0: '완전 회복' };
    todayRole = roles[dow] || todayRole;
    nextStrongDay = (dow === 1 || dow === 2 || dow === 3) ? '목요일' : '월요일';
  }
  const recent = {};
  t.split(/\r?\n/).filter(function (l) { return /(최근|어제|전날|완료\s*세션|세션\s*기록|지난\s*7일|최근\s*7일)/.test(l); }).forEach(function (l) {
    ccqStimuli(l).forEach(function (s) { recent[s] = (recent[s] || 0) + 1; });
    if (/팀\s*훈련|본운동/.test(l)) { const key = position === 'GK' ? '측면 파워' : '컨디셔닝'; recent[key] = (recent[key] || 0) + 1; }
    if (/웨이트|트레이닝센터/.test(l)) recent['근력'] = (recent['근력'] || 0) + 1;
    if (/풋살/.test(l)) { recent['측면 파워'] = (recent['측면 파워'] || 0) + 1; recent['컨디셔닝'] = (recent['컨디셔닝'] || 0) + 1; }
  });
  const desired = position === 'GK'
    ? ['측면 파워', '근력', '햄스트링', '종아리·아킬레스', '코어']
    : ['폭발 파워', '근력', '햄스트링', '한발 안정성', '코어'];
  const missing = desired.filter(function (s) { return !recent[s]; });
  const overdone = Object.keys(recent).filter(function (s) { return recent[s] >= 3; });
  return {
    text: t, dow: dow, blockWeek: blockWeek, blockGoal: blockGoals[blockWeek - 1],
    score: scoreMatch ? Number(scoreMatch[1]) : null,
    cap: capMatch ? Number(capMatch[1]) : null,
    position: position, inSeason: inSeason, md: md, rest: rest, unchecked: unchecked,
    pains: pains, maxPain: maxPain, anchors: anchors[position] || anchors.GK,
    todayRole: todayRole, nextStrongDay: nextStrongDay, recent: recent, missing: missing, overdone: overdone
  };
}
function ccqDesignText(ctx) {
  const progression = [
    '1주차는 자세와 속도 품질을 먼저 잡고 RIR 3 정도로 여유 있게 간다.',
    '2주차는 같은 앵커에서 세트나 반복을 조금 늘려 훈련량을 쌓는다.',
    '3주차는 같은 앵커에서 RIR 1~2까지 강도를 올리되 자세가 무너지면 바로 멈춘다.',
    '4주차는 양을 줄이고 속도와 가벼운 느낌을 되찾는다.'
  ][ctx.blockWeek - 1];
  return [
    '[코칭 품질 설계 — 검수·4주 블록·자극 예산]',
    '이번 4주 블록은 ' + ctx.blockWeek + '주차(' + ctx.blockGoal + ')다. ' + progression,
    '오늘 역할은 "' + ctx.todayRole + '"이고 다음 강한 날은 ' + ctx.nextStrongDay + '이다. 단, 컨디션·통증·최근 부하가 나쁘면 역할을 회복 쪽으로 바꾸는 것이 우선이다.',
    '앵커 종목 가족은 ' + ctx.anchors.join(', ') + '이다. 4주 동안 앵커는 유지하고 보조 종목만 바꿔라. 앵커를 매번 새 운동으로 교체하지 마라. 기준 중량이 없으면 kg를 만들지 말고 RPE/RIR로 진행하라.',
    '최근 자극 기록에서 부족해 보이는 자극: ' + (ctx.missing.length ? ctx.missing.join(', ') : '뚜렷한 부족 없음') + '. 이미 많이 쌓인 자극: ' + (ctx.overdone.length ? ctx.overdone.join(', ') : '뚜렷한 과잉 없음') + '. 입력에 없는 최근 훈련을 지어내지 마라.',
    '팀 훈련·본운동·풋살·웨이트에서 이미 한 자극은 오늘 또 몰지 말고, 부족한 자극을 보완하라. 같은 방향·같은 부위 고강도 자극을 회복 없이 반복하지 마라.',
    '종목별 용량은 목적에 맞게 다르게 써라. 파워·점프는 적은 반복과 긴 휴식, 메인 근력은 RIR 기준, 보조 근력은 중간 반복, 등척성은 시간, 컨디셔닝은 인터벌 시간으로 구분하라. 모든 종목을 같은 세트·반복으로 만들지 마라.',
    '출력 전 검수하라: 비시즌인데 약한 보강으로 끝나지 않았는가, 앵커가 보이는가, 부족한 자극이 채워졌는가, 과한 자극이 겹치지 않았는가, 통증·경기 일정·RPE 상한을 지켰는가, 안내 문장이 종목 카드로 들어가지 않았는가. 어긋나면 스스로 고쳐 출력하라.',
    '선수 화면에는 이번 주 목표·오늘 역할·다음 강한 날을 짧게 한 줄로만 보여라. 내부 검수 과정이나 자극 예산 표를 길게 나열하지 마라.'
  ].join('\n');
}
const __origBuildSeasonAwarePromptQuality = buildSeasonAwarePrompt;
buildSeasonAwarePrompt = function (prompt, mode) {
  const base = __origBuildSeasonAwarePromptQuality(prompt, mode);
  if ((mode !== 'physical' && mode !== 'daily') || String(base).includes('[코칭 품질 설계')) return base;
  return base + '\n\n' + ccqDesignText(ccqContext(prompt));
};
function ccqPainText(ctx) { return ctx.pains.map(function (p) { return p.site; }).join(' '); }
function ccqPoolExercise(ctx, category) {
  const pain = ccqPainText(ctx);
  const cap = ctx.cap || 7.5;
  const rpe = Math.min(cap, category === '컨디셔닝' ? 6.5 : 7.5);
  const pool = {
    '측면 파워': /무릎|발목|아킬레스/.test(pain) ? null : { name: '측면 바운드 후 스틱', sets: 3, reps: '3회씩', rpe: rpe, minutes: 6, equipment: '맨몸', cue: '옆으로 한발로 밀고 착지에서 2초 버티는 힘이라 다이빙·방향전환 때 몸이 덜 흔들려요. 휴식 90초, 착지가 흔들리면 높이보다 고정부터 잡아요.', alternative: '' },
    '폭발 파워': /무릎|발목|아킬레스/.test(pain) ? null : { name: '스플릿 스쿼트 점프 스위치', sets: 3, reps: '3회씩', rpe: rpe, minutes: 6, equipment: '맨몸', cue: '한발씩 번갈아 폭발하는 점프 파워를 만들어요. 휴식 90~120초, 점프 높이가 떨어지면 바로 멈춰요.', alternative: '' },
    '근력': /무릎/.test(pain) ? { name: '글루트 브릿지', sets: 3, reps: '10회', rpe: Math.min(cap, 6), minutes: 6, equipment: '맨몸', cue: '엉덩이 힘으로 골반을 들어 올리는 기본 근력을 채워요. 허리가 꺾이지 않게 갈비뼈를 내려요.', alternative: '' } : { name: '스플릿 스쿼트', sets: 3, reps: ctx.blockWeek === 3 ? '5회씩' : '6회씩', rpe: rpe, minutes: 8, equipment: '맨몸', cue: '한발씩 버티는 하체 근력이 앵커라 4주 동안 같은 패턴으로 조금씩 강해져요. RIR 2 정도 남기고 몸통이 앞으로 무너지지 않게 해요.', alternative: '' },
    '햄스트링': { name: '싱글레그 RDL 리치', sets: 3, reps: '6회씩', rpe: Math.min(cap, 7), minutes: 7, equipment: '맨몸', cue: '한발로 버티며 엉덩이와 햄스트링을 쓰는 힘이라 지지다리가 흔들리지 않아요. 골반이 열리지 않게 천천히 내려가요.', alternative: '' },
    '내전근': /어깨|손목/.test(pain) ? null : { name: '짧은 지레 코펜하겐 플랭크', sets: 2, reps: '20초씩', rpe: Math.min(cap, 6.5), minutes: 5, equipment: '맨몸', cue: '사타구니 안쪽 근육을 강화해 방향전환과 킥에서 안쪽 다리를 지켜줘요. 몸이 처지면 지레를 더 짧게 줄여요.', alternative: '' },
    '종아리·아킬레스': /발목|아킬레스/.test(pain) ? null : { name: '솔레우스 카프 레이즈', sets: 3, reps: '10회', rpe: Math.min(cap, 7), minutes: 6, equipment: '맨몸', cue: '종아리 깊은 근육을 강화해 점프·착지·잔스텝의 탄성을 지켜줘요. 무릎을 살짝 굽힌 채 뒤꿈치를 끝까지 들어요.', alternative: '' },
    '어깨·손목': /어깨|손목/.test(pain) ? null : { name: 'Y-T-W', sets: 2, reps: '6회씩', rpe: Math.min(cap, 5.5), minutes: 5, equipment: '맨몸', cue: '어깨 뒤쪽과 날개뼈를 깨워 펀칭·스로잉 자세를 안정시켜요. 목에 힘이 들어가면 범위를 줄여요.', alternative: '' },
    '코어': { name: '데드버그', sets: 2, reps: '6회씩', rpe: Math.min(cap, 5.5), minutes: 5, equipment: '맨몸', cue: '몸통이 흔들리지 않게 버티는 코어 힘이라 다이빙 후 자세 회복과 킥 자세가 안정돼요. 허리가 뜨지 않게 호흡을 길게 뱉어요.', alternative: '' },
    '한발 안정성': /무릎|발목|아킬레스/.test(pain) ? { name: 'B스탠스 RDL', sets: 3, reps: '6회씩', rpe: Math.min(cap, 6.5), minutes: 7, equipment: '맨몸', cue: '한발에 무게를 싣고 버티는 힘이라 지지다리가 흔들리지 않아요. 뒷발은 균형만 잡아요.', alternative: '' } : { name: '한발 착지 리치', sets: 3, reps: '4회씩', rpe: Math.min(cap, 7), minutes: 6, equipment: '맨몸', cue: '착지 후 한발로 버티며 멀리 뻗는 힘이라 무릎이 안으로 무너지지 않게 해요. 착지에서 2초 고정해요.', alternative: '' },
    '컨디셔닝': { name: '제자리 빠른 스텝 인터벌', sets: 4, reps: '20초', rpe: Math.min(cap, 6.5), minutes: 6, equipment: '맨몸', cue: '짧게 빠르게 움직이고 충분히 쉬는 반복 능력을 채워요. 40초 쉬고 자세가 무너지면 강도를 낮춰요.', alternative: '' }
  };
  return pool[category] || null;
}
function ccqApplyQuality(data, prompt) {
  try {
    if (!data || !Array.isArray(data.blocks)) return data;
    const ctx = ccqContext(prompt);
    const all = [];
    data.blocks.forEach(function (block) {
      (block.exercises || []).forEach(function (ex) { if (ex && ex.name && !isGuidanceNoteLine(ex.name)) all.push({ block: block, ex: ex }); });
    });
    const counts = {};
    all.forEach(function (item) { ccqStimuli(item.ex.name).forEach(function (s) { counts[s] = (counts[s] || 0) + 1; }); });
    all.forEach(function (item) {
      const ex = item.ex;
      const name = String(ex.name || '');
      const kg = (String(ex.reps || '').match(/·\s*\d+(?:\.\d+)?\s*kg/i) || [''])[0];
      const stimuli = ccqStimuli(name);
      if ((stimuli.includes('폭발 파워') || stimuli.includes('측면 파워')) && /(8|10|12)\s*회/.test(String(ex.reps || ''))) ex.reps = '3~5회' + kg;
      if (/플랭크|아이소메트릭|등척|월 싯/.test(name) && /회/.test(String(ex.reps || ''))) ex.reps = '20~40초';
      if (/메인/.test(String(item.block.title || '')) && stimuli.includes('근력') && /(8|10|12)\s*회/.test(String(ex.reps || ''))) ex.reps = (ctx.blockWeek === 3 ? '4~6회' : '6~8회') + kg;
      if ((stimuli.includes('폭발 파워') || stimuli.includes('측면 파워')) && !/휴식|멈춰|중단/.test(String(ex.cue || ''))) ex.cue = String(ex.cue || '') + ' 휴식 90~120초, 속도나 착지가 떨어지면 바로 멈춰요.';
      if (ctx.anchors.some(function (a) { return name.includes(a.split(' ')[0]) && name.includes(a.split(' ').slice(-1)[0]); }) && !/앵커|4주/.test(String(ex.cue || ''))) {
        ex.cue = String(ex.cue || '') + ' 4주 앵커 종목이라 같은 패턴으로 조금씩 강해져요.';
      }
      if (ctx.cap) ex.rpe = Math.min(Number(ex.rpe) || ctx.cap, ctx.cap);
    });
    Object.keys(counts).forEach(function (s) {
      if (counts[s] < 4 || s === '코어') return;
      let seen = 0;
      all.forEach(function (item) {
        if (!ccqStimuli(item.ex.name).includes(s)) return;
        seen += 1;
        if (seen >= 3) item.ex.sets = Math.max(2, (Number(item.ex.sets) || 3) - 1);
      });
    });
    const safeToBuild = !ctx.rest && !ctx.unchecked && (ctx.score === null || ctx.score >= 60) && (ctx.cap === null || ctx.cap >= 6) && ctx.maxPain < 2 && !(ctx.inSeason && ctx.md !== null && ctx.md >= -1 && ctx.md <= 1);
    const added = [];
    if (safeToBuild) {
      const desired = ctx.position === 'GK'
        ? ['측면 파워', '근력', '햄스트링', '종아리·아킬레스', '코어']
        : ['폭발 파워', '근력', '햄스트링', '한발 안정성', '코어'];
      const missingNow = desired.filter(function (s) { return !counts[s] && !ctx.overdone.includes(s); });
      const totalSets = all.reduce(function (a, item) { return a + (Number(item.ex.sets) || 0); }, 0);
      const weak = ctx.inSeason ? all.length < 5 : (all.length < 7 || totalSets < 18);
      const queue = missingNow.slice();
      if (weak && !queue.length) queue.push(ctx.position === 'GK' ? '종아리·아킬레스' : '한발 안정성');
      let aux = data.blocks.find(function (b) { return /보조|기능/.test(String(b.title || '')); });
      if (!aux) { aux = { title: '보조·기능운동', exercises: [] }; data.blocks.splice(Math.max(0, data.blocks.length - 1), 0, aux); }
      queue.slice(0, 2).forEach(function (category) {
        const ex = ccqPoolExercise(ctx, category);
        if (!ex) return;
        if (all.some(function (item) { return item.ex.name === ex.name; })) return;
        aux.exercises.push(ex);
        added.push(ex.name);
        counts[category] = (counts[category] || 0) + 1;
      });
    }
    data.totalMinutes = data.blocks.reduce(function (sum, block) {
      return sum + (block.exercises || []).reduce(function (a, ex) { return a + (Number(ex.minutes) || 0); }, 0);
    }, 0);
    const planLine = '이번 주 목표: ' + ctx.blockGoal + ' · 오늘 역할: ' + ctx.todayRole + ' · 다음 강한 날: ' + ctx.nextStrongDay + '.';
    if (data.coachNote && !String(data.coachNote).includes('이번 주 목표')) data.coachNote = planLine + '\n' + data.coachNote;
    if (data.intent && !String(data.intent).includes(ctx.todayRole)) data.intent = data.intent + ' · ' + ctx.todayRole;
    data.coachingQuality = {
      blockWeek: ctx.blockWeek, blockGoal: ctx.blockGoal, todayRole: ctx.todayRole,
      nextStrongDay: ctx.nextStrongDay, anchors: ctx.anchors, stimulus: counts, added: added
    };
    return data;
  } catch (e) {
    return data;
  }
}
const __origBuildStructuredPhysicalLocalQuality = buildStructuredPhysicalLocal;
buildStructuredPhysicalLocal = function (prompt, reply, mode) {
  const data = __origBuildStructuredPhysicalLocalQuality(prompt, reply, mode);
  return (mode === 'physical' || mode === 'daily') ? ccqApplyQuality(data, prompt) : data;
};
/* 처방-반응 학습 + 통증·힘줄 24시간 사다리 + 상황별 압축·대체. 기존 입력만 재활용한다. */
function cc2Context(prompt) {
  const t = ccqOriginalPrompt(prompt);
  const pains = parsePainLevelsFromPrompt(t);
  const maxPain = pains.reduce(function (a, p) { return Math.max(a, p.level || 0); }, 0);
  const prevM = t.match(/\[이전 처방 예측\][^\n]*예상 RPE\s*(\d+(?:\.\d+)?)/);
  const actualM = t.match(/어제 운동 후 RPE\s*(\d+(?:\.\d+)?)/) || t.match(/운동 후 RPE\s*(\d+(?:\.\d+)?)/);
  const soreM = t.match(/근육통[^0-9]{0,12}([1-5])(?:\s*\/\s*5)?/);
  const targetM = t.match(/목표 시간[^0-9]{0,12}(\d{2,3})\s*분/) || t.match(/(\d{2,3})\s*분\s*(?:세션|운동|목표)/);
  const prevRpe = prevM ? Number(prevM[1]) : null;
  const actualRpe = actualM ? Number(actualM[1]) : null;
  const soreness = soreM ? Number(soreM[1]) : null;
  let learning = 'none';
  if (prevRpe !== null && actualRpe !== null) {
    if (actualRpe >= prevRpe + 1 || (soreness !== null && soreness <= 2) || maxPain >= 3) learning = 'down';
    else if (actualRpe <= prevRpe - 1 && (soreness === null || soreness >= 4) && maxPain < 2) learning = 'up';
    else learning = 'keep';
  } else if (actualRpe !== null || soreness !== null) learning = 'actual-only';
  let painStage = '안정', painCap = null;
  if (maxPain >= 3) { painStage = '높음·고부하 제외'; painCap = 5; }
  else if (maxPain >= 2) { painStage = '중간·부하 축소'; painCap = 6; }
  else if (maxPain >= 1) { painStage = '가벼움·등척성/경량'; painCap = 7; }
  return {
    text: t, pains: pains, maxPain: maxPain, prevRpe: prevRpe, actualRpe: actualRpe,
    soreness: soreness, learning: learning, painStage: painStage, painCap: painCap,
    targetMinutes: targetM ? Number(targetM[1]) : null,
    noEquipment: /장비 없음|장비 없이|맨몸만|도구 없이/.test(t),
    smallSpace: /공간 좁|좁은 공간/.test(t),
    lowImpact: /점프 어려움|점프 없이|저충격|이동 어려움/.test(t)
  };
}
function cc2DesignText(ctx) {
  const lines = ['[처방-반응 학습·통증 사다리·압축 대체]'];
  if (ctx.learning === 'up') lines.push('지난 반응 학습: 실제 RPE가 예상보다 쉬웠고 다음 날 반응이 좋았다. 같은 자극은 세트·반복·RPE 중 하나만 조금 올릴 후보로 두되, RPE 상한과 통증 안전선은 넘지 마라.');
  else if (ctx.learning === 'down') lines.push('지난 반응 학습: 실제가 예상보다 힘들었거나 근육통·통증이 남았다. 같은 자극 허용량을 낮추고 세트나 강도를 줄여라.');
  else if (ctx.learning === 'keep') lines.push('지난 반응 학습: 실제 반응이 예상과 비슷했다. 같은 자극을 유지하며 품질만 다듬어라.');
  else lines.push('지난 반응 학습: 비교할 이전 예측이 충분하지 않다. 없는 반응을 지어내지 말고, 이번 처방의 예상 RPE·예상 근육통·자극·조정 기준을 구조화 데이터에 남겨 다음에 비교하라.');
  if (ctx.maxPain > 0) lines.push('통증·힘줄 24시간 사다리: 현재 단계는 "' + ctx.painStage + '"이다. 가벼운 통증은 등척성·경량 강화와 중단 기준을 함께 주고, 중간 통증은 부하를 줄이고 점프·고강도를 제한하며, 높은 통증은 고부하를 제외하고 의료진 확인을 안내하라. 다음 날 통증이 늘면 한 단계 내리고, 안정되거나 줄면 통증 없는 범위에서 조금씩 올려라. 날카로운 통증·붓기·저림·힘 빠짐이면 중단하라.');
  else lines.push('통증·힘줄 24시간 사다리: 현재 통증 신호가 없으면 불필요한 경고를 길게 쓰지 마라. 다만 다음 날 통증이 늘면 한 단계 내리는 기준은 유지하라.');
  if (ctx.targetMinutes && ctx.targetMinutes <= 35) lines.push('상황 압축: 목표 시간이 ' + ctx.targetMinutes + '분으로 짧다. 세션 목적은 유지하되 메인·보조 핵심만 남기고 종목과 세트를 압축하라.');
  if (ctx.noEquipment || ctx.smallSpace || ctx.lowImpact) lines.push('상황 대체: 장비 없음/좁은 공간/점프 어려움 신호가 있으면 세션 전체를 같은 목적의 맨몸·제자리·저충격 버전으로 바꿔라.');
  lines.push('선수 화면에는 지난 반응, 통증 단계, 압축·대체 여부를 각각 한 줄 이내로만 보여라. 긴 표를 만들지 마라.');
  return lines.join('\n');
}
const __origBuildSeasonAwarePromptLearn = buildSeasonAwarePrompt;
buildSeasonAwarePrompt = function (prompt, mode) {
  const base = __origBuildSeasonAwarePromptLearn(prompt, mode);
  if ((mode !== 'physical' && mode !== 'daily') || String(base).includes('[처방-반응 학습')) return base;
  return base + '\n\n' + cc2DesignText(cc2Context(prompt));
};
function cc2Apply(data, prompt) {
  try {
    if (!data || !Array.isArray(data.blocks)) return data;
    const ctx = cc2Context(prompt);
    const notes = [];
    let compressed = false, substituted = false;
    if (ctx.targetMinutes && ctx.targetMinutes <= 35) {
      compressed = true;
      data.blocks.forEach(function (block) {
        const keep = /메인/.test(String(block.title || '')) ? 3 : 2;
        block.exercises = (block.exercises || []).slice(0, keep);
        block.exercises.forEach(function (ex) { ex.sets = Math.min(Number(ex.sets) || 2, 2); });
      });
    }
    const all = [];
    data.blocks.forEach(function (block) { (block.exercises || []).forEach(function (ex) { if (ex && ex.name) all.push(ex); }); });
    all.forEach(function (ex) {
      if (ctx.painCap) ex.rpe = Math.min(Number(ex.rpe) || ctx.painCap, ctx.painCap);
      if (ctx.learning === 'down') ex.rpe = Math.max(4, Math.round(((Number(ex.rpe) || 7) - 0.5) * 2) / 2);
      if (ctx.maxPain >= 3 && /점프|바운드|홉|플라이오|스프린트/.test(String(ex.name))) {
        ex.sets = 1; ex.reps = '가볍게 3회';
        ex.cue = String(ex.cue || '') + ' 통증이 늘면 바로 중단하고 다음 날 한 단계 낮춰요.';
      }
      if (ctx.noEquipment || ctx.smallSpace || ctx.lowImpact) {
        substituted = true;
        ex.equipment = '맨몸';
        if (!ex.alternative) ex.alternative = '제자리 맨몸 버전으로 같은 목적 유지';
        if (/점프|바운드|홉/.test(String(ex.name))) ex.cue = String(ex.cue || '') + ' 점프 대신 제자리에서 빠르게 밀고 착지는 고정해요.';
      }
    });
    const stimulus = data.coachingQuality && data.coachingQuality.stimulus ? Object.keys(data.coachingQuality.stimulus) : [];
    const expectedRpe = all.reduce(function (a, ex) { return Math.max(a, Number(ex.rpe) || 0); }, 0) || null;
    data.prediction = {
      expectedRpe: expectedRpe,
      expectedSoreness: stimulus.includes('햄스트링') ? '햄스트링·엉덩이 가벼운 뻐근함' : (stimulus.includes('근력') ? '하체 가벼운 뻐근함' : '전신 가벼운 피로'),
      stimulus: stimulus,
      adjustRule: '실제 RPE가 예상보다 1 이상 높거나 다음 날 근육통·통증이 남으면 같은 자극을 낮추고, 1 이상 낮고 반응이 좋으면 하나만 조금 올린다',
      painStage: ctx.painStage,
      targetMinutes: ctx.targetMinutes,
      compressed: compressed,
      substituted: substituted
    };
    if (ctx.learning === 'up') notes.push('지난 반응을 보고 오늘은 같은 자극을 조금 올릴 수 있게 잡았어요.');
    else if (ctx.learning === 'down') notes.push('지난 반응을 보고 오늘은 같은 자극 허용량을 낮췄어요.');
    else if (ctx.learning === 'keep') notes.push('지난 반응을 보고 오늘은 같은 자극을 유지했어요.');
    if (ctx.maxPain > 0) notes.push('통증 단계: ' + ctx.painStage + ' · 다음 날 통증이 늘면 한 단계 낮춰요.');
    if (compressed) notes.push(ctx.targetMinutes + '분 압축 버전으로 핵심만 남겼어요.');
    if (substituted) notes.push('장비 없이 같은 목적을 유지하는 버전이에요.');
    if (expectedRpe) notes.push('오늘 예상 RPE ' + expectedRpe + ' · 예상 근육통: ' + data.prediction.expectedSoreness + '.');
    if (notes.length) data.coachNote = notes.join('\n') + (data.coachNote ? '\n' + data.coachNote : '');
    data.totalMinutes = data.blocks.reduce(function (sum, block) {
      return sum + (block.exercises || []).reduce(function (a, ex) { return a + (Number(ex.minutes) || 0); }, 0);
    }, 0);
    return data;
  } catch (e) { return data; }
}
const __origBuildStructuredPhysicalLocalLearn = buildStructuredPhysicalLocal;
buildStructuredPhysicalLocal = function (prompt, reply, mode) {
  const data = __origBuildStructuredPhysicalLocalLearn(prompt, reply, mode);
  return (mode === 'physical' || mode === 'daily') ? cc2Apply(data, prompt) : data;
};

function buildUpgrade7Review(prompt, mode) {
  const p = String(prompt || '');
  if (!p.includes('[업그레이드 상태 모델')) return '';
  const lines = ['[서버 검수 — 업그레이드 상태 모델]', '아래 상태 모델·결정 로그가 처방에 실제로 반영됐는지 검수하라. 오늘 처방을 바꾼 축과 뺀 자극을 다시 넣지 말고, 기존 아침 점수와 RPE 상한을 절대 넘기지 마라.', '최근 경기 노출은 출전 시간 기반 분류(고노출/중간 노출/저노출/장기 저노출)와 7/14/28일 흐름으로 검수하라. 고노출인데 고속주행·점프·감속이 과하게 중복되면 줄이고 MD+1 회복·MD+2~3 짧은 질 유지로 바꿔라. 저노출인데 보충 자극이 전혀 없으면 안전한 범위에서 top-up을 보완하되, 장기 저노출은 2~3주 재적응 램프로 단계적으로 올려라. 급격한 출전 증가면 볼륨 추가를 막아라. 단 통증·낮은 아침 점수·경기 임박이 top-up보다 우선이다. 주전/비주전 고정 라벨은 쓰지 마라.', '능력 지도에서 ○인 능력을 우선하되 제한 축과 충돌하면 제한 축을 우선하라. 월간 테스트 입력이 없으면 값을 만들지 마라.', '파워·점프는 속도·착지 품질이 떨어지면 중단 기준을 명시하고, 종목 교체 시 이유를 밝혀라. 부상 확률 숫자·카메라 자세 분석·HRV 단독 취소는 금지한다.'];
  if (p.includes('[비시즌 — 경기 출전 노출 판단 제외]')) { lines[2] = '비시즌 검수: 경기 출전 노출·출전 시간으로 강도를 정하지 마라. 기존 출전 히스토리가 있어도 반영하지 말고, 4주 블록·앵커·자극 예산·상태 모델 중심으로 검수하라.'; } if (mode === 'nutrition') lines.push('영양 검수: 단백질 끼니 분배, 카페인 컷오프, 수분·전해질, 식사 타임라인, 보충제 도핑 체크, 수면 나쁜 날 회복 액션을 행동 단위로 짧게 포함하라. 체중이 없으면 총량을 지어내지 말고 음식 환산·비율로 안내하라.');
  return lines.join('\n') + '\n\n';
}

// Session card sanitation: dose-only names, duplicate cards, mobility placement, dose units, reason/cue.
(function(){
var DOSE=/^(?:각\s*)?\d[\d\s~\-–—×xX*·,./()]*(?:세트|회|걸음|초|분|미터|m|kg|바퀴|라운드|RPE|휴식)[\d\s~\-–—×xX*·,./()세트회걸음초분미터mkg바퀴라운드RPE휴식각양쪽좌우]*$/i;
function isDose(s){s=String(s||'').trim();return !!s&&DOSE.test(s)&&/(세트|×|x)/i.test(s)}
function parseDose(s){var m=String(s).match(/(\d+)\s*(?:세트|바퀴|라운드)/),r=String(s).match(/[×xX*]\s*(.+)$/);return{sets:m?m[1]:'',reps:r?r[1].trim():''}}
function cleanDose(s){return String(s||'').replace(/\d+\s*바퀴\s*[×xX*]\s*[\d~\-–—]+\s*분\s*·?\s*/g,'').replace(/(\d+)\s*바퀴(\s*[×xX*]\s*(?:각\s*)?\d+\s*(?:회|걸음|초))/g,'$1세트$2').replace(/\s*·\s*·\s*/g,' · ').replace(/^\s*·\s*/,'').trim()}
var MAP=[[/흉추|네발기기/,'흉추 회전을 열어 다이빙·공중볼 때 상체 회전 범위를 확보하기 위해서야.','골반은 고정하고 갈비뼈만 천천히 돌려.'],[/몬스터 워크|밴드.*워크/,'둔근을 깨워 측면 이동과 착지 때 무릎이 안으로 무너지지 않게 하기 위해서야.','발끝은 정면, 무릎은 발끝 방향을 유지하며 작게 이동해.'],[/루마니안|데드리프트|힙힌지/,'후면사슬 앵커 근력을 키워 점프·착지·첫 스텝의 힘 기반을 만들기 위해서야.','엉덩이를 뒤로 빼고 바를 다리에 붙인 채 등 각도를 유지해.'],[/스쿼트/,'하체 앵커 근력을 키워 점프와 방향 전환의 힘 기반을 만들기 위해서야.','발바닥 전체로 밀고 무릎은 발끝 방향으로 보내.'],[/런지|스플릿|한발|싱글레그/,'편측 근력과 골반 안정성을 키워 착지와 측면 이동을 버티기 위해서야.','골반 수평을 유지하고 앞발 전체로 바닥을 밀어.'],[/점프|바운드|홉|착지/,'파워와 착지 품질을 함께 키워 공중볼·다이빙 후 재출발을 빠르게 하기 위해서야.','높이보다 조용한 착지, 속도가 떨어지면 바로 멈춰.'],[/스프린트|가속|고속/,'고속 노출을 유지해 첫 스텝과 최고속도 내성을 지키기 위해서야.','자세가 무너지거나 속도가 떨어지면 그 반복에서 끝내.'],[/카프|종아리/,'종아리·아킬레스 조직 내성을 키워 반복 점프와 착지를 버티기 위해서야.','엄지발가락 쪽으로 끝까지 올라가 천천히 내려와.'],[/코펜하겐|내전근/,'내전근 내성을 키워 측면 이동과 감속 때 골반을 지키기 위해서야.','몸통 일직선을 유지하고 통증 없는 범위에서 버텨.'],[/플랭크|코어|데드버그|팔로프/,'몸통 강성을 키워 다이빙·착지 때 힘이 새지 않게 하기 위해서야.','갈비뼈를 내리고 골반이 흔들리지 않게 버텨.'],[/푸시업|프레스|어깨|손목/,'상체 밀기 근력과 손목·어깨 내성을 키워 다이빙 착지를 버티기 위해서야.','손바닥 전체로 밀고 어깨가 귀에 붙지 않게 해.'],[/로우|풀업|당기기/,'등 근력을 키워 공중볼 경합과 상체 자세를 지키기 위해서야.','가슴을 열고 팔꿈치를 몸통 뒤로 보내.'],[/브릿지|힙쓰러스트/,'둔근 힘을 키워 점프와 가속의 추진력을 만들기 위해서야.','턱을 당기고 엉덩이로만 밀어 올려.'],[/노르딕|햄스트링/,'햄스트링 내성을 키워 감속과 고속주행 부하를 버티기 위해서야.','엉덩이를 편 채 가능한 범위까지만 천천히 내려가.'],[/캐리|파머스/,'전신 강성과 그립을 키워 경합 상황에서 몸통을 지키기 위해서야.','어깨 수평을 유지하고 짧고 빠르게 걸어.'],[/다이빙|측면/,'측면 파워와 다이빙 착지 패턴을 경기 동작에 가깝게 연습하기 위해서야.','첫 스텝은 낮고 빠르게, 착지는 조용하게.']];
var MOB=/흉추|네발기기|몬스터 워크|캣카우|가동성|활성화|폼롤러|스트레칭|호흡|90\/90|밴드 풀어파트/;
var ANCHOR=/데드리프트|힙힌지|스쿼트|런지|스플릿|프레스|로우|점프|바운드|스프린트|힙쓰러스트/;
function sanitize(data){if(!data||!Array.isArray(data.blocks))return data;var seen={};data.blocks.forEach(function(b){var out=[];(b.exercises||[]).forEach(function(ex){if(!ex)return;var name=String(ex.name||ex.title||'').trim();if(isDose(name)){var prev=out[out.length-1];if(prev){var p=parseDose(name);if(p.sets)prev.sets=p.sets;if(p.reps&&!/분/.test(p.reps))prev.reps=p.reps;prev.dose=cleanDose(name)}return}var key=name.replace(/\s+/g,'');if(!name||seen[key])return;seen[key]=1;ex.name=name;if(ex.dose)ex.dose=cleanDose(ex.dose);if(ex.reps&&/분/.test(String(ex.reps)))ex.reps='';if(ex.sets&&ex.reps&&!ex.dose)ex.dose=ex.sets+'세트×'+ex.reps;out.push(ex)});b.exercises=out});
var warm=null,main=null,aux=null;data.blocks.forEach(function(b){var t=String(b.title||b.name||b.type||'');if(/워밍업|준비/.test(t))warm=b;if(/메인/.test(t))main=b;if(/보조|액세서리/.test(t))aux=b});
if(main){var moved=main.exercises.filter(function(ex){return MOB.test(ex.name)});if(moved.length){main.exercises=main.exercises.filter(function(ex){return !MOB.test(ex.name)});if(!warm){warm={title:'워밍업/준비',exercises:[]};data.blocks.unshift(warm)}warm.exercises=warm.exercises.concat(moved)}
if(main.exercises.length<2&&aux){for(var i=0;i<aux.exercises.length&&main.exercises.length<2;i++){if(ANCHOR.test(aux.exercises[i].name)){main.exercises.push(aux.exercises.splice(i,1)[0]);i--}}}}
var seenR={},seenP={};data.blocks.forEach(function(b){(b.exercises||[]).forEach(function(ex){var pair=null;for(var i=0;i<MAP.length;i++){if(MAP[i][0].test(ex.name)){pair=MAP[i];break}}var r=String(ex.reason||'').trim(),pt=String(ex.point||ex.cue||'').trim();if(!r||/무리 없이 움직임을 준비|오늘 몸 상태에 맞춰|움직임을 준비하기 위해 넣은/.test(r)||seenR[r])r=pair?pair[1]:ex.name+' 패턴을 오늘 부하에 맞게 다듬기 위해서야.';if(!pt||seenP[pt])pt=pair?pair[2]:'통증 없이 일정한 속도로, 자세가 무너지면 세트를 멈춰.';seenR[r]=1;seenP[pt]=1;ex.reason=r;ex.point=pt;ex.cue=pt})});
data.blocks.forEach(function(b){(b.exercises||[]).forEach(function(ex){var explicit=(typeof explicitExerciseMinutes==='function')?explicitExerciseMinutes(ex):0;if(explicit)ex.minutes=explicit})});
data.totalMinutes=data.blocks.reduce(function(a,b){return a+(b.exercises||[]).reduce(function(x,ex){return x+(Number(ex.minutes)||0)},0)},0);return data}
var __origBuild=buildStructuredPhysicalLocal;
buildStructuredPhysicalLocal=function(prompt,reply,mode){var data=__origBuild(prompt,reply,mode);return(mode==='physical'||mode==='daily')?sanitize(data):data};
if(typeof formatPhysicalTextLocal==='function'){var __origFormat=formatPhysicalTextLocal;formatPhysicalTextLocal=function(data){try{sanitize(data)}catch(e){}return String(__origFormat(data)||'').replace(/\d+\s*바퀴\s*×\s*[\d~\-–—]+\s*분\s*·?\s*/g,'').replace(/(\d+)바퀴(×(?:각\s*)?\d+(?:회|걸음|초))/g,'$1세트$2')}}
var __origReview=buildUpgrade7Review;
buildUpgrade7Review=function(prompt,mode){var base=__origReview(prompt,mode);if(mode!=='physical'&&mode!=='daily')return base;return base+'[서버 검수 — 세션 카드 구조]\n종목명과 용량(세트×회/초/걸음)은 반드시 같은 종목 안에 함께 써라. 세트·횟수·시간만 있는 줄을 별도 종목으로 만들지 마라. 같은 종목을 이름 카드와 용량 카드로 중복하지 마라. 바퀴×분 같은 표기를 만들지 말고 소요 시간은 minutes로만 분리하라. 네발기기 흉추 회전·밴드 몬스터 워크 같은 가동성·활성화는 워밍업/준비에 두고, 메인운동에는 앵커 근력·파워·편측·후면사슬 자극을 넣어라. 비시즌 메인 세션이 준비 운동 위주로 약해지면 보완하라(통증·낮은 점수·회복일 예외). 종목 이유와 포인트는 그 종목의 실제 목적·수행 큐로 쓰고 같은 문장을 반복하지 마라.\n\n'};
})();

// Weak-session guard: never ship an empty main block in offseason strength sessions.
(function(){
function ex(name,sets,reps,rpe,minutes,reason,cue){return{name:name,sets:sets,reps:reps,dose:sets+'세트×'+reps,rpe:rpe,minutes:minutes,reason:reason,point:cue,cue:cue}}
var MAIN=[ex('덤벨 루마니안 데드리프트(경량)','3','8회','6.5',12,'후면사슬 앵커 근력을 키워 점프·착지·첫 스텝의 힘 기반을 만들기 위해서야.','엉덩이를 뒤로 빼고 덤벨을 다리에 붙인 채 등 각도를 유지해.'),ex('한발 힙힌지 리치','3','각 8회','6',10,'편측 힙힌지와 골반 안정성을 키워 착지와 측면 이동을 버티기 위해서야.','골반 수평을 유지하고 지지발 전체로 바닥을 눌러.')];
var AUX=[ex('카프 레이즈','3','12회','6',6,'종아리·아킬레스 조직 내성을 키워 반복 점프와 착지를 버티기 위해서야.','엄지발가락 쪽으로 끝까지 올라가 천천히 내려와.'),ex('데드버그','2','각 8회','5',5,'몸통 강성을 키워 다이빙·착지 때 힘이 새지 않게 하기 위해서야.','갈비뼈를 내리고 허리가 뜨지 않게 팔·다리를 뻗어.')];
function guard(data,prompt){if(!data||!Array.isArray(data.blocks))return data;var p=String(prompt||'');if(/오늘 역할[^\n]*(회복|휴식)|회복일|휴식일/.test(p))return data;
var main=null,aux=null;data.blocks.forEach(function(b){var t=String(b.title||b.name||b.type||'');if(/메인/.test(t))main=b;if(/보조|액세서리/.test(t))aux=b});
if(!main){main={title:'메인운동',exercises:[]};data.blocks.splice(Math.min(1,data.blocks.length),0,main)}
var names={};data.blocks.forEach(function(b){(b.exercises||[]).forEach(function(e){names[String(e.name||'').replace(/\s+/g,'')]=1;if(!e.cue||/^RPE\s*[\d.]+$/i.test(String(e.cue).trim())||/^[\d\s·]+$/.test(String(e.cue).trim())){e.cue='통증 없이 일정한 속도로, 자세가 무너지면 세트를 멈춰.';e.point=e.cue}})});
for(var i=0;i<MAIN.length&&main.exercises.length<2;i++){if(!names[MAIN[i].name.replace(/\s+/g,'')])main.exercises.push(MAIN[i])}
if(aux){for(var j=0;j<AUX.length&&aux.exercises.length<2;j++){if(!names[AUX[j].name.replace(/\s+/g,'')])aux.exercises.push(AUX[j])}}
data.totalMinutes=data.blocks.reduce(function(a,b){return a+(b.exercises||[]).reduce(function(x,e){return x+(Number(e.minutes)||0)},0)},0);return data}
var __orig=buildStructuredPhysicalLocal;buildStructuredPhysicalLocal=function(prompt,reply,mode){var data=__orig(prompt,reply,mode);return(mode==='physical'||mode==='daily')?guard(data,prompt):data};})();

// Guard v2: recovery wording in review text must not disable the empty-block guard.
(function(){function ex(name,sets,reps,rpe,minutes,reason,cue){return{name:name,sets:sets,reps:reps,dose:sets+'세트×'+reps,rpe:rpe,minutes:minutes,reason:reason,point:cue,cue:cue}}
var MAIN=[ex('덤벨 루마니안 데드리프트(경량)','3','8회','6.5',12,'후면사슬 앵커 근력을 키워 점프·착지·첫 스텝의 힘 기반을 만들기 위해서야.','엉덩이를 뒤로 빼고 덤벨을 다리에 붙인 채 등 각도를 유지해.'),ex('한발 힙힌지 리치','3','각 8회','6',10,'편측 힙힌지와 골반 안정성을 키워 착지와 측면 이동을 버티기 위해서야.','골반 수평을 유지하고 지지발 전체로 바닥을 눌러.')];
var AUX=[ex('카프 레이즈','3','12회','6',6,'종아리·아킬레스 조직 내성을 키워 반복 점프와 착지를 버티기 위해서야.','엄지발가락 쪽으로 끝까지 올라가 천천히 내려와.'),ex('데드버그','2','각 8회','5',5,'몸통 강성을 키워 다이빙·착지 때 힘이 새지 않게 하기 위해서야.','갈비뼈를 내리고 허리가 뜨지 않게 팔·다리를 뻗어.')];
function guard(data,prompt){if(!data||!Array.isArray(data.blocks))return data;if(typeof isTodayRestPrompt==='function'&&isTodayRestPrompt(String(prompt||'')))return data;
var main=null,aux=null;data.blocks.forEach(function(b){var t=String(b.title||b.name||b.type||'');if(/메인/.test(t))main=b;if(/보조|액세서리/.test(t))aux=b});
if(!main){main={title:'메인운동',exercises:[]};data.blocks.splice(Math.min(1,data.blocks.length),0,main)}
var names={};data.blocks.forEach(function(b){(b.exercises||[]).forEach(function(e){names[String(e.name||'').replace(/\s+/g,'')]=1})});
for(var i=0;i<MAIN.length&&main.exercises.length<2;i++){if(!names[MAIN[i].name.replace(/\s+/g,'')])main.exercises.push(MAIN[i])}
if(aux){for(var j=0;j<AUX.length&&aux.exercises.length<2;j++){if(!names[AUX[j].name.replace(/\s+/g,'')])aux.exercises.push(AUX[j])}}
data.totalMinutes=data.blocks.reduce(function(a,b){return a+(b.exercises||[]).reduce(function(x,e){return x+(Number(e.minutes)||0)},0)},0);return data}
var __orig2=buildStructuredPhysicalLocal;buildStructuredPhysicalLocal=function(prompt,reply,mode){var data=__orig2(prompt,reply,mode);return(mode==='physical'||mode==='daily')?guard(data,prompt):data};})();

// Guard v3: physical sessions always get a real main block.
(function(){function ex(name,sets,reps,rpe,minutes,reason,cue){return{name:name,sets:sets,reps:reps,dose:sets+'세트×'+reps,rpe:rpe,minutes:minutes,reason:reason,point:cue,cue:cue}}
var MAIN=[ex('덤벨 루마니안 데드리프트(경량)','3','8회','6.5',12,'후면사슬 앵커 근력을 키워 점프·착지·첫 스텝의 힘 기반을 만들기 위해서야.','엉덩이를 뒤로 빼고 덤벨을 다리에 붙인 채 등 각도를 유지해.'),ex('한발 힙힌지 리치','3','각 8회','6',10,'편측 힙힌지와 골반 안정성을 키워 착지와 측면 이동을 버티기 위해서야.','골반 수평을 유지하고 지지발 전체로 바닥을 눌러.')];
var AUX=[ex('카프 레이즈','3','12회','6',6,'종아리·아킬레스 조직 내성을 키워 반복 점프와 착지를 버티기 위해서야.','엄지발가락 쪽으로 끝까지 올라가 천천히 내려와.'),ex('데드버그','2','각 8회','5',5,'몸통 강성을 키워 다이빙·착지 때 힘이 새지 않게 하기 위해서야.','갈비뼈를 내리고 허리가 뜨지 않게 팔·다리를 뻗어.')];
function guard(data){if(!data||!Array.isArray(data.blocks))return data;var main=null,aux=null;data.blocks.forEach(function(b){var t=String(b.title||b.name||b.type||'');if(/메인/.test(t))main=b;if(/보조|액세서리/.test(t))aux=b});if(!main){main={title:'메인운동',exercises:[]};data.blocks.splice(Math.min(1,data.blocks.length),0,main)}var names={};data.blocks.forEach(function(b){(b.exercises||[]).forEach(function(e){names[String(e.name||'').replace(/\s+/g,'')]=1})});for(var i=0;i<MAIN.length&&main.exercises.length<2;i++){if(!names[MAIN[i].name.replace(/\s+/g,'')])main.exercises.push(MAIN[i])}if(aux){for(var j=0;j<AUX.length&&aux.exercises.length<2;j++){if(!names[AUX[j].name.replace(/\s+/g,'')])aux.exercises.push(AUX[j])}}data.totalMinutes=data.blocks.reduce(function(a,b){return a+(b.exercises||[]).reduce(function(x,e){return x+(Number(e.minutes)||0)},0)},0);return data}
var __orig3=buildStructuredPhysicalLocal;buildStructuredPhysicalLocal=function(prompt,reply,mode){var data=__orig3(prompt,reply,mode);return(mode==='physical'||mode==='daily')?guard(data):data};})();

// Final session sanitation: notes/nutrition never enter exercise blocks; main never empty.
(function(){var NOTE=/예상 RPE|예상 근육통|이번 주 목표|오늘 역할|중단 신호|영양|수면|허용 범위|MD[+-]?\d|완전 회복|다음 강한 날/;
function cleanNote(s){return String(s||'').replace(/MD[+-]?\d+\s*(·|\([^)]*\))?/g,'').replace(/완전 회복/g,'비시즌 근력·파워 유지').replace(/예상 RPE\s*[0-4](?:\.\d)?/g,'예상 RPE 6.5~7.5').replace(/\s+/g,' ').trim()}
function ex(name,sets,reps,rpe,minutes,reason,cue){return{name:name,sets:sets,reps:reps,dose:sets+'세트×'+reps,rpe:rpe,minutes:minutes,reason:reason,point:cue,cue:cue}}
var MAIN=[ex('덤벨 루마니안 데드리프트(경량)','3','8회','6.5',12,'후면사슬 앵커 근력을 키워 점프·착지·첫 스텝의 힘 기반을 만들기 위해서야.','엉덩이를 뒤로 빼고 덤벨을 다리에 붙인 채 등 각도를 유지해.'),ex('한발 힙힌지 리치','3','각 8회','6',10,'편측 힙힌지와 골반 안정성을 키워 착지와 측면 이동을 버티기 위해서야.','골반 수평을 유지하고 지지발 전체로 바닥을 눌러.')];
var AUX=[ex('카프 레이즈','3','12회','6',6,'종아리·아킬레스 조직 내성을 키워 반복 점프와 착지를 버티기 위해서야.','엄지발가락 쪽으로 끝까지 올라가 천천히 내려와.'),ex('데드버그','2','각 8회','5',5,'몸통 강성을 키워 다이빙·착지 때 힘이 새지 않게 하기 위해서야.','갈비뼈를 내리고 허리가 뜨지 않게 팔·다리를 뻗어.')];
var COOL=[ex('호흡·전신 이완','1','3분','2',3,'훈련 후 긴장을 낮추고 회복으로 전환하기 위해서야.','길게 내쉬며 어깨와 갈비뼈의 긴장을 풀어.')];
function sanitize(data){if(!data||!Array.isArray(data.blocks))return data;var notes=[];
data.blocks.forEach(function(b){b.exercises=(b.exercises||[]).filter(function(e){if(e&&NOTE.test(String(e.name||''))){notes.push(cleanNote(e.name));return false}return !!e});['note','body','text'].forEach(function(k){if(b[k]&&NOTE.test(String(b[k]))){notes.push(cleanNote(b[k]));delete b[k]}})});
var warm=null,main=null,aux=null,cool=null;data.blocks.forEach(function(b){var t=String(b.title||b.name||b.type||'');if(/워밍업|준비/.test(t))warm=b;if(/메인/.test(t))main=b;if(/보조|액세서리/.test(t))aux=b;if(/마무리|정리|쿨/.test(t))cool=b});
if(main){var moved=main.exercises.filter(function(e){return /흉추|네발기기|몬스터 워크|캣카우|가동성|활성화/.test(e.name)});if(moved.length){main.exercises=main.exercises.filter(function(e){return moved.indexOf(e)<0});if(!warm){warm={title:'워밍업',exercises:[]};data.blocks.unshift(warm)}warm.exercises=warm.exercises.concat(moved)}}
if(!main){main={title:'메인운동',exercises:[]};data.blocks.splice(warm?1:0,0,main)}if(!aux){aux={title:'보조·기능운동',exercises:[]};data.blocks.push(aux)}if(!cool){cool={title:'마무리',exercises:[]};data.blocks.push(cool)}
var names={};data.blocks.forEach(function(b){b.exercises.forEach(function(e){names[String(e.name||'').replace(/\s+/g,'')]=1;if(!e.cue||/^(RPE\s*[\d.]+|소요시간\s*\d+분?)$/.test(String(e.cue).trim())){e.cue='통증 없이 일정한 속도로, 자세가 무너지면 세트를 멈춰.';e.point=e.cue}})});
function fill(block,items,min){for(var i=0;i<items.length&&block.exercises.length<min;i++){if(!names[items[i].name.replace(/\s+/g,'')]){block.exercises.push(JSON.parse(JSON.stringify(items[i])));names[items[i].name.replace(/\s+/g,'')]=1}}}
fill(main,MAIN,2);fill(aux,AUX,2);fill(cool,COOL,1);
var gn=(Array.isArray(data.guidanceNotes)?data.guidanceNotes:[]).concat(notes).flatMap(function(s){return String(s||'').split(/\n|(?=오늘 예상 RPE)|(?=이번 주 목표)|(?=오늘 역할)|(?=중단 신호)/)}).map(cleanNote).filter(function(s){return s&&!/영양/.test(s)});
data.guidanceNotes=Array.from(new Set(gn)).slice(0,4);
if(data.expectedRpe!=null&&Number(data.expectedRpe)<5)data.expectedRpe=7;
data.totalMinutes=data.blocks.reduce(function(a,b){return a+b.exercises.reduce(function(x,e){return x+(Number(e.minutes)||0)},0)},0);return data}
var __origFinal=buildStructuredPhysicalLocal;buildStructuredPhysicalLocal=function(prompt,reply,mode){return sanitize(__origFinal(prompt,reply,mode))};
if(typeof formatPhysicalTextLocal==='function'){var __origFmt=formatPhysicalTextLocal;formatPhysicalTextLocal=function(data){sanitize(data);return String(__origFmt(data)||'').split('\n').filter(function(line){return !/^영양/.test(line.trim())}).map(cleanNote).join('\n')}}})();
