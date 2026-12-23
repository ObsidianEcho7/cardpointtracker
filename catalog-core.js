(function (root, factory) {
  const api = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.CardTrackerCatalogCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const CATALOG_SEED = [
    {
      name: "Chase Freedom Unlimited",
      issuer: "Chase",
      network: "Visa",
      notes: "Portal: 5x via Chase Travel.",
      rewards: {
        dining: 3,
        drugstore: 3,
        travel_portal: 5,
        other: 1.5,
      },
    },
    {
      name: "Blue Cash Preferred",
      issuer: "American Express",
      network: "American Express",
      notes: "6% groceries up to $6,000/yr, then 1%.",
      rewards: {
        groceries: 6,
        streaming: 6,
        transit: 3,
        gas: 3,
        other: 1,
      },
    },
    {
      name: "Blue Cash Everyday",
      issuer: "American Express",
      network: "American Express",
      notes: "3% groceries, gas & online retail up to $6,000/yr each.",
      rewards: {
        groceries: 3,
        online_retail: 3,
        gas: 3,
        other: 1,
      },
    },
    {
      name: "Capital One Venture X",
      issuer: "Capital One",
      network: "Visa",
      notes: "Portal: 10x hotels & rental cars, 5x flights & vacation rentals.",
      rewards: {
        travel: 2,
        travel_portal: 10,
        other: 2,
      },
    },
    {
      name: "Capital One Savor",
      issuer: "Capital One",
      network: "Mastercard",
      notes: "Portal: 5x hotels, vacation rentals & rental cars.",
      rewards: {
        dining: 3,
        groceries: 3,
        entertainment: 3,
        streaming: 3,
        travel_portal: 5,
        other: 1,
      },
    },
    {
      name: "Citi Double Cash",
      issuer: "Citi",
      network: "Mastercard",
      notes: "Portal: 5x hotels, car rentals & attractions.",
      rewards: {
        travel_portal: 5,
        other: 2,
      },
    },
    {
      name: "Citi Strata",
      issuer: "Citi",
      network: "Mastercard",
      notes: "3x streaming is default Self-Select (switch quarterly). Portal: 5x hotels, cars & attractions.",
      rewards: {
        dining: 2,
        groceries: 3,
        gas: 3,
        ev_charging: 3,
        transit: 3,
        streaming: 3,
        travel_portal: 5,
        other: 1,
      },
    },
    {
      name: "Wells Fargo Autograph",
      issuer: "Wells Fargo",
      network: "Visa",
      rewards: {
        travel: 3,
        transit: 3,
        dining: 3,
        gas: 3,
        streaming: 3,
        phone_plans: 3,
        other: 1,
      },
    },
    {
      name: "Discover it Cash Back",
      issuer: "Discover",
      network: "Discover",
      notes: "Rotating 5% categories (up to $1,500/qtr, activation required).",
      rewards: {
        other: 1,
      },
      rotatingRewards: {
        "2026-Q4": {
          cap: "$1,500/qtr",
          rewards: {
            dining: 5,
            entertainment: 5,
            utilities: 5,
          },
        },
        "2027-Q1": {
          cap: "$1,500/qtr",
          rewards: {
            groceries: 5,
            home_improvement: 5,
            department_stores: 5,
          },
        },
      },
    },
    {
      name: "U.S. Bank Altitude Go",
      issuer: "U.S. Bank",
      network: "Visa",
      notes: "4x dining capped at $2,000/qtr.",
      rewards: {
        dining: 4,
        groceries: 2,
        gas: 2,
        ev_charging: 2,
        streaming: 2,
        other: 1,
      },
    },
    {
      name: "U.S. Bank Smartly Visa Signature",
      issuer: "U.S. Bank",
      network: "Visa",
      notes: "Base 2% (up to 4% with qualifying balances).",
      rewards: {
        other: 2,
      },
    },
    {
      name: "Chase Freedom Flex",
      issuer: "Chase",
      network: "Mastercard",
      notes: "Rotating 5% categories (up to $1,500/qtr, activation required). Portal: 5x Chase Travel.",
      rewards: {
        dining: 3,
        drugstore: 3,
        travel_portal: 5,
        other: 1,
      },
      rotatingRewards: {
        "2026-Q4": {
          cap: "$1,500/qtr",
          note: "7% dining stacks Q4 bonus with 3% base.",
          rewards: {
            dining: 7,
            groceries: 5,
          },
        },
        "2027-Q1": {
          cap: "$1,500/qtr",
          rewards: {
            groceries: 5,
            streaming: 5,
          },
        },
        "2027-Q2": {
          cap: "$1,500/qtr",
          rewards: {
            gas: 5,
            ev_charging: 5,
            transit: 5,
            entertainment: 5,
          },
        },
      },
    },
    {
      name: "Capital One Quicksilver",
      issuer: "Capital One",
      network: "Mastercard",
      notes: "Portal: 5x hotels, vacation rentals & rental cars.",
      rewards: {
        travel_portal: 5,
        other: 1.5,
      },
    },
    {
      name: "Fidelity Rewards Visa Signature Card",
      issuer: "Fidelity",
      network: "Visa",
      rewards: {
        other: 2,
      },
    },
    {
      name: "Robinhood Gold Card",
      issuer: "Robinhood",
      network: "Visa",
      notes: "Requires Robinhood Gold ($50/yr). Redeem to brokerage for full 1¢/pt (statement credit is 0.7¢/pt).",
      rewards: {
        other: 3,
      },
    },
    {
      name: "Prime Visa",
      issuer: "Chase",
      network: "Visa",
      notes: "5% Amazon, Whole Foods & Chase Travel requires eligible Prime.",
      rewards: {
        amazon: 5,
        travel_portal: 5,
        dining: 2,
        gas: 2,
        transit: 2,
        other: 1,
      },
    },
  ];

  const CATALOG_PRODUCT_ALIASES = {
    "capital one|venture x rewards": "capital one venture x",
    "capital one|savor rewards": "capital one savor",
    "capital one|quicksilver rewards": "capital one quicksilver",
  };

  function slugify(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .replace(/-{2,}/g, "-");
  }

  function toPositiveNumber(value) {
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) {
      return null;
    }
    return num;
  }

  function toCatalogProductKey(card) {
    const issuer = String(card?.issuer || "unknown").trim().toLowerCase();
    const name = String(card?.name || "").trim().toLowerCase();
    const rawKey = `${issuer}|${name}`;
    const aliasedName = CATALOG_PRODUCT_ALIASES[rawKey] || name;
    return `${issuer}|${aliasedName}`;
  }

  function normalizeRewardEntries(rewardsInput) {
    const pairs = Array.isArray(rewardsInput)
      ? rewardsInput.map((entry) => [entry?.category, entry?.multiplier])
      : Object.entries(rewardsInput || {});

    const bestByCategory = new Map();
    pairs.forEach(([rawCategory, rawMultiplier]) => {
      const category = String(rawCategory || "").trim().toLowerCase();
      if (!category) return;

      const multiplier = toPositiveNumber(rawMultiplier);
      if (!multiplier) return;

      const existing = bestByCategory.get(category) || 0;
      bestByCategory.set(category, Math.max(existing, multiplier));
    });

    return Array.from(bestByCategory.entries())
      .map(([category, multiplier]) => ({ category, multiplier }))
      .sort((left, right) => left.category.localeCompare(right.category));
  }

  function getQuarterKey(dateInput) {
    if (typeof dateInput === "string" && /^\d{4}-Q[1-4]$/i.test(dateInput.trim())) {
      return dateInput.trim().toUpperCase();
    }

    const date = dateInput instanceof Date
      ? dateInput
      : (dateInput ? new Date(dateInput) : new Date());
    if (Number.isNaN(date.getTime())) {
      const now = new Date();
      return `${now.getFullYear()}-Q${Math.floor(now.getMonth() / 3) + 1}`;
    }

    const year = date.getFullYear();
    const quarter = Math.floor(date.getMonth() / 3) + 1;
    return `${year}-Q${quarter}`;
  }

  function formatQuarterLabel(quarterKey) {
    const match = /^(\d{4})-Q([1-4])$/i.exec(String(quarterKey || "").trim());
    if (!match) return String(quarterKey || "");
    return `Q${match[2]} ${match[1]}`;
  }

  function mergeRewardEntries(baseRewards, bonusRewards) {
    return normalizeRewardEntries([
      ...(Array.isArray(baseRewards) ? baseRewards : []),
      ...(Array.isArray(bonusRewards) ? bonusRewards : []),
    ]);
  }

  function normalizeRotatingRewards(rawSchedules) {
    if (!rawSchedules || typeof rawSchedules !== "object") {
      return null;
    }

    const normalized = {};
    Object.entries(rawSchedules).forEach(([rawKey, entry]) => {
      const key = getQuarterKey(rawKey);
      if (!/^\d{4}-Q[1-4]$/.test(rawKey.trim().toUpperCase())) return;
      const rewards = normalizeRewardEntries(entry?.rewards || entry);
      if (rewards.length === 0) return;

      const schedule = { rewards };
      const cap = String(entry?.cap || "").trim();
      const note = String(entry?.note || "").trim();
      if (cap) schedule.cap = cap;
      if (note) schedule.note = note;
      normalized[key] = schedule;
    });

    return Object.keys(normalized).length > 0 ? normalized : null;
  }

  function resolveCardForQuarter(card, options = {}) {
    if (!card || typeof card !== "object") return card;

    const rotatingRewards = normalizeRotatingRewards(card.rotatingRewards);
    const baseRewards = normalizeRewardEntries(card.baseRewards || card.rewards);
    if (!rotatingRewards) {
      return card;
    }

    const quarterKey = getQuarterKey(options?.quarter || options?.date);
    const activated = options?.activated !== false;
    const schedule = rotatingRewards[quarterKey] || null;
    const rewards = schedule && activated
      ? mergeRewardEntries(baseRewards, schedule.rewards)
      : baseRewards;

    const rotatingStatus = !schedule
      ? "unscheduled"
      : (activated ? "active" : "inactive");

    return {
      ...card,
      rewards,
      baseRewards,
      rotatingRewards,
      activeQuarter: quarterKey,
      rotatingStatus,
      rotatingCap: schedule?.cap || "",
      rotatingNote: schedule?.note || "",
      rotatingCategories: schedule ? schedule.rewards.map((entry) => entry.category) : [],
    };
  }

  function getAvailableQuarters(cards, currentQuarterInput) {
    const currentQuarter = getQuarterKey(currentQuarterInput);
    const keys = new Set([currentQuarter]);
    (Array.isArray(cards) ? cards : []).forEach((card) => {
      const schedules = card?.rotatingRewards;
      if (!schedules || typeof schedules !== "object") return;
      Object.keys(schedules).forEach((key) => {
        if (/^\d{4}-Q[1-4]$/.test(key)) {
          keys.add(key);
        }
      });
    });
    return Array.from(keys).sort((left, right) => left.localeCompare(right));
  }

  function normalizeCatalogCard(card, index, options = {}) {
    const name = String(card?.name || "").trim();
    const issuer = String(card?.issuer || "Unknown").trim() || "Unknown";
    const network = String(card?.network || "").trim();
    const notes = String(card?.notes || "").trim();
    const idSeed = card?.id || `${issuer}-${name || `card-${index + 1}`}`;
    const id = slugify(idSeed) || `catalog-card-${index + 1}`;
    const baseRewards = normalizeRewardEntries(card?.baseRewards || card?.rewards);
    const rotatingRewards = normalizeRotatingRewards(card?.rotatingRewards);

    const normalized = {
      id,
      name: name || `Card ${index + 1}`,
      issuer,
      network,
      rewards: baseRewards,
    };

    if (notes) {
      normalized.notes = notes;
    }

    if (rotatingRewards) {
      normalized.baseRewards = baseRewards;
      normalized.rotatingRewards = rotatingRewards;
      return resolveCardForQuarter(normalized, options);
    }

    return normalized;
  }

  function buildCatalogCards(seedCards, options = {}) {
    const sourceCards = Array.isArray(seedCards)
      ? seedCards
      : CATALOG_SEED;

    const byProduct = new Map();
    sourceCards.forEach((card, index) => {
      const normalized = normalizeCatalogCard(card, index, options);
      const productKey = toCatalogProductKey(normalized);
      const existing = byProduct.get(productKey);
      if (!existing) {
        byProduct.set(productKey, normalized);
        return;
      }

      if (existing.rewards.length === 0 && normalized.rewards.length > 0) {
        byProduct.set(productKey, normalized);
        return;
      }
    });

    return Array.from(byProduct.values());
  }

  function getCatalogIssuers(cards) {
    const unique = new Set(
      (Array.isArray(cards) ? cards : [])
        .map((card) => String(card?.issuer || "").trim())
        .filter(Boolean),
    );

    return Array.from(unique).sort((left, right) => left.localeCompare(right));
  }

  function filterCatalogCards(cards, criteria) {
    const searchTerm = String(criteria?.searchTerm || "").trim().toLowerCase();
    const issuer = String(criteria?.issuer || "all").trim();
    const issuerLower = issuer.toLowerCase();

    return (Array.isArray(cards) ? cards : [])
      .filter((card) => {
        if (issuerLower !== "all") {
          const cardIssuer = String(card?.issuer || "").trim().toLowerCase();
          if (cardIssuer !== issuerLower) return false;
        }

        if (!searchTerm) return true;
        return String(card?.name || "").toLowerCase().includes(searchTerm);
      })
      .slice()
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  return {
    CATALOG_SEED,
    buildCatalogCards,
    normalizeCatalogCard,
    normalizeRewardEntries,
    normalizeRotatingRewards,
    mergeRewardEntries,
    getQuarterKey,
    formatQuarterLabel,
    getAvailableQuarters,
    resolveCardForQuarter,
    getCatalogIssuers,
    filterCatalogCards,
  };
});
