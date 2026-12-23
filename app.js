const CATEGORIES = [
  { id: "amazon", label: "Amazon" },
  { id: "american_red_cross", label: "American Red Cross Donations" },
  { id: "department_stores", label: "Department Stores" },
  { id: "dining", label: "Dining / Restaurants" },
  { id: "drugstore", label: "Drugstores" },
  { id: "entertainment", label: "Entertainment" },
  { id: "ev_charging", label: "EV Charging" },
  { id: "gas", label: "Gas" },
  { id: "groceries", label: "Groceries" },
  { id: "home_improvement", label: "Home Improvement" },
  { id: "online_retail", label: "Online Retail" },
  { id: "phone_plans", label: "Phone Plans / Telecom" },
  { id: "streaming", label: "Streaming Services" },
  { id: "transit", label: "Transit" },
  { id: "travel", label: "Travel" },
  { id: "utilities", label: "Utilities" },
  { id: "wholesale_clubs", label: "Wholesale Clubs" },
  { id: "other", label: "Everything Else" },
];

const QUICK_CATEGORIES = [
  { id: "dining", label: "Dining" },
  { id: "groceries", label: "Groceries" },
  { id: "gas", label: "Gas" },
  { id: "travel", label: "Travel" },
  { id: "online_retail", label: "Online" },
  { id: "other", label: "Everything Else" },
];

const DB_NAME = "cardtracker-db";
const DB_VERSION = 1;
const STORE_CARDS = "cards";
const ACTIVATION_STORAGE_KEY = "cardtracker-rotating-activation";
const CATALOG_FEEDBACK_MS = 1800;
const TOAST_DEFAULT_MS = 4000;
const TOAST_UNDO_MS = 6500;
const DEFAULT_VISIBLE_RANKING_COUNT = 4;

const state = {
  cards: [],
  activeTab: "compare",
  editingCardId: null,
  catalogCards: [],
  catalogSearch: "",
  catalogIssuer: "all",
  catalogFeedbackById: {},
  catalogStatusMessage: "",
  isRankingExpanded: false,
  pendingDeletedCard: null,
  waitingWorker: null,
  currentQuarter: "",
  activeQuarter: "",
  rotatingActivation: {},
};

const els = {
  tabButtons: Array.from(document.querySelectorAll("[data-tab]")),
  tabPanels: Array.from(document.querySelectorAll("[data-view]")),
  walletTabCount: document.getElementById("walletTabCount"),
  quarterPicker: document.getElementById("quarterPicker"),
  quickChips: document.getElementById("quickChips"),
  categoryPicker: document.getElementById("categoryPicker"),
  result: document.getElementById("result"),
  emptyCtas: document.getElementById("emptyCtas"),
  emptyBrowseCatalogBtn: document.getElementById("emptyBrowseCatalogBtn"),
  emptyAddCustomBtn: document.getElementById("emptyAddCustomBtn"),
  compareStatus: document.getElementById("compareStatus"),
  ranking: document.getElementById("ranking"),
  rankingOverflow: document.getElementById("rankingOverflow"),
  catalogSearch: document.getElementById("catalogSearch"),
  catalogList: document.getElementById("catalogList"),
  catalogCount: document.getElementById("catalogCount"),
  catalogIssuer: document.getElementById("catalogIssuer"),
  catalogStatus: document.getElementById("catalogStatus"),
  cardList: document.getElementById("cardList"),
  cardCount: document.getElementById("cardCount"),
  exportBackupBtn: document.getElementById("exportBackupBtn"),
  importBackupInput: document.getElementById("importBackupInput"),
  customFormPanel: document.getElementById("customFormPanel"),
  cardForm: document.getElementById("cardForm"),
  formTitle: document.getElementById("formTitle"),
  formStatus: document.getElementById("formStatus"),
  formIntro: document.querySelector("[data-form-intro]"),
  saveCardBtn: document.getElementById("saveCardBtn"),
  cancelEdit: document.getElementById("cancelEdit"),
  cardName: document.getElementById("cardName"),
  issuer: document.getElementById("issuer"),
  network: document.getElementById("network"),
  cardCpp: document.getElementById("cardCpp"),
  cardNotes: document.getElementById("cardNotes"),
  duplicateWarning: document.getElementById("duplicateWarning"),
  rewardRows: document.getElementById("rewardRows"),
  addRewardRow: document.getElementById("addRewardRow"),
  rewardRowTemplate: document.getElementById("rewardRowTemplate"),
  toast: document.getElementById("toast"),
  toastMessage: document.getElementById("toastMessage"),
  toastAction: document.getElementById("toastAction"),
  toastDismiss: document.getElementById("toastDismiss"),
};

let dbPromise;
let comparisonCore;
let catalogCore;
let walletCore;
let toastTimer = null;
let toastActionHandler = null;
const catalogFeedbackTimers = new Map();

bootstrap();

async function bootstrap() {
  try {
    comparisonCore = globalThis.CardTrackerComparisonCore;
    catalogCore = globalThis.CardTrackerCatalogCore;
    walletCore = globalThis.CardTrackerWalletCore;
    if (!comparisonCore || !catalogCore || !walletCore) {
      throw new Error("Core modules failed to load.");
    }
    await init();
  } catch (error) {
    console.error(error);
    els.result.textContent = "Error loading app data.";
  }
}

