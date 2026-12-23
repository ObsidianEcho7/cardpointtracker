(function (root, factory) {
  const api = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.CardTrackerWalletCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const ORIGIN_CATALOG = "catalog";
  const ORIGIN_CUSTOM = "custom";

  function toPositiveNumber(value) {
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) {
      return null;
    }

    return num;
  }

  function normalizeRewardEntries(rewardsInput) {
    const entries = Array.isArray(rewardsInput)
      ? rewardsInput
      : Object.entries(rewardsInput || {}).map(([category, multiplier]) => ({
        category,
        multiplier,
      }));

    const byCategory = new Map();
    entries.forEach((entry) => {
      const category = String(entry?.category || "").trim().toLowerCase();
      if (!category) return;

      const multiplier = toPositiveNumber(entry?.multiplier);
      if (!multiplier) return;

      const existing = byCategory.get(category) || 0;
      byCategory.set(category, Math.max(existing, multiplier));
    });

    return Array.from(byCategory.entries())
      .map(([category, multiplier]) => ({ category, multiplier }))
      .sort((left, right) => left.category.localeCompare(right.category));
  }

  function normalizeTimestamp(value, fallback) {
    const text = String(value || "").trim();
    if (!text) return fallback;

    const parsed = Date.parse(text);
    if (Number.isNaN(parsed)) return fallback;

    return new Date(parsed).toISOString();
  }

  function sanitizeText(value, fallback) {
    const text = String(value || "").trim();
    return text || fallback;
  }

  function toIdSegment(value, fallback) {
    const text = String(value || "").trim().toLowerCase();
    const segment = text
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return segment || fallback;
  }

  function buildRewardFingerprint(rewards) {
    return [...rewards]
      .sort((left, right) => {
        if (left.multiplier !== right.multiplier) {
          return right.multiplier - left.multiplier;
        }

        return left.category.localeCompare(right.category);
      })
      .map((reward) => `${toIdSegment(reward.category, "other")}-${toIdSegment(reward.multiplier, "0")}`)
      .join("-");
  }

  function buildDeterministicCustomId(card, rewards) {
    const stableTimestamp = normalizeTimestamp(card?.createdAt, "")
      || normalizeTimestamp(card?.updatedAt, "");

    return [
      "custom",
      toIdSegment(card?.name, "unnamed-card"),
      toIdSegment(card?.issuer, "unknown"),
      toIdSegment(card?.network, ""),
      toIdSegment(stableTimestamp, ""),
      buildRewardFingerprint(rewards),
    ]
      .filter(Boolean)
      .join("-");
  }

  function normalizeOriginType(value) {
    const type = String(value || "").trim().toLowerCase();
    if (type === ORIGIN_CATALOG) return ORIGIN_CATALOG;
    return ORIGIN_CUSTOM;
  }

  function toCatalogWalletId(catalogCardId) {
    return `catalog-${catalogCardId}`;
  }

  function getWalletOriginType(walletCard) {
    if (!walletCard || typeof walletCard !== "object") {
      return ORIGIN_CUSTOM;
    }

    const explicitType = String(walletCard.originType || walletCard.origin?.type || "")
      .trim()
      .toLowerCase();
    if (explicitType === ORIGIN_CATALOG) {
      return ORIGIN_CATALOG;
    }
    if (explicitType === ORIGIN_CUSTOM) {
      return ORIGIN_CUSTOM;
    }

    const catalogCardId = String(walletCard.catalogCardId || walletCard.origin?.catalogCardId || "").trim();
    return catalogCardId ? ORIGIN_CATALOG : ORIGIN_CUSTOM;
  }

  function isCatalogWalletCard(walletCard) {
    return getWalletOriginType(walletCard) === ORIGIN_CATALOG;
  }

  function isCustomWalletCard(walletCard) {
    return getWalletOriginType(walletCard) === ORIGIN_CUSTOM;
  }

  function canEditWalletCard(walletCard) {
    return isCustomWalletCard(walletCard);
  }

  function canDeleteWalletCard(walletCard) {
    const originType = getWalletOriginType(walletCard);
    return originType === ORIGIN_CUSTOM || originType === ORIGIN_CATALOG;
  }

  function normalizeCpp(value) {
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) {
      return null;
    }
    return Math.round(num * 1000) / 1000;
  }

  function normalizeNotes(value) {
    const text = String(value || "").trim();
    return text ? text.slice(0, 240) : "";
  }

  function normalizeRotatingSchedules(rawSchedules) {
    if (!rawSchedules || typeof rawSchedules !== "object") {
      return null;
    }

    const normalized = {};
    Object.entries(rawSchedules).forEach(([rawKey, entry]) => {
      const key = String(rawKey || "").trim().toUpperCase();
      if (!/^\d{4}-Q[1-4]$/.test(key)) return;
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

  function applyOptionalCardMeta(target, source) {
    const notes = normalizeNotes(source?.notes);
    if (notes) {
      target.notes = notes;
    }

    const cpp = normalizeCpp(source?.cpp);
    if (cpp && cpp !== 1) {
      target.cpp = cpp;
    }

    const rotatingRewards = normalizeRotatingSchedules(source?.rotatingRewards);
    if (rotatingRewards) {
      target.rotatingRewards = rotatingRewards;
      const baseRewards = normalizeRewardEntries(source?.baseRewards || source?.rewards);
      if (baseRewards.length > 0) {
        target.baseRewards = baseRewards;
      }
    }

    return target;
  }

  function createCatalogWalletCard(catalogCard, timestamp) {
    const catalogCardId = String(catalogCard?.id || "").trim();
    if (!catalogCardId) {
      throw new Error("Catalog card id is required");
    }

    const now = normalizeTimestamp(timestamp, new Date().toISOString());

    return applyOptionalCardMeta({
      id: toCatalogWalletId(catalogCardId),
      name: sanitizeText(catalogCard?.name, "Unnamed Card"),
      issuer: sanitizeText(catalogCard?.issuer, "Unknown"),
      network: sanitizeText(catalogCard?.network, ""),
      rewards: normalizeRewardEntries(catalogCard?.rewards),
      createdAt: now,
      updatedAt: now,
      originType: ORIGIN_CATALOG,
      origin: {
        type: ORIGIN_CATALOG,
        catalogCardId,
      },
      catalogCardId,
    }, catalogCard);
  }

  function normalizeWalletCard(card, timestamp) {
    if (!card || typeof card !== "object") return null;

    const now = normalizeTimestamp(timestamp, new Date().toISOString());
    const rewards = normalizeRewardEntries(card.rewards);
    if (rewards.length === 0) return null;

    const catalogCardId = String(card.catalogCardId || card.origin?.catalogCardId || "").trim();
    const originType = getWalletOriginType(card);
    const isCatalog = originType === ORIGIN_CATALOG;

    const createdAt = normalizeTimestamp(card.createdAt, now);
    const updatedAt = normalizeTimestamp(card.updatedAt, createdAt);

    if (isCatalog) {
      const safeCatalogCardId = catalogCardId || String(card.id || "").replace(/^catalog-/, "");
      if (!safeCatalogCardId) return null;

      return applyOptionalCardMeta({
        id: sanitizeText(card.id, toCatalogWalletId(safeCatalogCardId)),
        name: sanitizeText(card.name, "Unnamed Card"),
        issuer: sanitizeText(card.issuer, "Unknown"),
        network: sanitizeText(card.network, ""),
        rewards,
        createdAt,
        updatedAt,
        originType: ORIGIN_CATALOG,
        origin: {
          type: ORIGIN_CATALOG,
          catalogCardId: safeCatalogCardId,
        },
        catalogCardId: safeCatalogCardId,
      }, card);
    }

    return applyOptionalCardMeta({
      id: sanitizeText(card.id, buildDeterministicCustomId(card, rewards)),
      name: sanitizeText(card.name, "Unnamed Card"),
      issuer: sanitizeText(card.issuer, "Unknown"),
      network: sanitizeText(card.network, ""),
      rewards,
      createdAt,
      updatedAt,
      originType: normalizeOriginType(originType),
      origin: {
        type: ORIGIN_CUSTOM,
      },
    }, card);
  }

  function normalizeWalletCards(cards) {
    return (Array.isArray(cards) ? cards : [])
      .map((card) => normalizeWalletCard(card))
      .filter(Boolean);
  }

  function getCatalogCardId(walletCard) {
    if (!walletCard || typeof walletCard !== "object") return "";

    const directId = String(walletCard.catalogCardId || "").trim();
    if (directId) return directId;

    if (!isCatalogWalletCard(walletCard)) return "";

    const originCatalogId = String(walletCard.origin?.catalogCardId || "").trim();
    if (originCatalogId) return originCatalogId;

    const id = String(walletCard.id || "").trim();
    return id.startsWith("catalog-") ? id.replace(/^catalog-/, "") : "";
  }

  function hasCatalogDuplicate(walletCards, catalogCardId) {
    const target = String(catalogCardId || "").trim();
    if (!target) return false;

    return (Array.isArray(walletCards) ? walletCards : []).some(
      (card) => getCatalogCardId(card) === target,
    );
  }

  function addWalletCard(walletCards, walletCard) {
    const normalizedList = normalizeWalletCards(walletCards);
    const normalizedCard = normalizeWalletCard(walletCard);
    if (!normalizedCard) return normalizedList;

    const catalogCardId = getCatalogCardId(normalizedCard);
    if (catalogCardId && hasCatalogDuplicate(normalizedList, catalogCardId)) {
      return normalizedList;
    }

    return [...normalizedList, normalizedCard];
  }

  function removeWalletCard(walletCards, walletCardId) {
    const targetWalletCardId = String(walletCardId || "").trim();
    if (!targetWalletCardId) {
      return normalizeWalletCards(walletCards);
    }

    return normalizeWalletCards(walletCards).filter((card) => card.id !== targetWalletCardId);
  }

  function removeCatalogWalletCard(walletCards, walletCardId) {
    return removeWalletCard(walletCards, walletCardId);
  }

  function getCatalogMembership(walletCards) {
    const membership = new Set();
    normalizeWalletCards(walletCards).forEach((card) => {
      const catalogCardId = getCatalogCardId(card);
      if (!catalogCardId) return;
      membership.add(catalogCardId);
    });

    return membership;
  }

  return {
    ORIGIN_CATALOG,
    ORIGIN_CUSTOM,
    getWalletOriginType,
    isCatalogWalletCard,
    isCustomWalletCard,
    canEditWalletCard,
    canDeleteWalletCard,
    normalizeRewardEntries,
    createCatalogWalletCard,
    normalizeWalletCard,
    normalizeWalletCards,
    removeWalletCard,
    getCatalogCardId,
    hasCatalogDuplicate,
    catalogCardAlreadyInWallet: hasCatalogDuplicate,
    addWalletCard,
    removeCatalogWalletCard,
    removeCatalogFromWallet: removeCatalogWalletCard,
    getCatalogMembership,
    toCatalogWalletId,
  };
});
