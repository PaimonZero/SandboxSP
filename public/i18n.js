export const STORAGE_KEY = "sepay-sandbox-locale";
export const SUPPORTED_LOCALES = ["vi", "en"];

export const messages = {
  vi: {
    "document.title": "SePay Sandbox Workbench",
    "document.description":
      "Mô phỏng giao dịch và webhook SePay trên máy local.",
    "a11y.primaryNav": "Điều hướng chính",
    "a11y.close": "Đóng",
    "a11y.qrPreview": "Mã QR chuyển khoản VietQR",
    "a11y.language": "Chọn ngôn ngữ",
    "nav.simulator": "Mô phỏng",
    "nav.deliveries": "Lịch sử gửi",
    "nav.settings": "Cài đặt",
    "command.open": "Đi đến…",
    "command.openLabel": "Mở bảng lệnh",
    "command.search": "Tìm thao tác…",
    "command.searchLabel": "Tìm thao tác",
    "command.navigate": "↑↓ di chuyển",
    "command.select": "↵ mở",
    "command.simulate": "Mô phỏng giao dịch",
    "command.inspect": "Xem lịch sử gửi",
    "command.addWebhook": "Thêm webhook",
    "command.addAccount": "Thêm tài khoản",
    "command.refresh": "Làm mới trạng thái gửi",
    "command.hint.simulator": "Mô phỏng",
    "command.hint.deliveries": "Lịch sử gửi",
    "command.hint.settings": "Cài đặt",
    "command.hint.action": "Thao tác",
    "masthead.title": "Theo dõi dòng tiền.<br />Quan sát từng lần gửi.",
    "health.connecting": "Đang kết nối",
    "health.ready": "API sẵn sàng",
    "health.unavailable": "API không khả dụng",
    "health.timezone": "Múi giờ {timezone}",
    "simulator.title": "Tạo giao dịch tiền vào",
    "simulator.description":
      "Máy chủ trích mã thanh toán, cập nhật số dư, ghi giao dịch và xếp webhook đang bật trong cùng một transaction.",
    "simulator.input": "Thông tin giao dịch",
    "field.account": "Tài khoản",
    "field.accountHelp": "Chọn một tài khoản sandbox đang hoạt động.",
    "field.amount": "Số tiền",
    "field.amountHelp": "Số nguyên dương, đơn vị VND.",
    "field.detectedCode": "Mã nhận diện",
    "field.configuredRegex": "Regex đã cấu hình.",
    "field.content": "Nội dung chuyển khoản",
    "field.contentHelp": "Mã thanh toán chỉ được trích từ trường này.",
    "field.description": "Mô tả",
    "field.descriptionHelp": "Mô tả giao dịch không bắt buộc.",
    "action.simulate": "Mô phỏng giao dịch",
    "result.title": "Payload bất biến",
    "result.clientTitle": "Ứng dụng nhận được gì?",
    "result.clientDescription":
      "JSON bên dưới là nguyên văn request body được lưu khi tạo giao dịch và dùng lại cho mọi lần retry hoặc replay.",
    "result.clientHeaders": "Request headers",
    "result.clientSuccess":
      "Client chỉ cần trả HTTP 2xx. Response body không quyết định thành công.",
    "action.copyJson": "Sao chép JSON",
    "result.empty":
      "Gửi một giao dịch để xem snapshot chính xác đã được xếp hàng.",
    "result.queued": "{count} lượt gửi đã xếp hàng",
    "transaction.created": "Đã tạo giao dịch {reference} với {count} lượt gửi.",
    "qr.title": "VietQR động",
    "qr.description":
      "Ảnh được tải trực tiếp từ vietqr.app; sandbox không tạo hoặc proxy QR.",
    "qr.webhookNotice":
      "QR chỉ điền sẵn thông tin chuyển khoản và không tự gọi webhook. Trong sandbox, hãy bấm Mô phỏng giao dịch để tạo transaction và gửi payload đến các webhook đang bật.",
    "qr.template": "Mẫu QR",
    "qr.template.compact": "Gọn",
    "qr.template.qronly": "Chỉ QR",
    "qr.template.standee": "Standee",
    "qr.showinfo": "Hiện thông tin",
    "qr.fullacc": "Hiện đủ số tài khoản",
    "qr.holder": "Tên chủ tài khoản (tùy chọn)",
    "qr.store": "Tên cửa hàng (tùy chọn)",
    "qr.loading": "Đang tải ảnh QR…",
    "qr.ready": "QR đã sẵn sàng",
    "qr.error": "Không thể tải ảnh QR. Kiểm tra kết nối hoặc thử mẫu khác.",
    "qr.missing": "Chọn tài khoản có số tài khoản và mã ngân hàng để xem QR.",
    "qr.copy": "Sao chép URL",
    "qr.download": "Tải ảnh",
    "qr.urlCopied": "Đã sao chép URL QR.",
    "deliveries.title": "Theo dõi mọi lần gửi",
    "deliveries.polling": "Tự làm mới mỗi 2,5 giây.",
    "deliveries.status": "Trạng thái",
    "deliveries.account": "Tài khoản",
    "deliveries.allAccounts": "Tất cả tài khoản",
    "deliveries.all": "Tất cả trạng thái",
    "deliveries.refresh": "Làm mới",
    "deliveries.notSynced": "Chưa đồng bộ",
    "deliveries.synced": "Đồng bộ lúc {time}",
    "deliveries.attempt": "lần thử {count}",
    "deliveries.empty": "Chưa có lượt gửi.",
    "deliveries.emptyFiltered": "Không có lượt gửi trạng thái {status}.",
    "deliveries.loadError": "Không thể tải lịch sử gửi.",
    "delivery.title": "Lượt gửi #{id}",
    "delivery.status": "Trạng thái",
    "delivery.attempts": "Số lần thử",
    "delivery.webhook": "Webhook",
    "delivery.account": "Tài khoản",
    "delivery.nextAttempt": "Lần thử tiếp theo",
    "delivery.payload": "Snapshot payload",
    "delivery.history": "Lịch sử thử",
    "delivery.attempt": "Lần thử {number}",
    "delivery.network": "mạng",
    "delivery.noResponse": "Hoàn tất, không có response body",
    "delivery.noAttempts": "Chưa có lần gửi nào bắt đầu.",
    "delivery.waitWorker": "Chờ worker xử lý",
    "delivery.requeued": "Lượt gửi {id} đã được xếp lại.",
    "action.replay": "Gửi lại",
    "settings.title": "Tài khoản và endpoint",
    "settings.description":
      "API key chỉ được nhận khi ghi và không bao giờ được trả về. Chỉ dùng giá trị local cho sandbox phát triển này.",
    "settings.accounts": "Tài khoản",
    "settings.webhooks": "Webhook",
    "action.addAccount": "Thêm tài khoản",
    "action.addWebhook": "Thêm webhook",
    "action.edit": "Sửa",
    "action.test": "Kiểm tra",
    "action.testing": "Đang kiểm tra…",
    "action.reachable": "✓ Kết nối được",
    "action.failed": "! Thất bại",
    "account.none": "Chưa có tài khoản.",
    "account.addToContinue": "Thêm tài khoản để tiếp tục.",
    "account.dialogTitle": "Thêm tài khoản",
    "account.gateway": "Ngân hàng / gateway",
    "account.number": "Số tài khoản",
    "account.name": "Tên tài khoản",
    "account.balance": "Số dư đầu kỳ",
    "account.create": "Tạo tài khoản",
    "account.created": "Đã tạo tài khoản.",
    "webhook.none": "Chưa có webhook endpoint.",
    "webhook.addToContinue": "Thêm webhook để tiếp tục.",
    "webhook.addTitle": "Thêm webhook",
    "webhook.editTitle": "Sửa webhook",
    "webhook.name": "Tên",
    "webhook.url": "URL HTTP(S)",
    "webhook.apiKey": "API key",
    "webhook.keyNew": "*",
    "webhook.keyExisting": "(để trống để giữ giá trị hiện tại)",
    "webhook.keyHelp": "Được lưu phía máy chủ và không bao giờ trả về.",
    "webhook.active": "Đang hoạt động",
    "webhook.save": "Lưu webhook",
    "webhook.saved": "Đã lưu webhook.",
    "security.privateAllowed":
      "⚠ Webhook private đang được cho phép khi phát triển local. Hãy tắt ở môi trường công khai.",
    "security.privateBlocked":
      "✓ IP private dạng literal và localhost đang bị chặn.",
    "status.pending": "Đang chờ",
    "status.processing": "Đang xử lý",
    "status.retrying": "Đang thử lại",
    "status.delivered": "Đã gửi",
    "status.failed": "Thất bại",
    "status.active": "hoạt động",
    "status.inactive": "tạm dừng",
    "footer.local": "Chỉ dùng để phát triển local",
    "validation.invalid":
      "Giá trị bắt buộc hoặc sai định dạng. Hãy kiểm tra và thử lại.",
    "busy.working": "Đang xử lý…",
    "copy.done": "✓ Đã sao chép",
    "error.http": "Yêu cầu thất bại với HTTP {status}",
    "error.simulate": "Không thể mô phỏng giao dịch. {message}",
    "error.replay": "Không thể gửi lại. {message}",
    "error.account": "Không thể tạo tài khoản. {message}",
    "error.webhookSave": "Không thể lưu webhook. {message}",
    "error.webhookTest": "Kiểm tra webhook thất bại. {message}",
    "error.init": "Khởi tạo sandbox thất bại. {message}",
    "empty.noAccounts": "Không có tài khoản khả dụng",
  },
  en: {
    "document.title": "SePay Sandbox Workbench",
    "document.description":
      "Operate a local SePay transaction and webhook sandbox.",
    "a11y.primaryNav": "Primary navigation",
    "a11y.close": "Close",
    "a11y.qrPreview": "VietQR bank transfer QR code",
    "a11y.language": "Choose language",
    "nav.simulator": "Simulator",
    "nav.deliveries": "Deliveries",
    "nav.settings": "Settings",
    "command.open": "Jump to…",
    "command.openLabel": "Open command palette",
    "command.search": "Search actions…",
    "command.searchLabel": "Search actions",
    "command.navigate": "↑↓ navigate",
    "command.select": "↵ open",
    "command.simulate": "Simulate a transfer",
    "command.inspect": "Inspect delivery log",
    "command.addWebhook": "Add a webhook",
    "command.addAccount": "Add an account",
    "command.refresh": "Refresh delivery state",
    "command.hint.simulator": "Simulator",
    "command.hint.deliveries": "Deliveries",
    "command.hint.settings": "Settings",
    "command.hint.action": "Action",
    "masthead.title": "Trace the money.<br />Watch the delivery.",
    "health.connecting": "Connecting",
    "health.ready": "API ready",
    "health.unavailable": "API unavailable",
    "health.timezone": "Timezone {timezone}",
    "simulator.title": "Create an incoming transfer",
    "simulator.description":
      "The server extracts the payment code, updates balance, records the transaction, and queues active webhooks in one transaction.",
    "simulator.input": "Transaction input",
    "field.account": "Account",
    "field.accountHelp": "Select an active sandbox account.",
    "field.amount": "Amount",
    "field.amountHelp": "Positive integer in VND.",
    "field.detectedCode": "Detected code",
    "field.configuredRegex": "Configured regex.",
    "field.content": "Content",
    "field.contentHelp": "The code is derived from this field only.",
    "field.description": "Description",
    "field.descriptionHelp": "Optional transfer description.",
    "action.simulate": "Simulate transfer",
    "result.title": "Immutable payload",
    "result.clientTitle": "What does the client receive?",
    "result.clientDescription":
      "The JSON below is the exact request body snapshotted when the transaction is created and reused for every retry or replay.",
    "result.clientHeaders": "Request headers",
    "result.clientSuccess":
      "The client only needs to return HTTP 2xx. Its response body does not determine success.",
    "action.copyJson": "Copy JSON",
    "result.empty": "Submit a transfer to inspect the exact queued snapshot.",
    "result.queued": "{count} queued",
    "transaction.created":
      "Transaction {reference} created with {count} deliveries queued.",
    "qr.title": "Dynamic VietQR",
    "qr.description":
      "The image loads directly from vietqr.app; the sandbox does not generate or proxy QR data.",
    "qr.webhookNotice":
      "The QR only pre-fills bank transfer data and never calls a webhook. In the sandbox, click Simulate transfer to create a transaction and send its payload to active webhooks.",
    "qr.template": "QR template",
    "qr.template.compact": "Compact",
    "qr.template.qronly": "QR only",
    "qr.template.standee": "Standee",
    "qr.showinfo": "Show information",
    "qr.fullacc": "Show full account number",
    "qr.holder": "Account holder (optional)",
    "qr.store": "Store name (optional)",
    "qr.loading": "Loading QR image…",
    "qr.ready": "QR is ready",
    "qr.error":
      "The QR image could not load. Check the connection or try another template.",
    "qr.missing":
      "Select an account with an account number and bank code to preview QR.",
    "qr.copy": "Copy URL",
    "qr.download": "Download image",
    "qr.urlCopied": "QR URL copied.",
    "deliveries.title": "Follow every attempt",
    "deliveries.polling": "Auto-refreshing every 2.5 seconds.",
    "deliveries.status": "Status",
    "deliveries.account": "Account",
    "deliveries.allAccounts": "All accounts",
    "deliveries.all": "All statuses",
    "deliveries.refresh": "Refresh now",
    "deliveries.notSynced": "Not synced",
    "deliveries.synced": "Synced {time}",
    "deliveries.attempt": "attempt {count}",
    "deliveries.empty": "No deliveries yet.",
    "deliveries.emptyFiltered": "No {status} deliveries.",
    "deliveries.loadError": "Delivery log could not be loaded.",
    "delivery.title": "Delivery #{id}",
    "delivery.status": "Status",
    "delivery.attempts": "Attempts",
    "delivery.webhook": "Webhook",
    "delivery.account": "Account",
    "delivery.nextAttempt": "Next attempt",
    "delivery.payload": "Payload snapshot",
    "delivery.history": "Attempt history",
    "delivery.attempt": "Attempt {number}",
    "delivery.network": "network",
    "delivery.noResponse": "Completed without response body",
    "delivery.noAttempts": "No attempt has started.",
    "delivery.waitWorker": "Wait for the worker",
    "delivery.requeued": "Delivery {id} requeued.",
    "action.replay": "Replay",
    "settings.title": "Accounts and endpoints",
    "settings.description":
      "API keys are accepted for writes but never returned. Use local-only values for this development sandbox.",
    "settings.accounts": "Accounts",
    "settings.webhooks": "Webhooks",
    "action.addAccount": "Add account",
    "action.addWebhook": "Add webhook",
    "action.edit": "Edit",
    "action.test": "Test",
    "action.testing": "Testing…",
    "action.reachable": "✓ Reachable",
    "action.failed": "! Failed",
    "account.none": "No accounts yet.",
    "account.addToContinue": "Add account to continue.",
    "account.dialogTitle": "Add account",
    "account.gateway": "Gateway / bank",
    "account.number": "Account number",
    "account.name": "Account name",
    "account.balance": "Opening balance",
    "account.create": "Create account",
    "account.created": "Account created.",
    "webhook.none": "No webhook endpoints yet.",
    "webhook.addToContinue": "Add webhook to continue.",
    "webhook.addTitle": "Add webhook",
    "webhook.editTitle": "Edit webhook",
    "webhook.name": "Name",
    "webhook.url": "HTTP(S) URL",
    "webhook.apiKey": "API key",
    "webhook.keyNew": "*",
    "webhook.keyExisting": "(leave blank to keep current)",
    "webhook.keyHelp": "Stored server-side and never returned.",
    "webhook.active": "Active",
    "webhook.save": "Save webhook",
    "webhook.saved": "Webhook saved.",
    "security.privateAllowed":
      "⚠ Private webhook targets are enabled for local development. Disable them in exposed environments.",
    "security.privateBlocked":
      "✓ Private literal IP and localhost webhook targets are blocked.",
    "status.pending": "Pending",
    "status.processing": "Processing",
    "status.retrying": "Retrying",
    "status.delivered": "Delivered",
    "status.failed": "Failed",
    "status.active": "active",
    "status.inactive": "inactive",
    "footer.local": "Local development only",
    "validation.invalid":
      "This value is required or has an invalid format. Check it and try again.",
    "busy.working": "Working…",
    "copy.done": "✓ Copied",
    "error.http": "Request failed with HTTP {status}",
    "error.simulate": "Could not simulate transfer. {message}",
    "error.replay": "Could not replay delivery. {message}",
    "error.account": "Could not create account. {message}",
    "error.webhookSave": "Could not save webhook. {message}",
    "error.webhookTest": "Webhook test failed. {message}",
    "error.init": "Sandbox initialization failed. {message}",
    "empty.noAccounts": "No accounts available",
  },
};