async function init() {
  populateCategoryPickers();
  renderQuickChips();
  ensureRankingOverflow();
  wireEvents();
  dbPromise = openDb();
  const storedCards = await readCards();
  const normalizedCards = walletCore.normalizeWalletCards(storedCards);
  state.currentQuarter = catalogCore.getQuarterKey();
  state.activeQuarter = state.currentQuarter;
  state.rotatingActivation = loadRotatingActivation();
  state.catalogCards = catalogCore.buildCatalogCards(undefined, { quarter: state.activeQuarter });
  const hydratedCards = syncCatalogWalletCards(normalizedCards, state.catalogCards);
  if (walletCardsNeedPersistenceMigration(storedCards, hydratedCards)) {
    await replaceCards(hydratedCards);
  }
  state.cards = hydratedCards;
  populateQuarterPicker();
  populateCatalogIssuerOptions();
  resetForm();
  render();
  setActiveTab("compare", { focus: false });
  registerServiceWorker();
}

function loadRotatingActivation() {
  try {
    const raw = localStorage.getItem(ACTIVATION_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function saveRotatingActivation() {
  try {
    localStorage.setItem(ACTIVATION_STORAGE_KEY, JSON.stringify(state.rotatingActivation));
  } catch {
    // Ignore storage quota/privacy failures
  }
}

function getActivationKey(card, quarterKey) {
  const identity = walletCore.getCatalogCardId(card) || card?.id || "";
  return `${identity}|${quarterKey}`;
}

function isQuarterActivated(card, quarterKey) {
  const key = getActivationKey(card, quarterKey);
  return state.rotatingActivation[key] !== false;
}

function toggleQuarterActivation(cardId) {
  const card = state.cards.find((entry) => entry.id === cardId);
  if (!card || !card.rotatingRewards) return;
  const quarterKey = state.activeQuarter || state.currentQuarter;
  const key = getActivationKey(card, quarterKey);
  const nextActivated = !isQuarterActivated(card, quarterKey);
  state.rotatingActivation[key] = nextActivated;
  saveRotatingActivation();
  renderWalletMutationViews();
  const label = catalogCore.formatQuarterLabel(quarterKey);
  showToast(
    nextActivated
      ? `${card.name} activated for ${label}.`
      : `${card.name} marked inactive for ${label} (showing base rates).`,
  );
}

function populateQuarterPicker() {
  if (!els.quarterPicker) return;
  const quarters = catalogCore.getAvailableQuarters(
    [...state.catalogCards, ...state.cards],
    state.currentQuarter,
  );
  els.quarterPicker.innerHTML = quarters
    .map((key) => {
      const label = catalogCore.formatQuarterLabel(key);
      const suffix = key === state.currentQuarter
        ? " (Current)"
        : (key > state.currentQuarter ? " (Preview)" : "");
      return `<option value="${escapeHtml(key)}">${escapeHtml(label + suffix)}</option>`;
    })
    .join("");
  els.quarterPicker.value = state.activeQuarter;
}

function resolveForActiveQuarter(card) {
  if (!card || !card.rotatingRewards) return card;
  const quarterKey = state.activeQuarter || state.currentQuarter;
  return catalogCore.resolveCardForQuarter(card, {
    quarter: quarterKey,
    activated: isQuarterActivated(card, quarterKey),
  });
}

function resolveCatalogForActiveQuarter(card) {
  if (!card || !card.rotatingRewards) return card;
  return catalogCore.resolveCardForQuarter(card, {
    quarter: state.activeQuarter || state.currentQuarter,
    activated: true,
  });
}

function wireEvents() {
  els.tabButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const targetTab = button.getAttribute("data-tab");
      if (targetTab) {
        setActiveTab(targetTab);
      }
    });
    button.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      const idx = els.tabButtons.indexOf(button);
      const nextIdx = event.key === "ArrowRight"
        ? (idx + 1) % els.tabButtons.length
        : (idx - 1 + els.tabButtons.length) % els.tabButtons.length;
      const nextBtn = els.tabButtons[nextIdx];
      nextBtn.focus();
      setActiveTab(nextBtn.getAttribute("data-tab"), { focus: false });
    });
  });

  els.emptyBrowseCatalogBtn?.addEventListener("click", () => {
    setActiveTab("add");
    els.catalogSearch?.focus();
  });

  els.emptyAddCustomBtn?.addEventListener("click", () => {
    setActiveTab("add");
    els.customFormPanel?.scrollIntoView({ behavior: "smooth", block: "start" });
    els.cardName?.focus();
  });

  els.quarterPicker?.addEventListener("change", (event) => {
    const nextQuarter = event.target.value;
    if (!nextQuarter) return;
    state.activeQuarter = nextQuarter;
    state.isRankingExpanded = false;
    render();
  });

  els.quickChips?.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const chip = event.target.closest("[data-chip-category]");
    if (!chip) return;
    const categoryId = chip.getAttribute("data-chip-category");
    if (!categoryId) return;
    els.categoryPicker.value = categoryId;
    state.isRankingExpanded = false;
    renderQuickChips();
    renderComparison();
  });

  els.categoryPicker.addEventListener("change", () => {
    state.isRankingExpanded = false;
    renderQuickChips();
    renderComparison();
  });

  els.rankingOverflow?.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const toggle = event.target.closest("[data-ranking-toggle]");
    if (!toggle) return;
    state.isRankingExpanded = !state.isRankingExpanded;
    renderComparison();
  });

  els.catalogSearch?.addEventListener("input", (event) => {
    state.catalogSearch = event.target.value || "";
    renderCatalog();
  });

  els.catalogIssuer?.addEventListener("change", (event) => {
    state.catalogIssuer = event.target.value || "all";
    renderCatalog();
  });

  els.catalogList?.addEventListener("click", async (event) => {
    if (!(event.target instanceof Element)) return;
    const addButton = event.target.closest("[data-catalog-add-id]");
    if (!addButton) return;

    const catalogCardId = addButton.getAttribute("data-catalog-add-id");
    if (!catalogCardId) return;
    try {
      await addCatalogCardToWallet(catalogCardId);
    } catch (error) {
      console.error(error);
      setCatalogFeedback(catalogCardId, "error", "Unable to add card right now.");
      renderCatalog();
    }
  });

  els.addRewardRow.addEventListener("click", () => {
    addRewardRow();
    updateDuplicateWarning();
  });
  els.cancelEdit.addEventListener("click", resetForm);
  els.cardForm.addEventListener("submit", onSubmitCard);

  els.rewardRows.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target.classList.contains("remove-row")) {
      const row = event.target.closest(".reward-row");
      row?.remove();
      updateDuplicateWarning();
    }
  });
  els.rewardRows.addEventListener("change", (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target.classList.contains("reward-category")) {
      updateDuplicateWarning();
    }
  });

  els.cardList.addEventListener("click", async (event) => {
    if (!(event.target instanceof Element)) return;

    const toggleButton = event.target.closest("[data-toggle-activation-id]");
    const toggleId = toggleButton?.getAttribute("data-toggle-activation-id");
    if (toggleId) {
      toggleQuarterActivation(toggleId);
      return;
    }

    const customizeButton = event.target.closest("[data-customize-id]");
    const customizeId = customizeButton?.getAttribute("data-customize-id");
    if (customizeId) {
      startCustomizeFromCard(customizeId);
      return;
    }

    const editButton = event.target.closest("[data-edit-id]");
    const editId = editButton?.getAttribute("data-edit-id");
    if (editId) {
      const cardToEdit = state.cards.find((card) => card.id === editId);
      if (!walletCore.canEditWalletCard(cardToEdit)) {
        resetForm();
        renderCards();
        return;
      }
      startEdit(editId);
      return;
    }

    const deleteButton = event.target.closest("[data-delete-id]");
    const deleteId = deleteButton?.getAttribute("data-delete-id");
    if (!deleteId) return;

    const deletedCard = state.cards.find((card) => card.id === deleteId);
    if (!deletedCard || !walletCore.canDeleteWalletCard(deletedCard)) {
      return;
    }

    await deleteCard(deleteId);
    state.pendingDeletedCard = deletedCard;
    state.cards = walletCore.removeWalletCard(state.cards, deleteId);
    if (state.editingCardId === deleteId) {
      resetForm();
    }

    const removedCatalogId = walletCore.getCatalogCardId(deletedCard);
    if (removedCatalogId) {
      const catalogMembership = walletCore.getCatalogMembership(state.cards);
      if (!catalogMembership.has(removedCatalogId)) {
        setCatalogFeedback(removedCatalogId, "info", "Removed from wallet.");
      }
    }

    renderWalletMutationViews();
    showToast(`Removed ${deletedCard.name}.`, {
      actionLabel: "Undo",
      duration: TOAST_UNDO_MS,
      onAction: () => restoreDeletedCard(),
    });
  });

  els.exportBackupBtn?.addEventListener("click", exportWalletBackup);
  els.importBackupInput?.addEventListener("change", onImportBackupFile);

  els.toastAction?.addEventListener("click", () => {
    const handler = toastActionHandler;
    hideToast();
    if (typeof handler === "function") {
      handler();
    }
  });
  els.toastDismiss?.addEventListener("click", hideToast);
}

