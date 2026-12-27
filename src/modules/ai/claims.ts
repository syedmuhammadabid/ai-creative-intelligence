import type { Report } from "../creatives/creative.service.js";

// Check common English claims against the exact selection, before display rounding.
// These rules are intentionally conservative and do not establish factuality of arbitrary prose.
function normalized(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{P}\s]+/gu, " ")
    .trim();
}
export function promisesOutcome(text: string) {
  const s = normalized(text);
  return /\b(?:guarantee(?:s|d)?|risk free|cannot fail|surefire|certain to|proven to|will (?:always |definitely )?(?:outperform|beat|deliver|increase|boost|double|convert|drive|generate|improve|reduce|lower))\b/.test(
    s.replace(
      /\b(?:no|not|cannot|never|does not|do not|without) (?:a )?guarantee(?:s|d)?\b/g,
      "",
    ),
  );
}

export function contradicts(text: string, rows: Report["creatives"]) {
  const met = rows.filter(
    (r) =>
      r.classification === "winning" ||
      r.classification === "scaling_opportunity",
  ).length;
  const exceeded = rows.filter(
    (r) =>
      r.roas !== null &&
      r.cpa !== null &&
      r.roas > r.thresholds.targetRoas &&
      r.cpa < r.thresholds.targetCpa,
  ).length;
  const weak = rows.filter(
    (r) => r.classification === "underperforming",
  ).length;
  const purchases = rows.some((r) => r.purchases > 0);
  return text.split(/[.!?;\n]/).some((sentence) => {
    const s = normalized(sentence);
    const subject =
      /\b(?:all|every|each|both|entire)\b.{0,35}\b(?:ads?|creatives?|campaigns?|portfolio|selection|assets?)\b|\b(?:creatives|ads) (?:all|each)\b/.test(
        s,
      );
    const passing = /\b(?:exceed(?:s|ed)?|beat|surpass(?:ed|es)?)\b/.test(s)
      ? exceeded
      : met;
    const success =
      /\b(?:met|meet|meets|exceed(?:s|ed)?|beat|hit|clear(?:ed|s)?|surpass(?:ed|es)?|achiev(?:ed|es))\b.{0,32}\b(?:goals?|targets?|thresholds?|benchmarks?)\b|\b(?:winners?|winning)\b/.test(
        s,
      );
    const failure = /\b(?:missed|failed|underperform(?:ed|ing|s|ers)?)\b/.test(
      s,
    );
    if (/\bnot (?:all|every|both|each)\b/.test(s))
      return (
        (success && passing === rows.length) ||
        (failure && weak === rows.length)
      );
    if (
      subject &&
      ((success && passing !== rows.length) ||
        (failure && weak !== rows.length))
    )
      return true;
    if (
      /\b(?:no|none of the) (?:ads?|creatives?|campaigns?)\b/.test(s) &&
      ((success && passing > 0) || (failure && weak > 0))
    )
      return true;
    return (
      purchases &&
      /\b(?:no|zero) (?:purchases|orders|sales|conversions)\b/.test(s)
    );
  });
}