let currentLocale = "vi";

/** Selects English only for an explicit English preference; all other locales fall back to Vietnamese. */
export function resolveInitialLocale(storedLocale, browserLocale) {
  if (SUPPORTED_LOCALES.includes(storedLocale)) return storedLocale;
  return String(browserLocale ?? "")
    .toLowerCase()
    .startsWith("en")
    ? "en"
    : "vi";
}

export function getLocale() {
  return currentLocale;
}

export function setLocale(locale, { persist = true } = {}) {
  currentLocale = SUPPORTED_LOCALES.includes(locale) ? locale : "vi";
  document.documentElement.lang = currentLocale;
  if (persist) localStorage.setItem(STORAGE_KEY, currentLocale);
  return currentLocale;
}

export function t(key, values = {}) {
  const template = messages[currentLocale][key] ?? messages.vi[key] ?? key;
  return Object.entries(values).reduce(
    (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
    template,
  );
}

/** Applies centralized copy without replacing form values or interactive state. */
export function applyTranslations(root = document) {
  root.querySelectorAll("[data-i18n]").forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });
  root.querySelectorAll("[data-i18n-html]").forEach((node) => {
    node.innerHTML = t(node.dataset.i18nHtml);
  });
  const attributes = [
    ["aria-label", "i18nAriaLabel"],
    ["placeholder", "i18nPlaceholder"],
    ["title", "i18nTitle"],
    ["alt", "i18nAlt"],
  ];
  for (const [attribute, dataKey] of attributes) {
    root.querySelectorAll("[data-i18n-" + attribute + "]").forEach((node) => {
      node.setAttribute(attribute, t(node.dataset[dataKey]));
    });
  }
  document.title = t("document.title");
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute("content", t("document.description"));
}

export function localeTag() {
  return currentLocale === "en" ? "en-US" : "vi-VN";
}