function setActiveTab(tabName) {
  const valid = new Set(["compare", "wallet", "add"]);
  const nextTab = valid.has(tabName) ? tabName : "compare";
  state.activeTab = nextTab;

  els.tabButtons.forEach((button) => {
    const isActive = button.getAttribute("data-tab") === nextTab;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-selected", String(isActive));
    button.tabIndex = isActive ? 0 : -1;
  });

  els.tabPanels.forEach((panel) => {
    const isActive = panel.getAttribute("data-view") === nextTab;
    panel.hidden = !isActive;
  });
}

function populateCategoryPickers() {
  const pickerHtml = CATEGORIES.map(
    (cat) => `<option value="${escapeHtml(cat.id)}">${escapeHtml(cat.label)}</option>`,
  ).join("");
  els.categoryPicker.innerHTML = pickerHtml;
  els.categoryPicker.value = "other";
}

function renderQuickChips() {
  if (!els.quickChips) return;
  const active = els.categoryPicker.value || "other";
  els.quickChips.innerHTML = QUICK_CATEGORIES.map((cat) => {
    const isActive = cat.id === active;
    return `<button type="button" class="chip${isActive ? " is-active" : ""}" data-chip-category="${escapeHtml(cat.id)}" aria-pressed="${isActive}">${escapeHtml(cat.label)}</button>`;
  }).join("");
}

function addRewardRow(category = "other", multiplier = "1") {
  const fragment = els.rewardRowTemplate.content.cloneNode(true);
  const row = fragment.querySelector(".reward-row");
  const categorySelect = row.querySelector(".reward-category");
  const multiplierInput = row.querySelector(".reward-multiplier");

  categorySelect.innerHTML = CATEGORIES.map(
    (cat) => `<option value="${escapeHtml(cat.id)}">${escapeHtml(cat.label)}</option>`,
  ).join("");
  categorySelect.value = category;
  multiplierInput.value = String(multiplier);
  els.rewardRows.appendChild(fragment);
}

function updateDuplicateWarning() {
  if (!els.duplicateWarning) return;
  const rows = Array.from(els.rewardRows.querySelectorAll(".reward-row"));
  const counts = new Map();
  rows.forEach((row) => {
    const cat = row.querySelector(".reward-category")?.value;
    if (!cat) return;
    counts.set(cat, (counts.get(cat) || 0) + 1);
  });

  const duplicates = Array.from(counts.entries())
    .filter(([, count]) => count > 1)
    .map(([id]) => CATEGORIES.find((cat) => cat.id === id)?.label || id);

  if (duplicates.length === 0) {
    els.duplicateWarning.hidden = true;
    els.duplicateWarning.textContent = "";
    return;
  }

  els.duplicateWarning.hidden = false;
  els.duplicateWarning.textContent = `Duplicate categories (${duplicates.join(", ")}). Saving will keep the highest multiplier for each.`;
}

