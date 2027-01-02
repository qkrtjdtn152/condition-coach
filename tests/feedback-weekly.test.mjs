import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const match = html.match(/<script id="cc-feedback-weekly">([\s\S]*?)<\/script>/);
assert.ok(match, 'cc-feedback-weekly script exists');
const sandbox = { window: {}, console };
vm.runInNewContext(match[1], sandbox);
const api = sandbox.window.__ccFeedbackWeekly;
assert.ok(api, 'api exposed');
let result = api.toggleFeedbackData([], { date: '2027-01-02', exercise: '스쿼트', reaction: 'good' });
assert.equal(result.selected, 'good');
assert.equal(result.list.length, 1);
result = api.toggleFeedbackData(result.list, { date: '2027-01-02', exercise: '스쿼트', reaction: 'good' });
assert.equal(result.selected, null, 'same tap cancels');
assert.equal(result.list.length, 0);
result = api.toggleFeedbackData(result.list, { date: '2027-01-02', exercise: '스쿼트', reaction: 'discomfort' });
const prompt = api.feedbackPromptText(result.list, '2027-01-02');
assert.match(prompt, /선수 피드백·코치 기억/);
assert.match(prompt, /통증 기록으로 단정하지 말고/);
const weekly = api.computeWeeklyAdaptation({
  sessions: [
    { date: '2027-01-01', type: '근력', rpe: 8, completed: true },
    { date: '2027-01-02', type: '근력', rpe: 7, completed: true }
  ],
  exerciseFeedback: [
    { date: '2026-12-30', exercise: '스쿼트', reaction: 'good' },
    { date: '2027-01-02', exercise: '스쿼트', reaction: 'good' },
    { date: '2027-01-02', exercise: '로우', reaction: 'noequip' }
  ],
  lastPhysicalData: {
    date: '2027-01-02',
    prediction: { expectedRpe: 6 },
    structuredSession: { blocks: [{ exercises: [{ name: '스쿼트' }, { name: '푸시업' }] }] }
  }
}, '2027-01-02');
assert.equal(weekly.baseline, false);
assert.equal(weekly.sessionCount, 2);
assert.ok(weekly.abilities.includes('하체'));
assert.ok(weekly.abilities.includes('상체 밀기'));
assert.equal(weekly.anchor.exercise, '스쿼트');
assert.equal(weekly.rpe.expected, 6);
assert.equal(weekly.rpe.actual, 7);
assert.equal(weekly.rpe.diff, 1);
assert.ok(weekly.down.some((line) => line.includes('장비 없는 대체')));
const empty = api.computeWeeklyAdaptation({}, '2027-01-02');
assert.equal(empty.baseline, true, 'insufficient data stays baseline');
assert.equal(empty.rpe, null);
console.log('feedback-weekly: ok');
