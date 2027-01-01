/**
 * Normalize a string for fuzzy comparison: lowercase, trimmed, single spaces.
 */
function normalizeText(str: string): string {
  return str.toLowerCase().trim().replace(/\s+/g, " ");
}

/**
 * Extract significant words (> 2 chars) from an already-normalized string.
 */
function extractSignificantWords(normalized: string): string[] {
  if (normalized.length === 0) return [];
  const words = normalized.split(" ");
  const significant: string[] = [];
  for (let i = 0; i < words.length; i++) {
    if (words[i].length > 2) {
      significant.push(words[i]);
    }
  }
  return significant;
}

/**
 * Calculate Levenshtein distance between two strings using O(min(m, n)) space
 * and common prefix/suffix trimming.
 */
function levenshteinDistance(str1: string, str2: string): number {
  if (str1 === str2) return 0;

  let start = 0;
  let end1 = str1.length;
  let end2 = str2.length;

  // Strip common prefix
  while (
    start < end1 &&
    start < end2 &&
    str1.charCodeAt(start) === str2.charCodeAt(start)
  ) {
    start++;
  }

  // Strip common suffix
  while (
    end1 > start &&
    end2 > start &&
    str1.charCodeAt(end1 - 1) === str2.charCodeAt(end2 - 1)
  ) {
    end1--;
    end2--;
  }

  const len1 = end1 - start;
  const len2 = end2 - start;
  if (len1 === 0) return len2;
  if (len2 === 0) return len1;

  // Ensure the DP row uses the shorter string length
  const a = len1 <= len2 ? str1 : str2;
  const b = len1 <= len2 ? str2 : str1;
  const shortLen = len1 <= len2 ? len1 : len2;
  const longLen = len1 <= len2 ? len2 : len1;

  const row = new Uint32Array(shortLen + 1);
  for (let j = 0; j <= shortLen; j++) {
    row[j] = j;
  }

  for (let i = 1; i <= longLen; i++) {
    const bChar = b.charCodeAt(start + i - 1);
    let prevDiag = row[0];
    row[0] = i;

    for (let j = 1; j <= shortLen; j++) {
      const temp = row[j];
      if (a.charCodeAt(start + j - 1) === bChar) {
        row[j] = prevDiag;
      } else {
        const del = temp + 1;
        const ins = row[j - 1] + 1;
        const sub = prevDiag + 1;
        row[j] = Math.min(del, ins, sub);
      }
      prevDiag = temp;
    }
  }

  return row[shortLen];
}

/**
 * Calculate similarity score between two already-normalized strings (0-1).
 */
export function calculateNormalizedSimilarity(
  normalized1: string,
  normalized2: string,
): number {
  if (normalized1 === normalized2) return 1;
  if (normalized1.length === 0 || normalized2.length === 0) return 0;

  const distance = levenshteinDistance(normalized1, normalized2);
  const maxLength = Math.max(normalized1.length, normalized2.length);

  return 1 - distance / maxLength;
}

/**
 * Calculate similarity score between two strings (0-1, where 1 is identical)
 */
export function calculateSimilarity(str1: string, str2: string): number {
  return calculateNormalizedSimilarity(
    normalizeText(str1),
    normalizeText(str2),
  );
}

/**
 * Check if two pre-extracted word lists share a substantial word match.
 */
function hasSubstantialWordMatch(words1: string[], words2: string[]): boolean {
  if (words1.length === 0 || words2.length === 0) return false;
  for (let i = 0; i < words1.length; i++) {
    const word1 = words1[i];
    for (let j = 0; j < words2.length; j++) {
      const word2 = words2[j];
      if (word2.includes(word1) || word1.includes(word2)) {
        return true;
      }
    }
  }
  return false;
}

export interface MatchCandidate {
  id: string;
  name: string;
}

export interface MatchResult {
  candidateId: string;
  candidateName: string;
  confidence: number;
}

