import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMilestones,
  buildShareMessage,
  buildUpiAppLinks,
  buildUpiDeepLink,
  calculateCurrentDay,
  calculateJourneyProgress,
  createDefaultSettings,
  createFirstDonorRecord,
  deserializePendingQr,
  formatCountdown,
  formatInr,
  generateOrderId,
  getIsoDateDaysAgo,
  getLeaderboardHighlights,
  mergeDonationsWithFirstDonor,
  parseQuickAmounts,
  serializePendingQr,
  sortLeaderboard,
  validateAmount,
  validateSubmission,
} from './journeyMath';

test('default settings place today on Day 4 of 60 and increment on subsequent days', () => {
  const today = new Date(2026, 11, 21);
  const settings = createDefaultSettings(today);
  assert.equal(settings.startDate, '2026-12-18');
  assert.equal(settings.paymentMode, 'direct_upi');
  assert.equal(calculateCurrentDay(settings.startDate, 60, today), 4);

  const tomorrow = new Date(2026, 11, 22);
  assert.equal(calculateCurrentDay(settings.startDate, 60, tomorrow), 5);

  const day70 = new Date(2027, 2, 10);
  assert.equal(calculateCurrentDay(settings.startDate, 60, day70), 60);
});

test('getIsoDateDaysAgo handles month boundaries cleanly', () => {
  const mar2 = new Date(2026, 2, 2);
  assert.equal(getIsoDateDaysAgo(3, mar2), '2026-02-27');
});

test('generateOrderId and formatCountdown produce valid YouPI-PG style refs and timers', () => {
  const orderId = generateOrderId(4, 1766340000123);
  assert.ok(orderId.startsWith('SAFAR-D4-00123'));
  assert.equal(formatCountdown(600_000), '10:00');
  assert.equal(formatCountdown(65_200), '01:06');
  assert.equal(formatCountdown(-500), '00:00');
});

test('buildMilestones scales cleanly to target and marks reached/next accurately', () => {
  const list = buildMilestones(5200, 25000);
  assert.equal(list.length, 4);
  assert.equal(list[0].reached, true); // 1000
  assert.equal(list[1].reached, true); // 5000
  assert.equal(list[2].isNext, true);  // 12500
  assert.equal(list[3].amount, 25000);
});

test('calculateJourneyProgress computes confirmed sum, offset, remaining, and daily pace', () => {
  const today = new Date(2026, 11, 21);
  const settings = createDefaultSettings(today);
  settings.offlineOffsetAmount = 100;

  const donations = [
    createFirstDonorRecord(),
    {
      ...createFirstDonorRecord(),
      id: 'd2',
      donorName: 'Aarav',
      amount: 499,
      status: 'confirmed' as const,
      isFirstDonor: false,
    },
    {
      ...createFirstDonorRecord(),
      id: 'd3',
      donorName: 'Pending User',
      amount: 5000,
      status: 'pending' as const,
      isFirstDonor: false,
    },
  ];

  const progress = calculateJourneyProgress(settings, donations, today);
  assert.equal(progress.currentDay, 4);
  assert.equal(progress.daysLeft, 56);
  assert.equal(progress.raisedAmount, 600);
  assert.equal(progress.remainingAmount, 24400);
  assert.equal(progress.supporterCount, 2);
  assert.equal(progress.dailyRequiredPace, Math.ceil(24400 / 57));
});

test('buildUpiDeepLink includes tr= orderId and buildUpiAppLinks maps all major UPI apps', () => {
  const uri = buildUpiDeepLink({
    upiId: 'creator@okaxis',
    payeeName: '60 Din Ka Safar',
    amount: 251,
    note: 'Day 4 Support',
    orderId: 'SAFAR-D4-12345ABC',
  });
  assert.ok(uri.startsWith('upi://pay?'));
  assert.ok(uri.includes('pa=creator%40okaxis'));
  assert.ok(uri.includes('am=251'));
  assert.ok(uri.includes('tr=SAFAR-D4-12345ABC'));

  const apps = buildUpiAppLinks(uri);
  assert.ok(apps.gpay.startsWith('tez://upi/pay?'));
  assert.ok(apps.phonepe.startsWith('phonepe://pay?'));
  assert.ok(apps.paytm.startsWith('paytmmp://pay?'));
  assert.ok(apps.bhim.startsWith('upi://pay?'));
});

