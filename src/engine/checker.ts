export type CheckStatus = 'correct' | 'almost' | 'incorrect';

export type AlmostReason = 'case' | 'umlaut' | 'case_and_umlaut';

export interface SingleCheckResult {
  status: CheckStatus;
  reason?: AlmostReason;
  warning?: string;
  expected: string;
  userAnswer: string;
}

export interface FillBlankCheckResult {
  status: CheckStatus;
  blanks: SingleCheckResult[];
  warning?: string;
  expected: string;
}

const WARNING_MESSAGES: Record<AlmostReason, string> = {
  case: 'Presque : attention à la majuscule',
  umlaut: "Presque : attention à l'Umlaut / ß",
  case_and_umlaut: "Presque : attention à la majuscule et à l'Umlaut",
};

export function normalizeBasic(input: string): string {
  return input
    .trim()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/g, '')
    .trim();
}

export function foldUmlauts(input: string): string {
  return input
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/Ä/g, 'A')
    .replace(/Ö/g, 'O')
    .replace(/Ü/g, 'U')
    .replace(/ß/g, 'ss');
}

export function checkSingleAnswer(
  userInput: string,
  acceptedAnswers: string[]
): SingleCheckResult {
  const cleanUser = normalizeBasic(userInput);
  const fallbackExpected = acceptedAnswers[0] ?? '';

  if (cleanUser.length === 0) {
    return {
      status: 'incorrect',
      expected: fallbackExpected,
      userAnswer: userInput,
    };
  }

  for (const ans of acceptedAnswers) {
    if (cleanUser === normalizeBasic(ans)) {
      return {
        status: 'correct',
        expected: ans,
        userAnswer: userInput,
      };
    }
  }

  const lowerUser = cleanUser.toLowerCase();
  for (const ans of acceptedAnswers) {
    const cleanAns = normalizeBasic(ans);
    if (lowerUser === cleanAns.toLowerCase()) {
      return {
        status: 'almost',
        reason: 'case',
        warning: WARNING_MESSAGES.case,
        expected: ans,
        userAnswer: userInput,
      };
    }
  }

  const foldedUser = foldUmlauts(cleanUser);
  for (const ans of acceptedAnswers) {
    const foldedAns = foldUmlauts(normalizeBasic(ans));
    if (foldedUser === foldedAns) {
      return {
        status: 'almost',
        reason: 'umlaut',
        warning: WARNING_MESSAGES.umlaut,
        expected: ans,
        userAnswer: userInput,
      };
    }
  }

  const foldedLowerUser = foldUmlauts(cleanUser).toLowerCase();
  for (const ans of acceptedAnswers) {
    const foldedLowerAns = foldUmlauts(normalizeBasic(ans)).toLowerCase();
    if (foldedLowerUser === foldedLowerAns) {
      return {
        status: 'almost',
        reason: 'case_and_umlaut',
        warning: WARNING_MESSAGES.case_and_umlaut,
        expected: ans,
        userAnswer: userInput,
      };
    }
  }

  return {
    status: 'incorrect',
    expected: fallbackExpected,
    userAnswer: userInput,
  };
}

export function checkFillBlank(
  userInputs: string[],
  acceptedAnswers: string[][]
): FillBlankCheckResult {
  const blanks: SingleCheckResult[] = acceptedAnswers.map((variants, idx) =>
    checkSingleAnswer(userInputs[idx] ?? '', variants)
  );

  let status: CheckStatus = 'correct';
  if (blanks.some((b) => b.status === 'incorrect')) {
    status = 'incorrect';
  } else if (blanks.some((b) => b.status === 'almost')) {
    status = 'almost';
  }

  const uniqueWarnings = Array.from(
    new Set(blanks.map((b) => b.warning).filter((w): w is string => Boolean(w)))
  );

  return {
    status,
    blanks,
    warning: uniqueWarnings.length > 0 ? uniqueWarnings.join(' · ') : undefined,
    expected: blanks.map((b) => b.expected).join(' / '),
  };
}

export function checkReorder(
  selectedTokens: string[],
  acceptedAnswers: string[]
): SingleCheckResult {
  return checkSingleAnswer(selectedTokens.join(' '), acceptedAnswers);
}
