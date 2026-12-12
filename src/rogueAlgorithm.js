export function calculateRogueScore(item) {
  const hoursElapsed = Math.max(0, (Date.now() - item.createdAt) / 3600000);
  const wd = 0.2;
  const qualityRatio = item.approvals / (item.downloads + 10);
  const baseImpulse =
    (item.downloads * wd + item.weightedApprovals) /
    Math.pow(hoursElapsed + 2, 1.5);
  const sentimentMultiplier = Math.max(
    0.2,
    1 + item.sentimentPos - item.sentimentNeg,
  );
  const rawScore =
    baseImpulse *
    qualityRatio *
    sentimentMultiplier *
    item.retentionFactor *
    100;

  return Number(rawScore.toFixed(2));
}

export function analyzeSentiment(text) {
  const normalizedText = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const posWords = [
    'fluido',
    'balanceado',
    'bueno',
    'excelente',
    'estable',
    'competitivo',
    'limpio',
    'increible',
    'brutal',
    'rapido',
  ];
  const negWords = [
    'lag',
    'roto',
    'bug',
    'malo',
    'lento',
    'aburrido',
    'desbalanceado',
    'caidas',
    'fps bajos',
  ];
  let pos = 0;
  let neg = 0;

  posWords.forEach((word) => {
    if (normalizedText.includes(word)) pos += 0.25;
  });
  negWords.forEach((word) => {
    if (normalizedText.includes(word)) neg += 0.3;
  });

  return { pos, neg };
}