function ensureRankingOverflow() {
  if (els.rankingOverflow || !els.ranking) return;

  const overflow = document.createElement("div");
  overflow.id = "rankingOverflow";
  overflow.className = "ranking-overflow";
  overflow.hidden = true;
  els.ranking.after(overflow);
  els.rankingOverflow = overflow;
}

function populateCatalogIssuerOptions() {
  if (!els.catalogIssuer) return;
  const issuers = catalogCore.getCatalogIssuers(state.catalogCards);
  const options = [
    `<option value="all">All issuers</option>`,
    ...issuers.map((issuer) => `<option value="${escapeHtml(issuer)}">${escapeHtml(issuer)}</option>`),
  ];
  els.catalogIssuer.innerHTML = options.join("");
  els.catalogIssuer.value = state.catalogIssuer || "all";
}

async function onSubmitCard(event) {
  event.preventDefault();
  const name = els.cardName.value.trim();
  const issuer = els.issuer.value.trim();
  const network = els.network.value.trim();
  const notes = els.cardNotes?.value.trim() || "";
  const cppRaw = els.cardCpp?.value.trim() || "";
  const cpp = cppRaw ? Number(cppRaw) : undefined;
  const rewards = collectRewards();

  if (!name || rewards.length === 0) {
    return;
  }

  const editingCard = state.cards.find((card) => card.id === state.editingCardId);
  if (editingCard && !walletCore.canEditWalletCard(editingCard)) {
    resetForm();
    renderWalletMutationViews();
    return;
  }

  const card = walletCore.normalizeWalletCard({
    id: editingCard?.id || crypto.randomUUID(),
    name,
    issuer,
    network,
    notes,
    cpp,
    rewards,
    createdAt: editingCard?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    originType: editingCard?.originType,
    origin: editingCard?.origin,
    catalogCardId: editingCard?.catalogCardId,
  });
  if (!card) return;

  await saveCard(card);
  if (editingCard) {
    const updatedCards = state.cards.map((existing) => (existing.id === card.id ? card : existing));
    state.cards = walletCore.normalizeWalletCards(updatedCards);
  } else {
    state.cards = walletCore.addWalletCard(state.cards, card);
  }

  const wasEditing = Boolean(editingCard);
  resetForm();
  render();
  showToast(wasEditing ? `Updated ${card.name}.` : `Saved ${card.name} to your wallet.`);
}

async function restoreDeletedCard() {
  const card = state.pendingDeletedCard;
  state.pendingDeletedCard = null;
  if (!card) return;

  const normalized = walletCore.normalizeWalletCard(card);
  if (!normalized) return;

  await saveCard(normalized);
  state.cards = walletCore.addWalletCard(state.cards, normalized);
  renderWalletMutationViews();
  showToast(`Restored ${normalized.name}.`);
}

async function addCatalogCardToWallet(catalogCardId) {
  const catalogCard = state.catalogCards.find((entry) => entry.id === catalogCardId);
  if (!catalogCard) return;
  if (!Array.isArray(catalogCard.rewards) || catalogCard.rewards.length === 0) {
    state.catalogStatusMessage = "This catalog card does not have reward details yet.";
    setCatalogFeedback(catalogCardId, "info", "Rewards data unavailable for this card yet.");
    renderCatalog();
    return;
  }
  if (walletCore.hasCatalogDuplicate(state.cards, catalogCardId)) {
    state.catalogStatusMessage = `${catalogCard.name} is already in your wallet.`;
    setCatalogFeedback(catalogCardId, "info", "Already in wallet.");
    renderCatalog();
    return;
  }

  const walletCard = walletCore.createCatalogWalletCard(catalogCard);
  const nextCards = walletCore.addWalletCard(state.cards, walletCard);
  if (nextCards.length === state.cards.length) {
    state.catalogStatusMessage = `${catalogCard.name} is already in your wallet.`;
    setCatalogFeedback(catalogCardId, "info", "Already in wallet.");
    renderCatalog();
    return;
  }

  await saveCard(walletCard);
  state.cards = nextCards;
  state.catalogStatusMessage = "";
  setCatalogFeedback(catalogCardId, "success", "Added to wallet.");
  renderWalletMutationViews();
  showToast(`Added ${catalogCard.name} to your wallet.`);
}

function setCatalogFeedback(catalogCardId, type, message) {
  const id = String(catalogCardId || "").trim();
  if (!id) return;

  const existingTimer = catalogFeedbackTimers.get(id);
  if (existingTimer) {
    clearTimeout(existingTimer);
  }

  state.catalogFeedbackById[id] = { type, message };

  const timeout = setTimeout(() => {
    delete state.catalogFeedbackById[id];
    catalogFeedbackTimers.delete(id);
    renderCatalog();
  }, CATALOG_FEEDBACK_MS);

  catalogFeedbackTimers.set(id, timeout);
}

function collectRewards() {
  const rows = Array.from(els.rewardRows.querySelectorAll(".reward-row"));
  const map = new Map();

  rows.forEach((row) => {
    const category = row.querySelector(".reward-category")?.value;
    const multiplierRaw = row.querySelector(".reward-multiplier")?.value;
    const multiplier = Number(multiplierRaw);
    if (!category || Number.isNaN(multiplier) || multiplier <= 0) return;

    const currentBest = map.get(category) || 0;
    map.set(category, Math.max(multiplier, currentBest));
  });

  return Array.from(map.entries()).map(([category, multiplier]) => ({
    category,
    multiplier,
  }));
}

function render() {
  renderCards();
  renderComparison();
  renderCatalog();
}

