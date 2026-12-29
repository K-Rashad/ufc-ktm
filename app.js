const STORAGE_KEY = "ufc-kuthiradam-club-ledger-v1";
const LEGACY_TOURNAMENT_KEY = "ufc-kuthiradam-tournament-v2";
const LEDGER_ID = "ufc-kuthiradam-main";
const START_MONTH = "2027-01";
const isManager =
  new URLSearchParams(window.location.search).get("manage") === "subscriptions";

const initialMembers = [
  { id: "jamsheer", name: "Jamsheer", role: "President" },
  { id: "ponnuttan", name: "Ponnuttan", role: "Vice President" },
  { id: "ajmal", name: "Ajmal", role: "Secretary" },
  { id: "bhagyaraj-unni", name: "Bhagyaraj Unni", role: "Joint Secretary" },
  { id: "risham", name: "Risham", role: "Treasurer" },
  { id: "sujin", name: "Sujin", role: "Treasurer" },
  { id: "navas", name: "Navas", role: "Executive Member" },
  { id: "manu", name: "Manu", role: "Executive Member" },
  { id: "nasif", name: "Nasif", role: "Executive Member" },
  { id: "nisar", name: "Nisar", role: "Executive Member" },
  { id: "afsal", name: "Afsal", role: "Executive Member" },
  { id: "anu", name: "Anu", role: "Executive Member" },
  { id: "faheem", name: "Faheem", role: "Executive Member" },
  { id: "sali", name: "Sali", role: "Executive Member" },
];

const $ = (selector) => document.querySelector(selector);
const today = new Date();
const actualCurrentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
const currentMonth =
  actualCurrentMonth < START_MONTH ? START_MONTH : actualCurrentMonth;

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.members) && saved.payments) {
      return normalizeState(saved);
    }
  } catch {
    // Start with the committee roster if this device has no saved ledger.
  }

  return {
    members: initialMembers.map((member) => ({
      ...member,
      joinMonth: START_MONTH,
    })),
    payments: {},
  };
}

function normalizeState(value) {
  const members =
    value && Array.isArray(value.members) && value.members.length
      ? value.members
      : initialMembers;

  return {
    members: members.map((member) => ({
      ...member,
      joinMonth:
        /^\d{4}-(0[1-9]|1[0-2])$/.test(member.joinMonth || "") &&
        member.joinMonth >= START_MONTH
          ? member.joinMonth
          : START_MONTH,
    })),
    payments:
      value && value.payments && typeof value.payments === "object"
        ? value.payments
        : {},
  };
}

let state = loadState();
let activeMonth = currentMonth;
let cloudClient = null;
let cloudReady = false;

// Clear the old local tournament cache now that this site is a club ledger.
try {
  localStorage.removeItem(LEGACY_TOURNAMENT_KEY);
} catch {
  // Storage may be unavailable in private browsing.
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    toast("Could not save on this device. Check browser storage settings.");
  }
}

function setCloudStatus(message, mode = "") {
  const status = $("#cloudStatus");
  status.textContent = message;
  status.dataset.mode = mode;
}

function cloneState(value) {
  return JSON.parse(JSON.stringify(value));
}

async function syncStateToCloud() {
  if (!cloudClient || !cloudReady || !isManager) {
    setCloudStatus(
      "Open the manager URL and wait for the ledger to load before saving.",
      "error",
    );
    return false;
  }

  setCloudStatus("Saving changes to the shared ledger…", "loading");
  try {
    const { error } = await cloudClient.from("club_ledgers").upsert(
      {
        ledger_id: LEDGER_ID,
        data: state,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "ledger_id" },
    );
    if (error) throw error;
  } catch (error) {
    console.error("Supabase ledger sync error:", error);
    setCloudStatus(
      "Cloud save failed. The shared record was not changed.",
      "error",
    );
    return false;
  }

  setCloudStatus("Saved to the shared club ledger.", "connected");
  return true;
}

