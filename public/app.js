import {
  STORAGE_KEY,
  applyTranslations,
  getLocale,
  localeTag,
  resolveInitialLocale,
  setLocale,
  t,
} from "./i18n.js";
import { buildVietQrUrl } from "./qr.js";

const state = {
  accounts: [],
  webhooks: [],
  config: null,
  lastPayload: null,
  lastQueuedDeliveries: 0,
  deliveries: [],
  activeCommand: 0,
  activeDeliveryId: null,
  qrUrl: null,
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const commands = [
  {
    labelKey: "command.simulate",
    hintKey: "command.hint.simulator",
    run: () => showView("simulator"),
  },
  {
    labelKey: "command.inspect",
    hintKey: "command.hint.deliveries",
    run: () => showView("deliveries"),
  },
  {
    labelKey: "command.addWebhook",
    hintKey: "command.hint.settings",
    run: () => {
      showView("settings");
      openWebhookForm();
    },
  },
  {
    labelKey: "command.addAccount",
    hintKey: "command.hint.settings",
    run: () => {
      showView("settings");
      openDialog($("#account-dialog"), "#account-gateway");
    },
  },
  {
    labelKey: "command.refresh",
    hintKey: "command.hint.action",
    run: () => loadDeliveries(),
  },
];

/** Normalizes API failures so every action produces one localized error message. */
async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      data.error?.message || t("error.http", { status: response.status }),
    );
  return data;
}

function toast(message) {
  const node = document.createElement("div");
  node.className = "toast";
  node.textContent = message;
  $("#toast-stack").append(node);
  window.setTimeout(() => node.remove(), 6000);
}

function announce(message) {
  $("#live-region").textContent = "";
  window.setTimeout(() => {
    $("#live-region").textContent = message;
  }, 10);
}