interface PreparedCandidate {
  id: string;
  name: string;
  normalized: string;
  words: string[];
}

function scorePreparedCandidate(
  receiptNormalized: string,
  receiptWords: string[],
  candidate: PreparedCandidate,
): number {
  let score = calculateNormalizedSimilarity(
    receiptNormalized,
    candidate.normalized,
  );
  if (hasSubstantialWordMatch(receiptWords, candidate.words)) {
    score = Math.min(1, score + 0.2);
  }
  return score;
}

/**
 * Find the best match for a receipt item name among order items
 */
export function findBestMatch(
  receiptItemName: string,
  candidates: MatchCandidate[],
): MatchResult | null {
  if (candidates.length === 0) return null;

  const receiptNormalized = normalizeText(receiptItemName);
  const receiptWords = extractSignificantWords(receiptNormalized);

  let bestMatch: MatchResult | null = null;
  let highestScore = 0;

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i];
    const candidateNormalized = normalizeText(candidate.name);
    let score = calculateNormalizedSimilarity(
      receiptNormalized,
      candidateNormalized,
    );

    if (
      hasSubstantialWordMatch(
        receiptWords,
        extractSignificantWords(candidateNormalized),
      )
    ) {
      score = Math.min(1, score + 0.2);
    }

    if (score > highestScore) {
      highestScore = score;
      bestMatch = {
        candidateId: candidate.id,
        candidateName: candidate.name,
        confidence: score,
      };
    }
  }

  // Only return matches with reasonable confidence
  if (bestMatch && bestMatch.confidence >= 0.3) {
    return bestMatch;
  }

  return null;
}

/**
 * Auto-match receipt items to order items
 */
export function autoMatchReceiptItems(
  receiptItems: Array<{
    name: string;
    quantity: number;
    priceInCents: number | null;
  }>,
  orderItems: Array<{
    id: string;
    text: string;
    userName: string;
  }>,
): Array<{
  id: string;
  receiptItem: {
    name: string;
    quantity: number;
    priceInCents: number | null;
  };
  matchedOrderItemId: string | null;
  matchedItemName: string | null;
  matchedUserName: string | null;
  confidence: number;
}> {
  // Pre-normalize order items once instead of on every receipt item comparison
  const preparedCandidates: Array<PreparedCandidate & { userName: string }> =
    orderItems.map((oi) => {
      const normalized = normalizeText(oi.text);
      return {
        id: oi.id,
        name: oi.text,
        userName: oi.userName,
        normalized,
        words: extractSignificantWords(normalized),
      };
    });

  // Track which order items have been matched
  const matchedOrderItemIds = new Set<string>();

  return receiptItems.map((receiptItem, index) => {
    const id = `receipt-item-${index}`;
    const receiptNormalized = normalizeText(receiptItem.name);
    const receiptWords = extractSignificantWords(receiptNormalized);

    let bestCandidate: (PreparedCandidate & { userName: string }) | null = null;
    let highestScore = 0;

    for (let i = 0; i < preparedCandidates.length; i++) {
      const candidate = preparedCandidates[i];
      if (matchedOrderItemIds.has(candidate.id)) continue;

      const score = scorePreparedCandidate(
        receiptNormalized,
        receiptWords,
        candidate,
      );

      if (score > highestScore) {
        highestScore = score;
        bestCandidate = candidate;
      }
    }

    if (bestCandidate && highestScore >= 0.3) {
      matchedOrderItemIds.add(bestCandidate.id);
      return {
        id,
        receiptItem,
        matchedOrderItemId: bestCandidate.id,
        matchedItemName: bestCandidate.name,
        matchedUserName: bestCandidate.userName,
        confidence: highestScore,
      };
    }

    return {
      id,
      receiptItem,
      matchedOrderItemId: null,
      matchedItemName: null,
      matchedUserName: null,
      confidence: 0,
    };
  });
}