async function loadCloudState() {
  setCloudStatus("Loading the shared ledger from Supabase…", "loading");
  try {
    const { data, error } = await cloudClient
      .from("club_ledgers")
      .select("data")
      .eq("ledger_id", LEDGER_ID)
      .maybeSingle();

    if (error) throw error;

    if (data?.data) {
      state = normalizeState(data.data);
    } else {
      // On first use, seed the shared row from this browser's saved roster.
      const { error: saveError } = await cloudClient
        .from("club_ledgers")
        .insert({
          ledger_id: LEDGER_ID,
          data: state,
          updated_at: new Date().toISOString(),
        });
      if (saveError?.code === "23505") {
        const { data: latest, error: reloadError } = await cloudClient
          .from("club_ledgers")
          .select("data")
          .eq("ledger_id", LEDGER_ID)
          .single();
        if (reloadError) throw reloadError;
        if (latest?.data) state = normalizeState(latest.data);
      } else if (saveError) {
        throw saveError;
      }
    }

    cloudReady = true;
    persist();
    renderAll();
    $("#trackerCard").hidden = false;
    $("#monthlyTotal").hidden = false;
    $("#copyManagerLinkBtn").hidden = !isManager;
    $("#accessTitle").textContent = isManager
      ? "Manager link active"
      : "Shared club ledger";
    $("#accessDescription").textContent = isManager
      ? "Manager mode is active. Add members, mark payments, and submit each month’s record."
      : "Read-only view. Use the club manager URL to add members or update payment records.";
    setCloudStatus("Connected · shared subscription data loaded.", "connected");
  } catch (error) {
    console.error("Supabase ledger load error:", error);
    cloudReady = false;
    setCloudStatus(
      "Could not load the shared ledger. Check Supabase table and access policies.",
      "error",
    );
  }
}

async function initCloud() {
  const config = window.UFC_SUPABASE_CONFIG || {};
  if (!config.url || !config.anonKey || !window.supabase?.createClient) {
    setCloudStatus(
      "Supabase is not configured. See SUPABASE_SETUP.md for setup steps.",
      "error",
    );
    return;
  }

  try {
    cloudClient = window.supabase.createClient(config.url, config.anonKey);
    await loadCloudState();
  } catch (error) {
    console.error("Supabase initialization error:", error);
    cloudReady = false;
    setCloudStatus(
      "Could not connect to Supabase. Check the project URL and publishable key.",
      "error",
    );
  }
}

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );
}

function initials(name) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function formatMoney(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
}

function toast(message) {
  const element = $("#toast");
  element.textContent = message;
  element.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => element.classList.remove("show"), 2600);
}

let removeMemberConfirmationResolve = null;

function confirmMemberRemoval(memberName, monthLabel) {
  const dialog = $("#removeMemberDialog");
  $("#removeMemberDescription").textContent =
    `${memberName} will be removed from the roster starting ${monthLabel}. Earlier rosters and saved payment totals will be kept.`;
  dialog.returnValue = "";

  return new Promise((resolve) => {
    removeMemberConfirmationResolve = resolve;
    dialog.showModal();
  });
}

$("#cancelRemoveMemberBtn").addEventListener("click", () => {
  $("#removeMemberDialog").close("cancel");
});

$("#confirmRemoveMemberBtn").addEventListener("click", () => {
  $("#removeMemberDialog").close("remove");
});

$("#removeMemberDialog").addEventListener("close", (event) => {
  const resolve = removeMemberConfirmationResolve;
  removeMemberConfirmationResolve = null;
  resolve?.(event.target.returnValue === "remove");
});

$("#removeMemberDialog").addEventListener("click", (event) => {
  if (event.target === event.currentTarget) {
    event.currentTarget.close("cancel");
  }
});

function getMembersForMonth(month = activeMonth) {
  return state.members.filter(
    (member) =>
      (member.joinMonth || START_MONTH) <= month &&
      (!member.leftMonth || month < member.leftMonth),
  );
}

function getSavedRecord(month = activeMonth) {
  const record = state.payments[month];
  return record && Array.isArray(record.paidIds)
    ? {
        paidIds: record.paidIds,
        fee: Number(record.fee) || 0,
        expense: Number(record.expense) || 0,
        memberCount: Number.isFinite(Number(record.memberCount))
          ? Number(record.memberCount)
          : getMembersForMonth(month).length,
      }
    : {
        paidIds: [],
        fee: 0,
        expense: 0,
        memberCount: getMembersForMonth(month).length,
      };
}

