(function (root, factory) {
  const api = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.CardTrackerComparisonCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function toFinitePositiveNumber(value) {
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return null;
    return num;
  }

  function getCardCpp(card) {
    return toFinitePositiveNumber(card?.cpp) || 1;
  }

  function toEffectiveRate(multiplier, cpp) {
    return Math.round(multiplier * cpp * 1000) / 1000;
  }

  function formatMultiplier(multiplier) {
    const numeric = toFinitePositiveNumber(multiplier);
    if (!numeric) return "0x";
    return `${numeric.toString()}x`;
  }

  function formatEffectiveRate(rate) {
    const numeric = toFinitePositiveNumber(rate);
    if (!numeric) return "0%";
    return `${numeric.toString()}%`;
  }

  function getScoreForCategory(card, category) {
    const rewards = Array.isArray(card?.rewards) ? card.rewards : [];
    const targetCategory = String(category || "").trim().toLowerCase();
    const cpp = getCardCpp(card);

    const direct = rewards.find((reward) => reward.category === targetCategory);
    if (direct) {
      const multiplier = toFinitePositiveNumber(direct.multiplier);
      if (multiplier) {
        return {
          qualifies: true,
          multiplier,
          cpp,
          effectiveRate: toEffectiveRate(multiplier, cpp),
          source: "category match",
        };
      }
    }

    const fallback = rewards.find((reward) => reward.category === "other");
    if (fallback) {
      const multiplier = toFinitePositiveNumber(fallback.multiplier);
      if (multiplier) {
        return {
          qualifies: true,
          multiplier,
          cpp,
          effectiveRate: toEffectiveRate(multiplier, cpp),
          source: "other fallback",
        };
      }
    }

    return {
      qualifies: false,
      multiplier: null,
      cpp,
      effectiveRate: null,
      source: "no match",
    };
  }

  function compareByScoreThenName(left, right) {
    if (left.effectiveRate !== right.effectiveRate) {
      return right.effectiveRate - left.effectiveRate;
    }

    const leftName = (left.card?.name || "").toLowerCase();
    const rightName = (right.card?.name || "").toLowerCase();
    const nameCompare = leftName.localeCompare(rightName);
    if (nameCompare !== 0) {
      return nameCompare;
    }

    const leftId = String(left.card?.id || "").toLowerCase();
    const rightId = String(right.card?.id || "").toLowerCase();
    return leftId.localeCompare(rightId);
  }

  function computeComparisonResults(cards, category) {
    return (Array.isArray(cards) ? cards : [])
      .map((card) => {
        const score = getScoreForCategory(card, category);
        return {
          card,
          multiplier: score.multiplier,
          cpp: score.cpp,
          effectiveRate: score.effectiveRate,
          source: score.source,
          qualifies: score.qualifies,
        };
      })
      .filter((entry) => entry.qualifies)
      .sort(compareByScoreThenName);
  }

  return {
    getCardCpp,
    formatMultiplier,
    formatEffectiveRate,
    getScoreForCategory,
    computeComparisonResults,
  };
});