test('validateAmount rejects invalid inputs and accepts positive numbers', () => {
  assert.equal(validateAmount('').ok, false);
  assert.equal(validateAmount('0').ok, false);
  assert.equal(validateAmount('-50').ok, false);
  assert.equal(validateAmount('₹1,001').ok, true);
  assert.equal(validateAmount('₹1,001').value, 1001);
});

test('validateSubmission validates name, reference ID, and message length', () => {
  assert.equal(
    validateSubmission({ donorName: 'A', referenceId: '123456', message: '', amount: 51 }).ok,
    false
  );
  assert.equal(
    validateSubmission({ donorName: 'Rohan', referenceId: '12', message: '', amount: 51 }).ok,
    false
  );
  assert.equal(
    validateSubmission({
      donorName: 'Rohan Sharma',
      referenceId: '435612349876',
      message: 'Keep going bhai!',
      amount: 101,
    }).ok,
    true
  );
});

test('mergeDonationsWithFirstDonor pins Vikrant when absent and avoids duplicates when in DB', () => {
  const mergedEmpty = mergeDonationsWithFirstDonor([]);
  assert.equal(mergedEmpty.length, 1);
  assert.equal(mergedEmpty[0].donorName, 'Vikrant Rajendra Sonawane');
  assert.equal(mergedEmpty[0].amount, 1);

  const dbFirst = { ...createFirstDonorRecord(), isLocalSeed: false, amount: 1 };
  const mergedWithDb = mergeDonationsWithFirstDonor([dbFirst]);
  assert.equal(mergedWithDb.length, 1);
  assert.equal(mergedWithDb[0].isLocalSeed, false);
});

test('sortLeaderboard ranks confirmed donations highest first and excludes pending', () => {
  const first = createFirstDonorRecord();
  const list = sortLeaderboard([
    first,
    { ...first, id: 'p1', amount: 9999, status: 'pending', isFirstDonor: false },
    { ...first, id: 'c2', donorName: 'Priya', amount: 501, status: 'confirmed', isFirstDonor: false },
    { ...first, id: 'c3', donorName: 'Karan', amount: 251, status: 'confirmed', isFirstDonor: false },
  ]);
  assert.equal(list.length, 3);
  assert.equal(list[0].donorName, 'Priya');
  assert.equal(list[1].donorName, 'Karan');
  assert.equal(list[2].donorName, 'Vikrant Rajendra Sonawane');
});

test('sortLeaderboard merges repeat confirmed donations from the same donor into one entry', () => {
  const base = createFirstDonorRecord();
  const list = sortLeaderboard([
    base,
    { ...base, id: 'h1', donorName: 'HIMANSHU RAJ', amount: 1.99, dayNumber: 3, dateLabel: '22 December', isFirstDonor: false },
    { ...base, id: 'h2', donorName: ' himanshu  raj ', amount: 7, dayNumber: 4, dateLabel: '23 December', isFirstDonor: false },
    { ...base, id: 'p1', donorName: 'HIMANSHU RAJ', amount: 100, status: 'pending', isFirstDonor: false },
  ]);
  assert.equal(list.length, 2);
  assert.equal(list[0].donorName, 'HIMANSHU RAJ');
  assert.equal(list[0].amount, 8.99);
  assert.equal(list[0].dayNumber, 4);
  assert.equal(list[0].dateLabel, '23 December');

  const today = new Date(2026, 11, 24);
  const settings = createDefaultSettings(today);
  const progress = calculateJourneyProgress(settings, [
    base,
    { ...base, id: 'h1', donorName: 'HIMANSHU RAJ', amount: 1.99, dayNumber: 3, isFirstDonor: false },
    { ...base, id: 'h2', donorName: 'HIMANSHU RAJ', amount: 7, dayNumber: 4, isFirstDonor: false },
  ], today);
  assert.equal(progress.raisedAmount, 9.99);
  assert.equal(progress.supporterCount, 2);
});