function renderWalletMutationViews() {
  renderCards();
  renderCatalog();
  renderComparison();
}

function renderCards() {
  const count = state.cards.length;
  els.cardCount.textContent = `${count} ${count === 1 ? "card" : "cards"}`;
  if (els.walletTabCount) {
    els.walletTabCount.textContent = String(count);
  }
  if (count === 0) {
    els.cardList.innerHTML = `<li class="muted catalog-empty">No cards yet. Open the Add Card tab to pick from the catalog or add a custom card.</li>`;
    return;
  }

  const html = state.cards
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((rawCard) => {
      const card = resolveForActiveQuarter(rawCard);
      const originType = walletCore.getWalletOriginType(card);
      const canEdit = walletCore.canEditWalletCard(card);
      const rotatingSet = new Set(card.rotatingCategories || []);
      const tags = card.rewards
        .map((reward) => formatRewardTag(reward, card.rotatingStatus === "active" && rotatingSet.has(reward.category)))
        .join("");
      const sourceLabel = originType === walletCore.ORIGIN_CATALOG ? "Catalog" : "Custom";
      const sourceBadge = `<span class="card-source-badge card-source-${escapeHtml(originType)}">${sourceLabel}</span>`;
      const cpp = comparisonCore.getCardCpp(card);
      const cppBadge = cpp !== 1
        ? `<span class="cpp-badge">${escapeHtml(String(cpp))}¢/pt</span>`
        : "";
      const rotatingBadge = buildRotatingBadge(card);
      const safeId = escapeHtml(card.id);
      const safeName = escapeHtml(card.name);
      const activationToggle = buildActivationToggle(card, safeId, safeName);
      const primaryAction = canEdit
        ? `<button type="button" class="secondary" data-edit-id="${safeId}" aria-label="Edit ${safeName}">Edit</button>`
        : `<button type="button" class="secondary" data-customize-id="${safeId}" aria-label="Customize ${safeName}">Customize</button>`;
      const noteText = formatCardNoteText(card);
      const noteMarkup = noteText
        ? `<p class="card-note">${escapeHtml(noteText)}</p>`
        : "";
      return `
        <li class="card-item card-source-${escapeHtml(originType)} ${canEdit ? "" : "is-readonly"}">
          <div class="card-header">
            <div>
              <div class="card-title">${safeName}</div>
              <div class="issuer-line">
                <div class="issuer">${escapeHtml(formatIssuerAndNetwork(card, "No issuer"))}</div>
                ${sourceBadge}
                ${rotatingBadge}
                ${cppBadge}
              </div>
            </div>
            <div class="card-actions">
              ${activationToggle}
              ${primaryAction}
              <button type="button" class="ghost" data-delete-id="${safeId}" aria-label="Delete ${safeName}">Delete</button>
            </div>
          </div>
          <div class="tags">${tags}</div>
          ${noteMarkup}
        </li>
      `;
    })
    .join("");

  els.cardList.innerHTML = html;
}

function renderCatalog() {
  if (!els.catalogList || !els.catalogCount) return;

  const filtered = catalogCore.filterCatalogCards(state.catalogCards, {
    searchTerm: state.catalogSearch,
    issuer: state.catalogIssuer,
  });
  els.catalogCount.textContent = `${filtered.length} ${filtered.length === 1 ? "card" : "cards"}`;

  if (filtered.length === 0) {
    const hasSearch = Boolean(String(state.catalogSearch || "").trim());
    const hasIssuerFilter = String(state.catalogIssuer || "all").toLowerCase() !== "all";
    const emptyMessage = hasSearch || hasIssuerFilter
      ? "No catalog cards match this search or issuer filter."
      : "Catalog is empty.";
    setStatusNote(els.catalogStatus, "");
    els.catalogList.innerHTML = `<li class="muted catalog-empty">${escapeHtml(emptyMessage)}</li>`;
    return;
  }

  setStatusNote(els.catalogStatus, state.catalogStatusMessage, "success");

  const html = filtered
    .map((rawCard) => {
      const card = resolveCatalogForActiveQuarter(rawCard);
      const hasRewards = Array.isArray(card.rewards) && card.rewards.length > 0;
      const rotatingSet = new Set(card.rotatingCategories || []);
      const tags = card.rewards
        .map((reward) => formatRewardTag(reward, card.rotatingStatus === "active" && rotatingSet.has(reward.category)))
        .join("");
      const rotatingBadge = buildRotatingBadge(card);
      const isAdded = walletCore.catalogCardAlreadyInWallet(state.cards, card.id);
      const addButtonLabel = isAdded
        ? "Added"
        : (hasRewards ? "Add to Wallet" : "No Rewards Data");
      const addButtonClass = isAdded || !hasRewards
        ? "catalog-add-btn catalog-add-status is-added"
        : "catalog-add-btn catalog-add-status";
      const addButtonAttrs = isAdded || !hasRewards
        ? `class="${addButtonClass}" type="button" disabled aria-disabled="true"`
        : `class="${addButtonClass}" type="button" data-catalog-add-id="${escapeHtml(card.id)}"`;
      const feedback = state.catalogFeedbackById[card.id];
      const feedbackMarkup = feedback
        ? `<p class="catalog-feedback is-${escapeHtml(feedback.type || "info")}">${escapeHtml(feedback.message)}</p>`
        : "";
      const noteText = formatCardNoteText(card);
      const noteMarkup = noteText
        ? `<p class="card-note">${escapeHtml(noteText)}</p>`
        : "";
      const rewardsMarkup = hasRewards
        ? `<div class="tags">${tags}</div>`
        : `<div class="tags"><span class="tag tag-muted">Rewards data coming soon</span></div>`;
      return `
        <li class="catalog-item">
          <div class="card-header">
            <div>
              <div class="card-title">${escapeHtml(card.name)}</div>
              <div class="issuer-line">
                <div class="issuer">${escapeHtml(formatIssuerAndNetwork(card, "Unknown"))}</div>
                ${rotatingBadge}
              </div>
            </div>
            <div class="catalog-actions">
              <button ${addButtonAttrs}>${addButtonLabel}</button>
            </div>
          </div>
          ${rewardsMarkup}
          ${noteMarkup}
          ${feedbackMarkup}
        </li>
      `;
    })
    .join("");

  els.catalogList.innerHTML = html;
}