function formatMoney(value) {
  return new Intl.NumberFormat(localeTag(), {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatTime(value) {
  return value
    ? new Intl.DateTimeFormat(localeTag(), {
        dateStyle: "medium",
        timeStyle: "medium",
        timeZone: "Asia/Ho_Chi_Minh",
      }).format(new Date(value))
    : "—";
}

function escapeHtml(value) {
  const node = document.createElement("span");
  node.textContent = String(value ?? "");
  return node.innerHTML;
}

function statusMarkup(status) {
  const symbols = {
    pending: "○",
    processing: "◌",
    retrying: "↻",
    delivered: "✓",
    failed: "!",
  };
  return `<span class="status status--${status}" data-status="${status}"><span aria-hidden="true">${symbols[status]}</span>${escapeHtml(t(`status.${status}`))}</span>`;
}

function showView(name) {
  $$("[data-view]").forEach((view) => {
    const active = view.dataset.view === name;
    view.hidden = !active;
    view.classList.toggle("is-active", active);
  });
  $$("[data-view-link]").forEach((link) => {
    if (link.dataset.viewLink === name)
      link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  history.replaceState(null, "", `#${name}`);
  if (name === "deliveries") void loadDeliveries();
  if (name === "settings") void loadResources();
  window.scrollTo({ top: $("#app-shell").offsetTop, behavior: "smooth" });
}

function openDialog(dialog, focusSelector) {
  if (!dialog.open) dialog.showModal();
  $("#app-shell").inert = true;
  window.setTimeout(() => $(focusSelector, dialog)?.focus(), 0);
}

function closeDialog(dialog) {
  dialog.close();
  $("#app-shell").inert = false;
}

function bindDialog(dialog) {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog || event.target.closest("[data-close-dialog]"))
      closeDialog(dialog);
  });
  dialog.addEventListener("close", () => {
    $("#app-shell").inert = false;
  });
}

async function copyText(button, value, successKey = "copy.done") {
  await navigator.clipboard.writeText(value);
  const original = button.textContent;
  button.textContent = t(successKey);
  window.setTimeout(() => {
    button.textContent = original;
  }, 2500);
}

function updateCodePreview() {
  if (!state.config) return;
  const regex = new RegExp(state.config.paymentCodeRegex, "i");
  const match = $("#content").value.match(regex)?.[0];
  $("#code-preview").textContent = match?.toUpperCase() ?? "null";
}

function qrInput() {
  const account = state.accounts.find(
    (item) => String(item.id) === $("#account-id").value,
  );
  return {
    acc: account?.accountNumber,
    bank: account?.gateway,
    amount: $("#transfer-amount").value,
    des: $("#content").value,
    template: $("#qr-template").value,
    showinfo: $("#qr-showinfo").checked,
    fullacc: $("#qr-fullacc").checked,
    holder: $("#qr-holder").value,
    store: $("#qr-store").value,
  };
}

/** Updates the cross-origin image directly; no account data passes through this backend. */
function updateQrPreview() {
  const url = buildVietQrUrl(qrInput());
  const preview = $("#qr-preview");
  const image = $("#qr-image");
  state.qrUrl = url;
  $("#qr-copy").disabled = !url;
  $("#qr-download").setAttribute("aria-disabled", String(!url));
  $("#qr-download").href = url
    ? buildVietQrUrl(qrInput(), { download: true })
    : "#";
  $("#qr-url").textContent = url ?? "";
  if (!url) {
    preview.dataset.state = "missing";
    $("#qr-state").textContent = t("qr.missing");
    image.removeAttribute("src");
    return;
  }
  if (image.src === url) return;
  preview.dataset.state = "loading";
  $("#qr-state").textContent = t("qr.loading");
  image.src = url;
}

function setFormBusy(form, busy) {
  const submit = $("[type='submit']", form);
  submit.disabled = busy;
  submit.setAttribute("aria-busy", String(busy));
  if (!submit.dataset.i18nKey) submit.dataset.i18nKey = submit.dataset.i18n;
  submit.textContent = busy ? t("busy.working") : t(submit.dataset.i18nKey);
}

function markInvalid(field, message) {
  field.setAttribute("aria-invalid", "true");
  const helper = field.parentElement.querySelector(".helper");
  if (helper) {
    if (!helper.dataset.defaultText)
      helper.dataset.defaultText = helper.textContent;
    helper.textContent = `⚠ ${message}`;
    helper.classList.add("is-error");
  }
}

function clearInvalid(field) {
  field.removeAttribute("aria-invalid");
  const helper = field.parentElement.querySelector(".helper");
  if (helper?.dataset.defaultText)
    helper.textContent = helper.dataset.defaultText;
  helper?.classList.remove("is-error");
}

function validateForm(form) {
  let valid = true;
  $$("[required]", form).forEach((field) => {
    clearInvalid(field);
    if (!field.checkValidity()) {
      markInvalid(field, t("validation.invalid"));
      valid = false;
    }
  });
  return valid;
}

async function loadConfig() {
  const { config } = await api("/api/config");
  state.config = config;
  updateRuntimeLabels();
  updateCodePreview();
}

function updateRuntimeLabels() {
  if (!state.config) return;
  $("#timezone-label").textContent = t("health.timezone", {
    timezone: "Asia/Ho_Chi_Minh",
  });
  $("#regex-help").textContent = `Regex /${state.config.paymentCodeRegex}/i`;
  $("#private-target-note").textContent = t(
    state.config.privateWebhookTargetsAllowed
      ? "security.privateAllowed"
      : "security.privateBlocked",
  );
}

async function checkHealth() {
  try {
    await api("/ready");
    $("#health-dot").classList.add("is-ready");
    $("#health-label").textContent = t("health.ready");
  } catch {
    $("#health-dot").classList.remove("is-ready");
    $("#health-label").textContent = t("health.unavailable");
  }
}

function renderAccounts() {
  const select = $("#account-id");
  const selected = select.value;
  const deliveryFilter = $("#delivery-account-filter");
  const selectedDeliveryAccount = deliveryFilter.value;
  select.innerHTML = state.accounts.length
    ? state.accounts
        .map(
          (account) =>
            `<option value="${account.id}" ${!account.active ? "disabled" : ""}>${escapeHtml(account.gateway)} · ${escapeHtml(account.accountNumber)} · ${escapeHtml(formatMoney(account.balance))}</option>`,
        )
        .join("")
    : `<option value="">${escapeHtml(t("empty.noAccounts"))}</option>`;
  if (state.accounts.some((account) => String(account.id) === selected))
    select.value = selected;
  deliveryFilter.innerHTML =
    `<option value="">${escapeHtml(t("deliveries.allAccounts"))}</option>` +
    state.accounts
      .map(
        (account) =>
          `<option value="${account.id}">${escapeHtml(account.gateway)} · ${escapeHtml(account.accountNumber)}</option>`,
      )
      .join("");
  if (
    state.accounts.some(
      (account) => String(account.id) === selectedDeliveryAccount,
    )
  )
    deliveryFilter.value = selectedDeliveryAccount;
  $("#account-list").innerHTML = state.accounts.length
    ? state.accounts
        .map(
          (account) =>
            `<article class="resource-row"><div><p class="resource-row__title">${escapeHtml(account.accountName)}</p><p class="resource-row__meta">${escapeHtml(account.gateway)} / ${escapeHtml(account.accountNumber)} / ${escapeHtml(formatMoney(account.balance))}</p></div><span class="status status--${account.active ? "delivered" : "failed"}">${account.active ? "✓" : "!"} ${escapeHtml(t(account.active ? "status.active" : "status.inactive"))}</span></article>`,
        )
        .join("")
    : emptyMarkup(t("account.none"), t("account.addToContinue"));
  updateQrPreview();
}

async function loadAccounts() {
  const { accounts } = await api("/api/accounts");
  state.accounts = accounts;
  renderAccounts();
}

function renderWebhooks() {
  $("#webhook-list").innerHTML = state.webhooks.length
    ? state.webhooks
        .map(
          (webhook) =>
            `<article class="resource-row"><div><p class="resource-row__title">${escapeHtml(webhook.name)}</p><p class="resource-row__meta">${escapeHtml(webhook.url)}</p></div><div class="resource-row__actions"><span class="status status--${webhook.active ? "delivered" : "failed"}">${webhook.active ? "✓" : "!"} ${escapeHtml(t(webhook.active ? "status.active" : "status.inactive"))}</span><button class="button button--quiet" type="button" data-webhook-test="${webhook.id}">${escapeHtml(t("action.test"))}</button><button class="button button--quiet" type="button" data-webhook-edit="${webhook.id}">${escapeHtml(t("action.edit"))}</button></div></article>`,
        )
        .join("")
    : emptyMarkup(t("webhook.none"), t("webhook.addToContinue"));
}

async function loadWebhooks() {
  const { webhooks } = await api("/api/webhooks");
  state.webhooks = webhooks;
  renderWebhooks();
}

async function loadResources() {
  try {
    await Promise.all([loadAccounts(), loadWebhooks()]);
  } catch (error) {
    toast(error.message);
  }
}

function emptyMarkup(message, action) {
  return `<div class="empty-state"><span class="empty-state__icon" aria-hidden="true">∅</span><p>${escapeHtml(message)}</p><span>${escapeHtml(action)}</span></div>`;
}

async function simulate(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!validateForm(form)) return;
  const data = new FormData(form);
  setFormBusy(form, true);
  try {
    const result = await api("/api/transactions/simulate", {
      method: "POST",
      body: JSON.stringify({
        accountId: Number(data.get("accountId")),
        transferAmount: Number(data.get("transferAmount")),
        content: data.get("content"),
        description: data.get("description"),
      }),
    });
    state.lastPayload = result.transaction;
    state.lastQueuedDeliveries = result.queuedDeliveries;
    $("#result-placeholder").hidden = true;
    $("#result-summary").hidden = false;
    $("#result-json").hidden = false;
    $("#result-json").textContent = JSON.stringify(result.transaction, null, 2);
    $("#queued-count").textContent = t("result.queued", {
      count: result.queuedDeliveries,
    });
    $("#result-reference").textContent = result.transaction.referenceCode;
    $("#copy-result").disabled = false;
    announce(
      t("transaction.created", {
        reference: result.transaction.referenceCode,
        count: result.queuedDeliveries,
      }),
    );
    await loadAccounts();
  } catch (error) {
    toast(t("error.simulate", { message: error.message }));
  } finally {
    setFormBusy(form, false);
  }
}

function renderDeliveries() {
  const status = $("#status-filter").value;
  $("#delivery-list").innerHTML = state.deliveries.length
    ? state.deliveries
        .map(
          (delivery) =>
            `<button class="delivery-row" type="button" data-delivery-id="${delivery.id}"><span class="delivery-row__main"><span class="delivery-row__title">#${delivery.id} · ${escapeHtml(delivery.webhookName)} ${statusMarkup(delivery.status)}</span><span class="delivery-row__account">${escapeHtml(delivery.gateway)} · ${escapeHtml(delivery.accountNumber)}</span><span class="delivery-row__meta">TX ${delivery.transactionId} · ${escapeHtml(t("deliveries.attempt", { count: delivery.attemptCount }))} · ${escapeHtml(delivery.webhookUrl)}</span>${delivery.lastError ? `<span class="delivery-row__error">⚠ ${escapeHtml(delivery.lastError)}</span>` : ""}</span><span class="delivery-row__arrow" aria-hidden="true">→</span></button>`,
        )
        .join("")
    : emptyMarkup(
        status
          ? t("deliveries.emptyFiltered", { status: t(`status.${status}`) })
          : t("deliveries.empty"),
        t("action.simulate"),
      );
}

async function loadDeliveries() {
  try {
    const status = $("#status-filter").value;
    const accountId = $("#delivery-account-filter").value;
    const query = new URLSearchParams({ limit: "50", offset: "0" });
    if (status) query.set("status", status);
    if (accountId) query.set("accountId", accountId);
    const { deliveries } = await api(`/api/deliveries?${query}`);
    state.deliveries = deliveries;
    renderDeliveries();
    $("#last-sync").textContent = t("deliveries.synced", {
      time: new Date().toLocaleTimeString(localeTag()),
    });
  } catch (error) {
    $("#delivery-list").innerHTML = emptyMarkup(
      t("deliveries.loadError"),
      t("deliveries.refresh"),
    );
    toast(error.message);
  }
}

function renderDeliveryDetail(delivery, attempts) {
  $("#delivery-title").textContent = t("delivery.title", { id: delivery.id });
  const replayable = ["delivered", "failed"].includes(delivery.status);
  $("#delivery-detail").innerHTML =
    `<div class="detail-grid"><section><dl class="detail-meta"><div><dt>${escapeHtml(t("delivery.status"))}</dt><dd>${statusMarkup(delivery.status)}</dd></div><div><dt>${escapeHtml(t("delivery.attempts"))}</dt><dd>${delivery.attemptCount}</dd></div><div><dt>${escapeHtml(t("delivery.account"))}</dt><dd>${escapeHtml(delivery.gateway)} · ${escapeHtml(delivery.accountNumber)}</dd></div><div><dt>${escapeHtml(t("delivery.webhook"))}</dt><dd>${escapeHtml(delivery.webhookName)}</dd></div><div><dt>${escapeHtml(t("delivery.nextAttempt"))}</dt><dd>${formatTime(delivery.nextAttemptAt)}</dd></div></dl><div class="detail-section"><div class="detail-section__head"><h3>${escapeHtml(t("delivery.payload"))}</h3><button class="text-button" type="button" data-copy-payload>${escapeHtml(t("action.copyJson"))}</button></div><pre class="payload-code">${escapeHtml(JSON.stringify(delivery.payload, null, 2))}</pre></div></section><section><div class="detail-section__head"><h3>${escapeHtml(t("delivery.history"))}</h3>${replayable ? `<button class="button button--accent" type="button" data-replay="${delivery.id}">${escapeHtml(t("action.replay"))}</button>` : ""}</div><div class="attempt-list">${attempts.length ? attempts.map((attempt) => `<article class="attempt"><div class="attempt__head"><strong>${escapeHtml(t("delivery.attempt", { number: attempt.attemptNumber }))}</strong><span>${attempt.responseStatus ?? escapeHtml(t("delivery.network"))}</span></div><p class="attempt__body">${escapeHtml(attempt.errorMessage || attempt.responseBody || t("delivery.noResponse"))}</p><p class="attempt__body">${formatTime(attempt.startedAt)} → ${formatTime(attempt.finishedAt)}</p></article>`).join("") : emptyMarkup(t("delivery.noAttempts"), t("delivery.waitWorker"))}</div></section></div>`;
  $("[data-copy-payload]", $("#delivery-detail")).addEventListener(
    "click",
    (event) =>
      copyText(event.currentTarget, JSON.stringify(delivery.payload, null, 2)),
  );
  $("[data-replay]", $("#delivery-detail"))?.addEventListener("click", () =>
    replayDelivery(delivery.id),
  );
}

async function openDelivery(id, show = true) {
  try {
    const [{ delivery }, { attempts }] = await Promise.all([
      api(`/api/deliveries/${id}`),
      api(`/api/deliveries/${id}/attempts`),
    ]);
    state.activeDeliveryId = id;
    renderDeliveryDetail(delivery, attempts);
    if (show) openDialog($("#delivery-dialog"), "[data-close-dialog]");
  } catch (error) {
    toast(error.message);
  }
}

async function replayDelivery(id) {
  const button = $("[data-replay]");
  button.disabled = true;
  try {
    await api(`/api/deliveries/${id}/replay`, { method: "POST" });
    closeDialog($("#delivery-dialog"));
    await loadDeliveries();
    announce(t("delivery.requeued", { id }));
  } catch (error) {
    button.disabled = false;
    toast(t("error.replay", { message: error.message }));
  }
}

async function createAccount(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!validateForm(form)) return;
  const data = new FormData(form);
  setFormBusy(form, true);
  try {
    await api("/api/accounts", {
      method: "POST",
      body: JSON.stringify({
        gateway: data.get("gateway"),
        accountNumber: data.get("accountNumber"),
        accountName: data.get("accountName"),
        balance: Number(data.get("balance")),
        active: true,
      }),
    });
    closeDialog($("#account-dialog"));
    form.reset();
    await loadAccounts();
    announce(t("account.created"));
  } catch (error) {
    toast(t("error.account", { message: error.message }));
  } finally {
    setFormBusy(form, false);
  }
}