test('getLeaderboardHighlights detects when a confirmed donor overtakes the first donor', () => {
  const first = createFirstDonorRecord();

  const initial = getLeaderboardHighlights([first]);
  assert.equal(initial.hasNewTopDonor, false);
  assert.equal(initial.topDonor?.id, first.id);

  // Pending larger donation must NOT overtake yet
  const withPending = getLeaderboardHighlights([
    first,
    { ...first, id: 'p1', donorName: 'Waiter', amount: 500, status: 'pending', isFirstDonor: false },
  ]);
  assert.equal(withPending.hasNewTopDonor, false);
  assert.equal(withPending.topDonor?.id, first.id);

  // Confirmed larger donation overtakes Vikrant as #1 Top Supporter
  const overtaken = getLeaderboardHighlights([
    first,
    { ...first, id: 'c1', donorName: 'Ananya', amount: 251, status: 'confirmed', isFirstDonor: false },
    { ...first, id: 'c2', donorName: 'Rohan', amount: 51, status: 'confirmed', isFirstDonor: false },
  ]);
  assert.equal(overtaken.hasNewTopDonor, true);
  assert.equal(overtaken.topDonor?.donorName, 'Ananya');
  assert.equal(overtaken.firstDonor.donorName, 'Vikrant Rajendra Sonawane');
  assert.equal(overtaken.sorted[0].donorName, 'Ananya');
  assert.equal(overtaken.sorted[2].donorName, 'Vikrant Rajendra Sonawane');

  // Confirmed equal amount keeps first donor tied at #1 without claiming overtake
  const tied = getLeaderboardHighlights([
    first,
    { ...first, id: 't1', donorName: 'Sameer', amount: 1, status: 'confirmed', isFirstDonor: false },
  ]);
  assert.equal(tied.hasNewTopDonor, false);
});

test('pending QR localStorage serializer round-trips with orderId and expiresAtMs', () => {
  const session = {
    orderId: 'SAFAR-D4-99999XYZ',
    amount: 101,
    upiId: 'test@upi',
    payeeName: '60 Din Ka Safar',
    note: 'Support',
    upiUri: 'upi://pay?pa=test%40upi&pn=60&am=101&cu=INR&tr=SAFAR-D4-99999XYZ',
    createdAtIso: '2026-12-21T10:00:00.000Z',
    expiresAtMs: 1766340600000,
    referenceId: '435611223344',
    donorName: 'Rohan',
    message: 'All the best!',
  };
  const restored = deserializePendingQr(serializePendingQr(session));
  assert.deepEqual(restored, session);
  assert.equal(deserializePendingQr('{bad json'), null);
  assert.equal(deserializePendingQr(JSON.stringify({ amount: -1, upiUri: 'https://evil' })), null);
});

test('parseQuickAmounts deduplicates, clamps, and falls back when empty', () => {
  assert.deepEqual(parseQuickAmounts('51, 101, 101, -5, 501'), [51, 101, 501]);
  assert.deepEqual(parseQuickAmounts('abc, 0'), [51, 101, 251, 501]);
});

test('formatInr and buildShareMessage format Indian currency and replace tokens', () => {
  assert.equal(formatInr(25000), '₹25,000');
  assert.equal(formatInr(2.01), '₹2.01');
  assert.equal(formatInr(1.99), '₹1.99');
  assert.equal(formatInr(2), '₹2');
  assert.equal(formatInr(2.01 + 1.99 + 2 + 1), '₹7');
  const today = new Date(2026, 11, 21);
  const settings = createDefaultSettings(today);
  const progress = calculateJourneyProgress(settings, [createFirstDonorRecord()], today);
  const msg = buildShareMessage(settings.shareTemplate, progress);
  assert.ok(msg.includes('Day 4/60'));
  assert.ok(msg.includes('₹1'));
});