function renderComparison() {
  const category = els.categoryPicker.value || "other";
  const comparisonCards = walletCore.normalizeWalletCards(state.cards).map(resolveForActiveQuarter);
  const scored = comparisonCore.computeComparisonResults(comparisonCards, category);
  const rankingOverflow = els.rankingOverflow;
  els.result.classList.remove("result-callout", "result-empty");

  if (els.emptyCtas) {
    els.emptyCtas.hidden = comparisonCards.length > 0;
  }

  if (comparisonCards.length === 0) {
    state.isRankingExpanded = false;
    setStatusNote(els.compareStatus, "");
    if (rankingOverflow) {
      rankingOverflow.hidden = true;
      rankingOverflow.innerHTML = "";
    }
    els.result.textContent = "Add at least one card to compare.";
    els.result.classList.add("muted", "result-empty");
    els.ranking.innerHTML = "";
    return;
  }

  if (scored.length === 0) {
    state.isRankingExpanded = false;
    setStatusNote(els.compareStatus, "");
    if (rankingOverflow) {
      rankingOverflow.hidden = true;
      rankingOverflow.innerHTML = "";
    }
    els.result.textContent = "No qualifying cards for this category.";
    els.result.classList.add("muted", "result-empty");
    els.ranking.innerHTML = `<li class="muted">Try a different category or add an 'Everything Else' multiplier.</li>`;
    return;
  }

  const showEffectiveRate = scored.some((entry) => entry.cpp !== 1);
  const [best] = scored;
  const hasOverflow = scored.length > DEFAULT_VISIBLE_RANKING_COUNT;
  const visibleScored = hasOverflow && !state.isRankingExpanded
    ? scored.slice(0, DEFAULT_VISIBLE_RANKING_COUNT)
    : scored;
  const hiddenCount = Math.max(scored.length - DEFAULT_VISIBLE_RANKING_COUNT, 0);

  const bestRateText = showEffectiveRate && best.cpp !== 1
    ? `${comparisonCore.formatMultiplier(best.multiplier)} (~${comparisonCore.formatEffectiveRate(best.effectiveRate)})`
    : (showEffectiveRate
      ? comparisonCore.formatEffectiveRate(best.effectiveRate)
      : comparisonCore.formatMultiplier(best.multiplier));

  els.result.classList.remove("muted");
  els.result.classList.add("result-callout");
  els.result.innerHTML = `Best card: <strong>${escapeHtml(best.card.name)}</strong> at <strong>${escapeHtml(bestRateText)}</strong>.`;

  if (rankingOverflow) {
    if (hasOverflow) {
      const overflowMessage = state.isRankingExpanded
        ? `Showing all ${scored.length} qualifying cards`
        : `${hiddenCount} more ${hiddenCount === 1 ? "card" : "cards"} available`;
      rankingOverflow.hidden = false;
      rankingOverflow.innerHTML = `
        <span class="ranking-more-count">${overflowMessage}</span>
        <button
          type="button"
          class="secondary ranking-expand"
          data-ranking-toggle
          aria-expanded="${state.isRankingExpanded ? "true" : "false"}"
        >
          ${state.isRankingExpanded ? "Show fewer" : `View all ${scored.length}`}
        </button>
      `;
    } else {
      state.isRankingExpanded = false;
      rankingOverflow.hidden = true;
      rankingOverflow.innerHTML = "";
    }
  }

  setStatusNote(els.compareStatus, "");

  els.ranking.innerHTML = visibleScored
    .map((entry, idx) => {
      const rateDisplay = showEffectiveRate && entry.cpp !== 1
        ? `${comparisonCore.formatMultiplier(entry.multiplier)} · ${comparisonCore.formatEffectiveRate(entry.effectiveRate)} eff.`
        : (showEffectiveRate
          ? comparisonCore.formatEffectiveRate(entry.effectiveRate)
          : comparisonCore.formatMultiplier(entry.multiplier));
      const rotatingBadge = buildRotatingBadge(entry.card);
      const noteText = formatCardNoteText(entry.card);
      const noteLine = noteText
        ? `<p class="ranking-note">${escapeHtml(noteText)}</p>`
        : "";
      return `
      <li class="${idx === 0 ? "best" : ""}">
        <div>
          <strong>${idx + 1}. ${escapeHtml(entry.card.name)}</strong>
          <span class="ranking-meta"> — ${escapeHtml(rateDisplay)} (${escapeHtml(entry.source)})</span>
          ${rotatingBadge ? ` ${rotatingBadge}` : ""}
        </div>
        ${noteLine}
      </li>`;
    })
    .join("");
}

function buildRotatingBadge(card) {
  if (!card?.rotatingRewards || !card.rotatingStatus) return "";
  const label = catalogCore.formatQuarterLabel(card.activeQuarter || state.activeQuarter);
  if (card.rotatingStatus === "active") {
    return `<span class="rotating-badge">↻ ${escapeHtml(label)}</span>`;
  }
  if (card.rotatingStatus === "inactive") {
    return `<span class="rotating-badge is-inactive">${escapeHtml(label)} Off</span>`;
  }
  return `<span class="rotating-badge is-unscheduled">${escapeHtml(label)} Needs update</span>`;
}