function openWebhookForm(webhook) {
  const form = $("#webhook-form");
  form.reset();
  form.elements.id.value = webhook?.id ?? "";
  form.elements.name.value = webhook?.name ?? "";
  form.elements.url.value = webhook?.url ?? "";
  form.elements.active.checked = webhook?.active ?? true;
  form.elements.apiKey.required = !webhook;
  $("#key-required").textContent = t(
    webhook ? "webhook.keyExisting" : "webhook.keyNew",
  );
  $("#webhook-form-title").textContent = t(
    webhook ? "webhook.editTitle" : "webhook.addTitle",
  );
  openDialog($("#webhook-dialog"), "#webhook-name");
}

async function saveWebhook(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!validateForm(form)) return;
  const data = new FormData(form);
  const id = data.get("id");
  const payload = {
    name: data.get("name"),
    url: data.get("url"),
    active: data.get("active") === "on",
  };
  if (data.get("apiKey")) payload.apiKey = data.get("apiKey");
  setFormBusy(form, true);
  try {
    await api(id ? `/api/webhooks/${id}` : "/api/webhooks", {
      method: id ? "PATCH" : "POST",
      body: JSON.stringify(payload),
    });
    closeDialog($("#webhook-dialog"));
    await loadWebhooks();
    announce(t("webhook.saved"));
  } catch (error) {
    toast(t("error.webhookSave", { message: error.message }));
  } finally {
    setFormBusy(form, false);
  }
}