function renderPayments() {
  const record = getSavedRecord();
  const members = getMembersForMonth();
  const paidIds = new Set(record.paidIds);
  const list = $("#paymentList");

  list.innerHTML = members
    .map((member) => {
      const paid = paidIds.has(member.id);
      return `
      <div class="payment-row ${paid ? "is-paid" : ""}">
        <label class="payment-row-main" for="paid-${escapeHtml(member.id)}">
          <span class="payment-member">
            <span class="payment-avatar" aria-hidden="true">${escapeHtml(initials(member.name))}</span>
            <span class="payment-name">${escapeHtml(member.name)}<small>${escapeHtml(member.role)}</small></span>
          </span>
          <span class="payment-status">
            <span class="status-text">${paid ? "Paid" : "Not paid"}</span>
            <input id="paid-${escapeHtml(member.id)}" type="checkbox" data-member-id="${escapeHtml(member.id)}" ${paid ? "checked" : ""} ${isManager ? "" : "disabled"} />
            <span class="custom-check" aria-hidden="true">✓</span>
          </span>
        </label>
        ${isManager ? `<button class="remove-member-btn" type="button" data-remove-member-id="${escapeHtml(member.id)}" aria-label="Remove ${escapeHtml(member.name)}" title="Remove member">Remove</button>` : ""}
      </div>
    `;
    })
    .join("");

  $("#memberCount").textContent = members.length;
  $("#monthlyFee").value = record.fee > 0 ? record.fee : "";
  $("#monthlyFee").placeholder = "Set amount";
  $("#monthlyFee").disabled = !isManager;
  $("#monthlyExpense").value = record.expense > 0 ? record.expense : "";
  $("#monthlyExpense").disabled = !isManager;
  $("#addMemberForm").hidden = !isManager;
  $("#submitPaymentsBtn").hidden = !isManager;
  updateTotals();
  updateSubmitState();
}

function getCheckedIds() {
  const checkedIds = [
    ...document.querySelectorAll("#paymentList [data-member-id]:checked"),
  ].map((checkbox) => checkbox.dataset.memberId);
  const visibleMemberIds = new Set(
    getMembersForMonth().map((member) => member.id),
  );
  const savedHiddenIds = getSavedRecord().paidIds.filter(
    (id) => !visibleMemberIds.has(id),
  );

  return [...new Set([...savedHiddenIds, ...checkedIds])];
}

function sameIds(first, second) {
  if (first.length !== second.length) return false;
  const secondSet = new Set(second);
  return first.every((id) => secondSet.has(id));
}

function updateTotals() {
  const record = getSavedRecord();
  const selectedMonthLabel = new Date(
    `${activeMonth}-01T00:00:00`,
  ).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const count = record.paidIds.length;
  const monthIncome = count * record.fee;
  const monthExpense = record.expense;
  const ledgerMonths = Object.entries(state.payments).filter(
    ([month, saved]) =>
      month >= START_MONTH && saved && Array.isArray(saved.paidIds),
  );
  const overallIncome = ledgerMonths.reduce(
    (sum, [, saved]) => sum + saved.paidIds.length * (Number(saved.fee) || 0),
    0,
  );
  const overallExpense = ledgerMonths.reduce(
    (sum, [, saved]) => sum + (Number(saved.expense) || 0),
    0,
  );

  $("#totalAmount").textContent = formatMoney(overallIncome);
  $("#totalExpense").textContent = formatMoney(overallExpense);
  $("#remainingAmount").textContent = formatMoney(
    overallIncome - overallExpense,
  );
  $("#monthIncome").textContent = formatMoney(monthIncome);
  $("#monthExpense").textContent = formatMoney(monthExpense);
  $("#monthRemaining").textContent = formatMoney(monthIncome - monthExpense);
  $("#monthFinanceTitle").textContent = selectedMonthLabel.toUpperCase();
  $("#totalMeta").textContent =
    `${count} of ${record.memberCount} members paid`;
}

function hasUnsavedChanges() {
  const saved = getSavedRecord();
  const feeValue = Number($("#monthlyFee").value) || 0;
  const expenseValue = Number($("#monthlyExpense").value) || 0;
  return (
    !sameIds(getCheckedIds(), saved.paidIds) ||
    feeValue !== saved.fee ||
    expenseValue !== saved.expense
  );
}

function updateSubmitState() {
  const changed = hasUnsavedChanges();
  const button = $("#submitPaymentsBtn");
  button.disabled = !isManager || !cloudReady || !changed;
  $("#submitHint").textContent = !isManager
    ? "Read-only view. Open the club manager URL to record payment updates."
    : changed
      ? "Payment status changed. Review it and submit the monthly record."
      : "Mark or unmark at least one member to submit changes.";
}

function renderAll() {
  renderPayments();
}

function populateMonthPicker() {
  const picker = $("#monthPicker");
  const startYear = Number(START_MONTH.slice(0, 4));
  const finalYear = Math.max(today.getFullYear() + 10, startYear + 10);
  const options = [];

  for (let year = startYear; year <= finalYear; year += 1) {
    for (let month = 1; month <= 12; month += 1) {
      const value = `${year}-${String(month).padStart(2, "0")}`;
      const label = new Date(year, month - 1, 1).toLocaleDateString("en-IN", {
        month: "long",
        year: "numeric",
      });
      options.push(`<option value="${value}">${label}</option>`);
    }
  }

  picker.innerHTML = options.join("");
  picker.value = currentMonth;
}

