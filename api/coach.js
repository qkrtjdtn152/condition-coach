export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'Vercel 환경변수에 GEMINI_API_KEY가 설정되지 않았습니다.' });
  }

  try {
    const { prompt } = req.body;
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: "너는 10년 차 프로축구 전담 S&C(피지컬) 코치다. 주어진 제외/대체 규칙과 데이터 현황을 절대 어기지 말고, 긴 줄글 대신 간결한 카드 형식(`### 소제목`, `- **종목명** | 세트×횟수 | 권장 kg(%1RM) | RPE`)으로만 답해라."
            }]
          },
          generationConfig: {
            temperature: 0.3
          },
          contents: [{ parts: [{ text: prompt }] }]
        })
      }
    );

    const data = await response.json();

    // 구글 API가 에러를 준 경우, 실제 에러 메시지를 그대로 반환
    if (!response.ok || data.error) {
      return res.status(response.status || 500).json({
        error: data?.error?.message || JSON.stringify(data)
      });
    }

    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!reply) {
      return res.status(500).json({
        error: '빈 응답이 왔습니다: ' + JSON.stringify(data)
      });
    }

    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
