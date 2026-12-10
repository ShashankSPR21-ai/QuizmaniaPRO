/**
 * SuperMemo-2 (SM-2) Spaced Repetition Scheduler
 * quality: 0 = Again, 3 = Hard, 4 = Good, 5 = Easy
 */
export function calculateNextReview(card, quality, examDateStr = null) {
  let repetitions = card.repetitions || 0;
  let easeFactor = card.easeFactor || 2.5;
  let interval = card.interval || 0;

  if (quality < 3) {
    repetitions = 0;
    interval = 1;
  } else {
    if (repetitions === 0) interval = 1;
    else if (repetitions === 1) interval = 4;
    else interval = Math.round(interval * easeFactor);
    repetitions += 1;
  }

  easeFactor = Math.max(
    1.3,
    easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
  );

  // Smart Cram: compress intervals when the exam is close
  if (examDateStr) {
    const examMs = new Date(examDateStr).getTime();
    if (!Number.isNaN(examMs)) {
      const daysLeft = Math.max(1, Math.ceil((examMs - Date.now()) / 86400000));
      if (daysLeft <= 10) {
        interval = Math.max(1, Math.min(interval, Math.floor(daysLeft / 2)));
      }
    }
  }

  const nextReview = new Date();
  nextReview.setDate(nextReview.getDate() + interval);

  return {
    repetitions,
    easeFactor: Number(easeFactor.toFixed(2)),
    interval,
    nextReviewAt: nextReview.toISOString(),
  };
}

// NEW: a card is due if it was never reviewed or its review date has arrived.
export function isCardDue(progress) {
  if (!progress?.nextReviewAt) return true;
  return new Date(progress.nextReviewAt).getTime() <= Date.now();
}