function buildActivationToggle(card, safeId, safeName) {
  if (!card?.rotatingRewards || card.rotatingStatus === "unscheduled") return "";
  const label = catalogCore.formatQuarterLabel(card.activeQuarter || state.activeQuarter);
  const isActive = card.rotatingStatus === "active";
  const btnLabel = isActive ? `Active ${label}` : `Activate ${label}`;
  const cls = isActive ? "activation-toggle" : "activation-toggle is-inactive";
  return `<button type="button" class="${cls}" data-toggle-activation-id="${safeId}" aria-pressed="${isActive}" aria-label="${escapeHtml(isActive ? `Mark ${label} inactive for ${card.name}` : `Activate ${label} for ${card.name}`)}">${escapeHtml(btnLabel)}</button>`;
}

function formatCardNoteText(card) {
  const parts = [];
  if (card?.notes) parts.push(card.notes);
  if (card?.rotatingStatus === "active" && card.rotatingNote) {
    parts.push(card.rotatingNote);
  } else if (card?.rotatingStatus === "inactive") {
    parts.push(`Not activated for ${catalogCore.formatQuarterLabel(card.activeQuarter)}; showing base rewards.`);
  } else if (card?.rotatingStatus === "unscheduled") {
    parts.push(`No rotating schedule saved for ${catalogCore.formatQuarterLabel(card.activeQuarter)} yet; showing base rewards.`);
  }
  return parts.join(" ");
}

function formatRewardTag(reward, isRotating = false) {
  const label = CATEGORIES.find((cat) => cat.id === reward.category)?.label || reward.category;
  const cls = isRotating ? "tag tag-rotating" : "tag";
  const prefix = isRotating ? "↻ " : "";
  return `<span class="${cls}">${prefix}${escapeHtml(label)}: ${escapeHtml(comparisonCore.formatMultiplier(reward.multiplier))}</span>`;
}