async function testWebhook(id, button) {
  button.disabled = true;
  const original = button.textContent;
  button.textContent = t("action.testing");
  try {
    await api(`/api/webhooks/${id}/test`, { method: "POST" });
    button.textContent = t("action.reachable");
  } catch (error) {
    button.textContent = t("action.failed");
    toast(t("error.webhookTest", { message: error.message }));
  } finally {
    window.setTimeout(() => {
      button.disabled = false;
      button.textContent = original;
    }, 2500);
  }
}

function renderCommands() {
  const query = $("#command-input").value.toLocaleLowerCase(localeTag());
  const filtered = commands.filter((command) =>
    t(command.labelKey).toLocaleLowerCase(localeTag()).includes(query),
  );
  state.activeCommand = Math.min(
    state.activeCommand,
    Math.max(0, filtered.length - 1),
  );
  $("#command-results").innerHTML = filtered
    .map(
      (command, index) =>
        `<button class="command-item ${index === state.activeCommand ? "is-active" : ""}" type="button" role="option" aria-selected="${index === state.activeCommand}" data-command="${commands.indexOf(command)}"><span>${escapeHtml(t(command.labelKey))}</span><span class="mono-label">${escapeHtml(t(command.hintKey))}</span></button>`,
    )
    .join("");
}

