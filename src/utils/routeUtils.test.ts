import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveAppRoute,
  resolveJourneyTabFromHash,
  validateNewAdminPassword,
} from './routeUtils.ts';

test('resolveAppRoute routes /admin and /admin/ strictly to admin and everything else to journey', () => {
  assert.equal(resolveAppRoute('/admin'), 'admin');
  assert.equal(resolveAppRoute('/admin/'), 'admin');
  assert.equal(resolveAppRoute('/'), 'journey');
  assert.equal(resolveAppRoute(''), 'journey');
  assert.equal(resolveAppRoute('/leaderboard'), 'journey');
  assert.equal(resolveAppRoute('/admin/settings'), 'journey');
});

test('resolveJourneyTabFromHash maps valid hashes and falls back to overview', () => {
  assert.equal(resolveJourneyTabFromHash('#donate'), 'donate');
  assert.equal(resolveJourneyTabFromHash('#support'), 'donate');
  assert.equal(resolveJourneyTabFromHash('#leaderboard'), 'leaderboard');
  assert.equal(resolveJourneyTabFromHash('#supporters'), 'leaderboard');
  assert.equal(resolveJourneyTabFromHash('#kahani'), 'story');
  assert.equal(resolveJourneyTabFromHash('#story'), 'story');
  assert.equal(resolveJourneyTabFromHash('#unknown'), 'overview');
  assert.equal(resolveJourneyTabFromHash(''), 'overview');
});

test('validateNewAdminPassword enforces length bounds and confirmation match', () => {
  assert.equal(validateNewAdminPassword('12', '12').valid, false);
  assert.equal(validateNewAdminPassword('1234', '5678').valid, false);
  assert.equal(validateNewAdminPassword('a'.repeat(65), 'a'.repeat(65)).valid, false);
  assert.equal(validateNewAdminPassword('9876', '9876').valid, true);
  assert.equal(validateNewAdminPassword('MySafePass!1', 'MySafePass!1').valid, true);
});
