// coach.js — 세션 가이드 렌더링 + 동작 영상 링크 복구

const EXERCISE_VIDEO_MAP = {
  '90/90 히프 모빌리티': 'https://www.youtube.com/results?search_query=90+90+hip+mobility',
  '밴드 레그 컬': 'https://www.youtube.com/results?search_query=banded+leg+curl',
  '버드 독': 'https://www.youtube.com/results?search_query=bird+dog+exercise',
  '글루트 브릿지': 'https://www.youtube.com/results?search_query=glute+bridge+exercise',
  '힙 쓰러스트': 'https://www.youtube.com/results?search_query=hip+thrust+form',
  '노르딕 햄스트링': 'https://www.youtube.com/results?search_query=nordic+hamstring+curl',
  '사이드 플랭크': 'https://www.youtube.com/results?search_query=side+plank+form',
  '데드 버그': 'https://www.youtube.com/results?search_query=dead+bug+exercise',
  '코펜하겐 플랭크': 'https://www.youtube.com/results?search_query=copenhagen+plank',
  '박스 점프': 'https://www.youtube.com/results?search_query=box+jump+technique',
  '메디신볼 슬램': 'https://www.youtube.com/results?search_query=medicine+ball+slam'
};

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getExerciseVideoUrl(line = '') {
  const normalized = String(line).trim();
  if (!normalized) return null;

  const matchedKey = Object.keys(EXERCISE_VIDEO_MAP).find((key) =>
    normalized.includes(key)
  );
  if (matchedKey) {
    return EXERCISE_VIDEO_MAP[matchedKey];
  }

  // "90/90 히프 모빌리티 | 3세트×각 8회 | RPE 5 | ..." 형태에서 종목명만 추출
  const candidate = normalized
    .split('|')[0]
    .replace(/^[•\-*·\d.)\s]+/, '')
    .trim();

  const hasWorkoutPattern =
    normalized.includes('|') ||
    /(세트|회|초|분|RPE|모빌리티|스트레치|컬|프레스|스쿼트|런지|플랭크|드릴|점프|브릿지|쓰러스트|로우|풀업|카프|밸런스)/.test(
      candidate
    );

  if (!hasWorkoutPattern || candidate.length < 2) {
    return null;
  }

  return `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `${candidate} 운동 자세`
  )}`;
}

function renderCoachGuide(container, replyText = '') {
  if (!container) return;

  const lines = String(replyText || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (!lines.length) {
    container.innerHTML = '<p class="coach-empty">표시할 세션 가이드가 없습니다.</p>';
    return;
  }

  const html = lines
    .map((line) => {
      const cleanLine = line.replace(/^[•\-*·\d.)\s]+/, '').trim();
      const videoUrl = getExerciseVideoUrl(line);

      const videoButton = videoUrl
        ? `<a class="video-link-btn" href="${escapeHtml(
            videoUrl
          )}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(
            cleanLine
          )} 동작 영상 보기">영상</a>`
        : '';

      return `
        <div class="coach-line-item${videoUrl ? ' has-video' : ''}">
          <span class="coach-line-text">${escapeHtml(cleanLine)}</span>
          ${videoButton}
        </div>
      `;
    })
    .join('');

  container.innerHTML = `<div class="coach-guide-list">${html}</div>`;
}

async function requestCoachGuidance({ prompt, mode = 'offseason', container, onSuccess, onError }) {
  try {
    if (container) {
      container.innerHTML = '<p class="coach-loading">코칭 가이드를 불러오는 중...</p>';
    }

    const res = await fetch('/api/coach', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, mode })
    });

    const data = await res.json();
    if (!res.ok || !data?.reply) {
      throw new Error(data?.error || `요청 실패 (${res.status})`);
    }

    renderCoachGuide(container, data.reply);
    if (typeof onSuccess === 'function') {
      onSuccess(data);
    }
  } catch (err) {
    const message = err?.message || '코칭 생성 중 오류가 발생했습니다.';
    if (container) {
      container.innerHTML = `<p class="coach-error">${escapeHtml(message)}</p>`;
    }
    if (typeof onError === 'function') {
      onError(err);
    }
  }
}

export {
  EXERCISE_VIDEO_MAP,
  getExerciseVideoUrl,
  renderCoachGuide,
  requestCoachGuidance
};