function openCommands() {
  state.activeCommand = 0;
  $("#command-input").value = "";
  renderCommands();
  openDialog($("#command-dialog"), "#command-input");
}
function runCommand(index) {
  closeDialog($("#command-dialog"));
  commands[index]?.run();
}

/** Re-renders copy only; current form values, route, dialogs, and payload state remain intact. */
function changeLocale(locale) {
  setLocale(locale);
  $$('[aria-invalid="true"]').forEach(clearInvalid);
  $$(".helper").forEach((helper) => delete helper.dataset.defaultText);
  applyTranslations();
  $$("[data-locale]").forEach((button) =>
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.locale === getLocale()),
    ),
  );
  updateRuntimeLabels();
  renderAccounts();
  renderWebhooks();
  renderDeliveries();
  renderCommands();
  if (state.lastPayload)
    $("#queued-count").textContent = t("result.queued", {
      count: state.lastQueuedDeliveries,
    });
  if ($("#delivery-dialog").open && state.activeDeliveryId)
    void openDelivery(state.activeDeliveryId, false);
  updateQrPreview();
}

function bindEvents() {
  $$("[data-view-link]").forEach((link) =>
    link.addEventListener("click", (event) => {
      event.preventDefault();
      showView(link.dataset.viewLink);
    }),
  );
  $$("dialog").forEach(bindDialog);
  for (const selector of [
    "#account-id",
    "#transfer-amount",
    "#content",
    "#qr-template",
    "#qr-showinfo",
    "#qr-fullacc",
    "#qr-holder",
    "#qr-store",
  ]) {
    $(selector).addEventListener("input", () => {
      if (selector === "#content") updateCodePreview();
      updateQrPreview();
    });
    $(selector).addEventListener("change", updateQrPreview);
  }
  $("#qr-image").addEventListener("load", () => {
    $("#qr-preview").dataset.state = "ready";
    $("#qr-state").textContent = t("qr.ready");
  });
  $("#qr-image").addEventListener("error", () => {
    $("#qr-preview").dataset.state = "error";
    $("#qr-state").textContent = t("qr.error");
  });
  $("#qr-copy").addEventListener("click", (event) => {
    if (state.qrUrl)
      void copyText(event.currentTarget, state.qrUrl, "qr.urlCopied");
  });
  $("#qr-download").addEventListener("click", (event) => {
    if (!state.qrUrl) event.preventDefault();
  });
  $$("[data-locale]").forEach((button) =>
    button.addEventListener("click", () => changeLocale(button.dataset.locale)),
  );
  $("#simulate-form").addEventListener("submit", simulate);
  $("#copy-result").addEventListener("click", (event) =>
    copyText(event.currentTarget, JSON.stringify(state.lastPayload, null, 2)),
  );
  $("#status-filter").addEventListener("change", loadDeliveries);
  $("#delivery-account-filter").addEventListener("change", loadDeliveries);
  $("#refresh-deliveries").addEventListener("click", loadDeliveries);
  $("#delivery-list").addEventListener("click", (event) => {
    const row = event.target.closest("[data-delivery-id]");
    if (row) void openDelivery(row.dataset.deliveryId);
  });
  $("#account-open").addEventListener("click", () =>
    openDialog($("#account-dialog"), "#account-gateway"),
  );
  $("#webhook-open").addEventListener("click", () => openWebhookForm());
  $("#account-form").addEventListener("submit", createAccount);
  $("#webhook-form").addEventListener("submit", saveWebhook);
  $("#webhook-list").addEventListener("click", (event) => {
    const edit = event.target.closest("[data-webhook-edit]");
    const test = event.target.closest("[data-webhook-test]");
    if (edit)
      openWebhookForm(
        state.webhooks.find(
          (item) => String(item.id) === edit.dataset.webhookEdit,
        ),
      );
    if (test) void testWebhook(test.dataset.webhookTest, test);
  });
  $("#command-open").addEventListener("click", openCommands);
  $("#command-input").addEventListener("input", () => {
    state.activeCommand = 0;
    renderCommands();
  });
  $("#command-results").addEventListener("click", (event) => {
    const item = event.target.closest("[data-command]");
    if (item) runCommand(Number(item.dataset.command));
  });
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      openCommands();
    }
    if (
      $("#command-dialog").open &&
      ["ArrowDown", "ArrowUp", "Enter"].includes(event.key)
    ) {
      event.preventDefault();
      const items = $$("[data-command]", $("#command-results"));
      if (!items.length) return;
      if (event.key === "ArrowDown")
        state.activeCommand = (state.activeCommand + 1) % items.length;
      if (event.key === "ArrowUp")
        state.activeCommand =
          (state.activeCommand - 1 + items.length) % items.length;
      if (event.key === "Enter") return items[state.activeCommand]?.click();
      renderCommands();
    }
  });
  $$("input, textarea, select").forEach((field) => {
    field.addEventListener("blur", () => {
      if (field.required && !field.checkValidity())
        markInvalid(field, t("validation.invalid"));
    });
    field.addEventListener("input", () => {
      if (field.getAttribute("aria-invalid")) clearInvalid(field);
    });
  });
}

async function init() {
  const initialLocale = resolveInitialLocale(
    localStorage.getItem(STORAGE_KEY),
    navigator.language,
  );
  setLocale(initialLocale, { persist: false });
  applyTranslations();
  bindEvents();
  changeLocale(initialLocale);
  showView(
    ["simulator", "deliveries", "settings"].includes(location.hash.slice(1))
      ? location.hash.slice(1)
      : "simulator",
  );
  try {
    await Promise.all([loadConfig(), loadResources(), checkHealth()]);
  } catch (error) {
    toast(t("error.init", { message: error.message }));
  }
  window.setInterval(() => {
    if (!$("#deliveries").hidden) void loadDeliveries();
  }, 2500);
}

void init();