populateMonthPicker();
renderAll();

$("#copyManagerLinkBtn").addEventListener("click", async () => {
  const url = new URL(window.location.href);
  url.searchParams.set("manage", "subscriptions");
  try {
    await navigator.clipboard.writeText(url.toString());
    toast("Manager link copied.");
  } catch {
    window.prompt("Copy this club manager link:", url.toString());
  }
});

$("#monthPicker").addEventListener("change", (event) => {
  const changed = hasUnsavedChanges();
  if (
    changed &&
    !window.confirm("Discard the unsaved payment, fee, and expense changes?")
  ) {
    event.target.value = activeMonth;
    return;
  }

  activeMonth =
    event.target.value < START_MONTH
      ? START_MONTH
      : event.target.value || currentMonth;
  event.target.value = activeMonth;
  renderPayments();
});

$("#monthlyFee").addEventListener("input", updateSubmitState);
$("#monthlyExpense").addEventListener("input", updateSubmitState);

$("#paymentList").addEventListener("change", (event) => {
  if (!isManager) return;
  if (!event.target.matches("[data-member-id]")) return;

  const row = event.target.closest(".payment-row");
  const paid = event.target.checked;
  row.classList.toggle("is-paid", paid);
  row.querySelector(".status-text").textContent = paid ? "Paid" : "Not paid";
  updateSubmitState();
});

$("#paymentList").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-remove-member-id]");
  if (!button || !isManager) return;

  const member = state.members.find(
    (candidate) => candidate.id === button.dataset.removeMemberId,
  );
  if (!member) return;
  const monthLabel = new Date(`${activeMonth}-01T00:00:00`).toLocaleDateString(
    "en-IN",
    { month: "long", year: "numeric" },
  );
  if (!(await confirmMemberRemoval(member.name, monthLabel))) return;

  const previousState = cloneState(state);
  member.leftMonth = activeMonth;
  persist();
  renderAll();
  if (await syncStateToCloud()) {
    toast(
      `${member.name} removed starting ${monthLabel}. Past records were kept.`,
    );
  } else {
    state = previousState;
    persist();
    renderAll();
    toast("Member removal was not saved to Supabase.");
  }
});

$("#submitPaymentsBtn").addEventListener("click", async () => {
  if (!isManager) return;
  const paidIds = getCheckedIds();
  if (!hasUnsavedChanges()) {
    updateSubmitState();
    return;
  }

  const fee = Number($("#monthlyFee").value);
  const expense = Number($("#monthlyExpense").value || 0);
  if (!Number.isFinite(fee) || fee < 0 || (paidIds.length > 0 && fee <= 0)) {
    toast("Enter a subscription amount greater than ₹0 when marking payments.");
    $("#monthlyFee").focus();
    return;
  }
  if (!Number.isFinite(expense) || expense < 0) {
    toast("Enter a valid monthly expense of ₹0 or more.");
    $("#monthlyExpense").focus();
    return;
  }

  const previousState = cloneState(state);
  state.payments[activeMonth] = {
    paidIds,
    fee,
    expense,
    memberCount: getMembersForMonth().length,
    submittedAt: new Date().toISOString(),
  };
  persist();
  renderPayments();
  if (await syncStateToCloud()) {
    toast(
      `Monthly record saved · ${formatMoney(paidIds.length * fee)} collected, ${formatMoney(expense)} expenses.`,
    );
  } else {
    state = previousState;
    persist();
    renderAll();
    toast("Payment changes were not saved to Supabase.");
  }
});

$("#addMemberForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isManager) return;
  const input = $("#newMemberName");
  const name = input.value.trim();
  if (!name) {
    input.focus();
    return;
  }

  if (
    getMembersForMonth().some(
      (member) => member.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
    )
  ) {
    toast("That member is already on the list.");
    input.focus();
    return;
  }

  const previousState = cloneState(state);
  state.members.push({
    id: `member-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    role: "Club Member",
    joinMonth: activeMonth,
  });
  const activeRecord = state.payments[activeMonth];
  if (activeRecord && Array.isArray(activeRecord.paidIds)) {
    activeRecord.memberCount = getMembersForMonth().length;
  }
  persist();
  input.value = "";
  renderAll();
  if (await syncStateToCloud()) {
    const monthLabel = new Date(
      `${activeMonth}-01T00:00:00`,
    ).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    toast(`${name} added from ${monthLabel}.`);
  } else {
    state = previousState;
    persist();
    renderAll();
    toast("Member was not saved to Supabase.");
  }
});

initCloud();