function formatIssuerAndNetwork(card, fallback) {
  const issuer = String(card?.issuer || "").trim();
  const network = String(card?.network || "").trim();
  if (issuer && network) {
    return `${issuer} • ${network}`;
  }
  return issuer || network || fallback;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function setStatusNote(element, message, tone = "") {
  if (!element) return;
  const text = String(message || "").trim();
  element.hidden = !text;
  element.textContent = text;
  element.classList.toggle("is-success", tone === "success" && Boolean(text));
  element.classList.toggle("is-editing", tone === "editing" && Boolean(text));
}

function resetForm() {
  state.editingCardId = null;
  els.cardForm.reset();
  els.formTitle.textContent = "Add Custom Card";
  els.saveCardBtn.textContent = "Save Card";
  els.cancelEdit.hidden = true;
  els.rewardRows.innerHTML = "";
  addRewardRow();
  updateDuplicateWarning();
  syncCardFormState();
  syncFormMessaging();
}

function startEdit(cardId) {
  const card = state.cards.find((entry) => entry.id === cardId);
  if (!card || !walletCore.canEditWalletCard(card)) return;

  state.editingCardId = cardId;
  els.formTitle.textContent = "Edit Custom Card";
  els.saveCardBtn.textContent = "Update Card";
  els.cancelEdit.hidden = false;
  populateFormFromCard(card, card.name);
  syncCardFormState();
  syncFormMessaging(card, `Editing ${card.name}. Cancel Edit returns to add mode.`);
  setActiveTab("add");
  revealCustomForm();
}

function startCustomizeFromCard(cardId) {
  const card = state.cards.find((entry) => entry.id === cardId);
  if (!card) return;

  state.editingCardId = null;
  els.formTitle.textContent = "Customize Copy as Custom Card";
  els.saveCardBtn.textContent = "Save Custom Copy";
  els.cancelEdit.hidden = false;
  populateFormFromCard(card, `${card.name} (Custom)`);
  syncCardFormState();
  setStatusNote(
    els.formStatus,
    `Copied ${card.name} into the custom form. Tweak anything and save to add your editable copy.`,
    "editing",
  );
  setActiveTab("add");
  revealCustomForm();
}

function populateFormFromCard(card, nameValue) {
  els.cardName.value = nameValue;
  els.issuer.value = card.issuer || "";
  els.network.value = card.network || "";
  if (els.cardCpp) {
    els.cardCpp.value = card.cpp && card.cpp !== 1 ? String(card.cpp) : "";
  }
  if (els.cardNotes) {
    els.cardNotes.value = card.notes || "";
  }
  els.rewardRows.innerHTML = "";
  card.rewards.forEach((reward) => addRewardRow(reward.category, reward.multiplier));
  if (card.rewards.length === 0) {
    addRewardRow();
  }
  updateDuplicateWarning();
}

function revealCustomForm() {
  els.customFormPanel?.scrollIntoView({ behavior: "smooth", block: "start" });
  els.cardName?.focus();
  els.cardName?.select();
}

function syncCardFormState() {
  const isEditing = Boolean(state.editingCardId);
  els.cardForm.classList.toggle("is-editing", isEditing);
  els.cardForm.dataset.mode = isEditing ? "editing" : "creating";
}

function syncFormMessaging(card = null, statusMessage = "") {
  if (els.formIntro) {
    els.formIntro.textContent = card
      ? "Update this custom card and save when the rewards look right."
      : "Build or update a custom card with clear reward categories.";
  }
  setStatusNote(els.formStatus, statusMessage, card ? "editing" : "");
}

function exportWalletBackup() {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    cards: walletCore.normalizeWalletCards(state.cards),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const dateStamp = payload.exportedAt.slice(0, 10);
  const link = document.createElement("a");
  link.href = url;
  link.download = `card-reward-tracker-backup-${dateStamp}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast(`Exported ${payload.cards.length} ${payload.cards.length === 1 ? "card" : "cards"}.`);
}

async function onImportBackupFile(event) {
  const input = event.target;
  const file = input?.files?.[0];
  if (!file) return;

  try {
    const raw = await file.text();
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : parsed?.cards;
    if (!Array.isArray(list)) {
      throw new Error("Backup file must contain a JSON array of cards.");
    }

    const incoming = walletCore.normalizeWalletCards(list);
    if (incoming.length === 0) {
      throw new Error("No valid cards found in backup file.");
    }

    let nextCards = walletCore.normalizeWalletCards(state.cards);
    let importedCount = 0;

    incoming.forEach((card) => {
      const catalogId = walletCore.getCatalogCardId(card);
      if (catalogId) {
        if (!walletCore.hasCatalogDuplicate(nextCards, catalogId)) {
          nextCards = walletCore.addWalletCard(nextCards, card);
          importedCount += 1;
        }
        return;
      }

      const existingIdx = nextCards.findIndex((entry) => entry.id === card.id);
      if (existingIdx >= 0) {
        nextCards[existingIdx] = card;
      } else {
        nextCards.push(card);
      }
      importedCount += 1;
    });

    const synced = syncCatalogWalletCards(nextCards, state.catalogCards);
    await replaceCards(synced);
    state.cards = synced;
    renderWalletMutationViews();
    showToast(`Imported ${importedCount} ${importedCount === 1 ? "card" : "cards"} from backup.`);
  } catch (error) {
    console.error(error);
    showToast(error?.message || "Could not import backup file.", { duration: 5000 });
  } finally {
    input.value = "";
  }
}

function showToast(message, options = {}) {
  if (!els.toast || !els.toastMessage || !els.toastAction) return;
  const { actionLabel = "", onAction = null, duration = TOAST_DEFAULT_MS } = options;

  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }

  toastActionHandler = onAction;
  els.toastMessage.textContent = message;
  if (actionLabel && typeof onAction === "function") {
    els.toastAction.hidden = false;
    els.toastAction.textContent = actionLabel;
  } else {
    els.toastAction.hidden = true;
    els.toastAction.textContent = "";
  }
  els.toast.hidden = false;

  if (duration > 0) {
    toastTimer = setTimeout(hideToast, duration);
  }
}

function hideToast() {
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
  toastActionHandler = null;
  if (els.toast) {
    els.toast.hidden = true;
  }
}

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_CARDS)) {
        db.createObjectStore(STORE_CARDS, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readCards() {
  const db = await dbPromise;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CARDS, "readonly");
    const store = tx.objectStore(STORE_CARDS);
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

function walletCardsNeedPersistenceMigration(storedCards, normalizedCards) {
  const raw = Array.isArray(storedCards) ? storedCards : [];
  return JSON.stringify(raw) !== JSON.stringify(normalizedCards);
}

function syncCatalogWalletCards(cards, catalogCards) {
  const catalogById = new Map(
    (Array.isArray(catalogCards) ? catalogCards : []).map((catalogCard) => [catalogCard.id, catalogCard]),
  );

  return walletCore.normalizeWalletCards(cards).map((card) => {
    const catalogCardId = walletCore.getCatalogCardId(card);
    if (!catalogCardId) return card;

    const catalogCard = catalogById.get(catalogCardId);
    if (!catalogCard) return card;

    const nextCard = walletCore.normalizeWalletCard({
      ...card,
      name: catalogCard.name || card.name,
      issuer: catalogCard.issuer || card.issuer,
      network: catalogCard.network || card.network,
      notes: catalogCard.notes || "",
      rewards: Array.isArray(catalogCard.rewards) && catalogCard.rewards.length > 0
        ? catalogCard.rewards
        : card.rewards,
      baseRewards: catalogCard.baseRewards,
      rotatingRewards: catalogCard.rotatingRewards,
      createdAt: card.createdAt,
      updatedAt: card.updatedAt,
      originType: card.originType,
      origin: card.origin,
      catalogCardId: card.catalogCardId,
    });

    if (!nextCard) return card;
    if (JSON.stringify(nextCard) === JSON.stringify(card)) return card;
    return nextCard;
  }).filter(Boolean);
}

async function replaceCards(cards) {
  const db = await dbPromise;
  const safeCards = walletCore.normalizeWalletCards(cards);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CARDS, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);

    const store = tx.objectStore(STORE_CARDS);
    store.clear();
    safeCards.forEach((card) => {
      store.put(card);
    });
  });
}

async function saveCard(card) {
  const db = await dbPromise;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CARDS, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(STORE_CARDS).put(card);
  });
}

async function deleteCard(id) {
  const db = await dbPromise;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CARDS, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(STORE_CARDS).delete(id);
  });
}

function promptSwUpdate(worker) {
  if (!worker) return;
  state.waitingWorker = worker;
  showToast("A new version of Card Reward Tracker is ready.", {
    actionLabel: "Refresh",
    duration: 0,
    onAction: () => {
      state.waitingWorker?.postMessage({ type: "SKIP_WAITING" });
    },
  });
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  try {
    let isRefreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (isRefreshing || !state.waitingWorker) return;
      isRefreshing = true;
      window.location.reload();
    });

    const registration = await navigator.serviceWorker.register("./sw.js");
    await registration.update();

    if (registration.waiting) {
      promptSwUpdate(registration.waiting);
    }

    registration.addEventListener("updatefound", () => {
      const candidate = registration.installing;
      if (!candidate) return;

      candidate.addEventListener("statechange", () => {
        if (candidate.state !== "installed") return;
        if (!navigator.serviceWorker.controller) return;
        promptSwUpdate(candidate);
      });
    });
  } catch (error) {
    console.error("Service worker registration failed", error);
  }
}
