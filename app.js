const STORAGE_KEY = "selvedge-products-v1";
const PROFILE_STORAGE_KEY = "selvedge-company-profile-v1";
const CASH_STORAGE_KEY = "selvedge-cash-balance-v1";
const THEME_STORAGE_KEY = "selvedge-display-theme-v1";
const USER_PROFILE_STORAGE_KEY = "selvedge-user-profile-v1";
const STAFF_STORAGE_KEY = "selvedge-staff-v1";
const availableThemes = new Set(["default", "white", "black"]);
const attendanceStatuses = new Set(["Present", "Absent", "Leave"]);
const defaultUserProfile = {
  name: "",
  role: "",
  email: "",
  phone: "",
  emergencyContactName: "",
  emergencyContactPhone: "",
  photo: ""
};
const defaultProfile = {
  businessName: "Your textile company",
  contactName: "",
  email: "",
  phone: "",
  address: ""
};
const starterProducts = [
  { id: "p-1001", name: "Natural Cotton Twill", sku: "CT-2401", category: "Cotton", quantity: 420, price: 285, image: "" },
  { id: "p-1002", name: "Indigo Denim 12oz", sku: "DN-1208", category: "Denim", quantity: 185, price: 460, image: "" },
  { id: "p-1003", name: "Washed Linen Blend", sku: "LN-0815", category: "Linen", quantity: 18, price: 520, image: "" },
  { id: "p-1004", name: "Soft Rib Knit", sku: "KN-3102", category: "Knit", quantity: 260, price: 340, image: "" },
  { id: "p-1005", name: "Heritage Checks", sku: "CH-0703", category: "Woven", quantity: 12, price: 375, image: "" }
];

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const elements = {
  rows: $("#product-rows"),
  search: $("#search-input"),
  count: $("#result-count"),
  empty: $("#empty-state"),
  dialog: $("#product-dialog"),
  imageDialog: $("#product-image-dialog"),
  form: $("#product-form"),
  toast: $("#toast"),
  invoiceItems: $("#invoice-items"),
  staffRows: $("#staff-rows"),
  staffTable: $("#staff-table"),
  staffEmpty: $("#staff-empty"),
  payrollMonth: $("#payroll-month"),
  payrollPeriod: $("#payroll-period"),
  payrollTotal: $("#payroll-total"),
  payrollOutstanding: $("#payroll-outstanding"),
  payrollPaymentSummary: $("#payroll-payment-summary"),
  staffDialog: $("#staff-dialog"),
  staffForm: $("#staff-form")
};
$(".profile-main-column").prepend($("#personal-profile"));
let products = loadProducts();
let staff = loadStaff();
let profile = loadProfile();
let cashBalance = loadCashBalance();
let userProfile = loadUserProfile();
let toastTimer;
let pendingImage = "";
let pendingUserPhoto = null;
let payrollMonth = localDateInputValue().slice(0, 7);

function loadUserProfile() {
  try {
    const saved = localStorage.getItem(USER_PROFILE_STORAGE_KEY);
    if (!saved) return { ...defaultUserProfile };
    const parsed = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Saved personal profile has an invalid format.");
    }
    return { ...defaultUserProfile, ...parsed };
  } catch (error) {
    console.error("Could not load the personal profile.", error);
    return { ...defaultUserProfile };
  }
}

function localDateInputValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function loadTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return availableThemes.has(saved) ? saved : "default";
  } catch (error) {
    console.error("Could not load the display theme.", error);
    return "default";
  }
}

function applyTheme(theme, persist = false) {
  if (!availableThemes.has(theme)) return;
  document.documentElement.dataset.theme = theme;
  const selectedTheme = $(`input[name="appearance-theme"][value="${theme}"]`);
  if (selectedTheme) selectedTheme.checked = true;
  const themeColor = { default: "#f5f4f0", white: "#ffffff", black: "#11150f" };
  $("meta[name='theme-color']").content = themeColor[theme];
  if (!persist) return;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
    showToast(`${theme.charAt(0).toUpperCase()}${theme.slice(1)} theme applied.`);
  } catch (error) {
    console.error("Could not save the display theme.", error);
    showToast("Theme changed, but could not be saved on this device.", true);
  }
}

function loadCashBalance() {
  try {
    const saved = localStorage.getItem(CASH_STORAGE_KEY);
    if (saved === null) return 0;
    const amount = Number(saved);
    if (!Number.isFinite(amount) || amount < 0) throw new Error("Saved cash balance is invalid.");
    return amount;
  } catch (error) {
    console.error("Could not load the cash balance.", error);
    return 0;
  }
}

function loadProfile() {
  try {
    const saved = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!saved) return { ...defaultProfile };
    const parsed = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Saved company profile has an invalid format.");
    }
    return { ...defaultProfile, ...parsed };
  } catch (error) {
    console.error("Could not load the company profile.", error);
    return { ...defaultProfile };
  }
}

function renderCompanyBrand() {
  const savedName = typeof profile.businessName === "string" ? profile.businessName.trim() : "";
  const companyName = !savedName || savedName === defaultProfile.businessName ? "M Tanish" : savedName;
  $$("[data-company-name]").forEach(element => {
    element.textContent = companyName;
  });
  $(".brand").setAttribute("aria-label", `${companyName} home`);
  document.title = `${companyName} — Textile inventory & billing`;
}

function loadProducts() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return [...starterProducts];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) throw new Error("Saved catalogue has an invalid format.");
    return parsed;
  } catch (error) {
    console.error("Could not load the saved catalogue.", error);
    return [...starterProducts];
  }
}

function loadStaff() {
  try {
    const saved = localStorage.getItem(STAFF_STORAGE_KEY);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) throw new Error("Saved staff list has an invalid format.");
    return parsed.map((member, index) => {
      if (!member || typeof member !== "object" || Array.isArray(member)) {
        throw new Error(`Saved staff member ${index + 1} has an invalid format.`);
      }
      const monthlyPay = member.monthlyPay == null ? 0 : Number(member.monthlyPay);
      if (!member.id || !String(member.name || "").trim() || !String(member.role || "").trim() || !Number.isFinite(monthlyPay) || monthlyPay < 0) {
        throw new Error(`Saved staff member ${index + 1} has invalid details.`);
      }
      const dailyRate = member.dailyRate == null ? null : Number(member.dailyRate);
      if (dailyRate !== null && (!Number.isFinite(dailyRate) || dailyRate < 0)) {
        throw new Error(`Saved daily rate for staff member ${index + 1} is invalid.`);
      }
      const attendance = member.attendance || {};
      if (typeof attendance !== "object" || Array.isArray(attendance)) {
        throw new Error(`Saved attendance for staff member ${index + 1} has an invalid format.`);
      }
      Object.entries(attendance).forEach(([date, status]) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !attendanceStatuses.has(status)) {
          throw new Error(`Saved attendance for staff member ${index + 1} has an invalid entry.`);
        }
      });
      const payrollDays = member.payrollDays || {};
      if (typeof payrollDays !== "object" || Array.isArray(payrollDays)) {
        throw new Error(`Saved payroll days for staff member ${index + 1} have an invalid format.`);
      }
      Object.entries(payrollDays).forEach(([month, days]) => {
        const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
        const daysInMonth = match ? new Date(Number(match[1]), Number(match[2]), 0).getDate() : 0;
        if (!match || !Number.isInteger(Number(days)) || Number(days) < 0 || Number(days) > daysInMonth) {
          throw new Error(`Saved payroll days for staff member ${index + 1} have an invalid entry.`);
        }
      });
      const savedManualAmounts = member.manualAmounts || {};
      if (typeof savedManualAmounts !== "object" || Array.isArray(savedManualAmounts)) {
        throw new Error(`Saved manual payroll amounts for staff member ${index + 1} have an invalid format.`);
      }
      const manualAmounts = {};
      Object.entries(savedManualAmounts).forEach(([month, amount]) => {
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !Number.isFinite(Number(amount)) || Number(amount) < 0) {
          throw new Error(`Saved manual payroll amount for staff member ${index + 1} has an invalid entry.`);
        }
        manualAmounts[month] = Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
      });
      const payments = member.payments || {};
      if (typeof payments !== "object" || Array.isArray(payments)) {
        throw new Error(`Saved payroll payments for staff member ${index + 1} have an invalid format.`);
      }
      Object.entries(payments).forEach(([month, payment]) => {
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !payment || typeof payment !== "object" || Array.isArray(payment) || !Number.isFinite(Number(payment.paidAmount)) || Number(payment.paidAmount) < 0) {
          throw new Error(`Saved payroll payment for staff member ${index + 1} has an invalid entry.`);
        }
      });
      return {
        id: String(member.id),
        name: String(member.name).trim(),
        role: String(member.role).trim(),
        phone: String(member.phone || "").trim(),
        email: String(member.email || "").trim(),
        monthlyPay,
        dailyRate,
        notes: String(member.notes || "").trim(),
        attendance: { ...attendance },
        payrollDays: { ...payrollDays },
        manualAmounts: { ...manualAmounts },
        payments: { ...payments }
      };
    });
  } catch (error) {
    console.error("Could not load the staff list.", error);
    return [];
  }
}

function saveProducts(nextProducts) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextProducts));
    window.erpCloud?.scheduleSave();
    return true;
  } catch (error) {
    console.error("Could not save the catalogue.", error);
    showToast("Could not save catalogue changes on this device. Check available browser storage.", true);
    return false;
  }
}

function saveStaff(nextStaff) {
  try {
    localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(nextStaff));
    window.erpCloud?.scheduleSave();
    return true;
  } catch (error) {
    console.error("Could not save the staff list.", error);
    showToast("Could not save staff changes on this device. Check available browser storage.", true);
    return false;
  }
}

function createId(prefix) {
  if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function safeImageDataUrl(value) {
  if (typeof value !== "string" || value.length > 1500000) return "";
  return /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : "";
}

function money(value) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(Number(value) || 0);
}

function showToast(message, isError = false) {
  elements.toast.textContent = message;
  elements.toast.classList.toggle("error", isError);
  elements.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elements.toast.classList.remove("show"), 2800);
}

function renderProfileIdentity() {
  const identityAvatar = $("#profile-identity-avatar");
  identityAvatar.replaceChildren();
  const photo = safeImageDataUrl(userProfile.photo);
  if (photo) {
    const image = document.createElement("img");
    image.src = photo;
    image.alt = "";
    identityAvatar.append(image);
  } else {
    const initial = userProfile.name.trim().charAt(0).toUpperCase() || "Y";
    identityAvatar.textContent = initial;
  }
  $("#profile-identity-name").textContent = userProfile.name.trim() || "Your profile";
}

function renderUserPhotoPreview(photo) {
  const preview = $("#user-photo-preview");
  const identityAvatar = $("#profile-identity-avatar");
  const safePhoto = safeImageDataUrl(photo);
  preview.replaceChildren();
  identityAvatar.replaceChildren();
  if (safePhoto) {
    const image = document.createElement("img");
    image.src = safePhoto;
    image.alt = "";
    preview.append(image);
    identityAvatar.append(image.cloneNode());
  } else {
    const initial = ($("#user-name").value.trim() || userProfile.name).charAt(0).toUpperCase() || "Y";
    preview.textContent = initial;
    identityAvatar.textContent = initial;
  }
  $("#profile-identity-name").textContent = $("#user-name").value.trim() || userProfile.name.trim() || "Your profile";
  $("#remove-user-photo").hidden = !photo;
}

function updateDashboard() {
  $("#stat-products").textContent = products.length;
  $("#stat-stock").textContent = products.reduce((sum, product) => sum + (Number(product.quantity) || 0), 0).toLocaleString("en-IN");
  $("#stat-low").textContent = products.filter(product => Number(product.quantity) < 25).length;
  $("#stat-value").textContent = money(products.reduce((sum, product) => sum + (Number(product.quantity) || 0) * (Number(product.price) || 0), 0));
  $("#stat-cash").textContent = money(cashBalance);
}

function getPayrollPeriod() {
  const [year, month] = payrollMonth.split("-").map(Number);
  const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;
  return {
    monthPrefix,
    daysInMonth: new Date(year, month, 0).getDate(),
    label: new Date(year, month - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" })
  };
}

function calculateStaffPayroll(member, period) {
  const recordedDays = Object.entries(member.attendance).filter(([date, status]) =>
    date.startsWith(`${period.monthPrefix}-`) && (status === "Present" || status === "Leave")
  ).length;
  const payableDays = member.payrollDays[period.monthPrefix] ?? recordedDays;
  const rawDailyRate = member.dailyRate ?? member.monthlyPay / period.daysInMonth;
  const dailyRate = Math.round((rawDailyRate + Number.EPSILON) * 100) / 100;
  const calculatedAmount = Math.round((dailyRate * payableDays + Number.EPSILON) * 100) / 100;
  const amountDue = member.manualAmounts[period.monthPrefix] ?? calculatedAmount;
  return { dailyRate, payableDays, amountDue };
}

function clearManualAmountForMonth(member, monthPrefix) {
  const manualAmounts = { ...member.manualAmounts };
  delete manualAmounts[monthPrefix];
  return manualAmounts;
}

function updateStaffSummary() {
  const period = getPayrollPeriod();
  const totals = staff.reduce((result, member) => {
    const payroll = calculateStaffPayroll(member, period);
    const paidAmount = member.payments[period.monthPrefix]?.paidAmount || 0;
    result.total += payroll.amountDue;
    result.outstanding += Math.max(0, payroll.amountDue - paidAmount);
    if (payroll.amountDue > 0 && paidAmount >= payroll.amountDue) result.paid++;
    else if (payroll.amountDue > paidAmount) result.unpaid++;
    return result;
  }, { total: 0, outstanding: 0, paid: 0, unpaid: 0 });
  elements.payrollPeriod.textContent = period.label;
  elements.payrollTotal.textContent = money(totals.total);
  elements.payrollOutstanding.textContent = money(totals.outstanding);
  elements.payrollPaymentSummary.textContent = `${totals.paid} paid · ${totals.unpaid} unpaid`;
}

function renderStaff() {
  const period = getPayrollPeriod();
  elements.staffRows.innerHTML = staff.map(member => {
    const payroll = calculateStaffPayroll(member, period);
    const payment = member.payments[period.monthPrefix];
    const paidAmount = payment?.paidAmount || 0;
    const isPaid = payroll.amountDue > 0 && paidAmount >= payroll.amountDue;
    const isPartPaid = paidAmount > 0 && paidAmount < payroll.amountDue;
    const paymentButtonLabel = payroll.amountDue === 0
      ? "No pay due"
      : isPaid
        ? "Mark unpaid"
        : isPartPaid
          ? "Confirm balance"
          : "Confirm paid";
    return `<tr data-id="${escapeHtml(member.id)}">
      <td><span class="staff-name">${escapeHtml(member.name)}</span></td>
      <td>${escapeHtml(member.role)}</td>
      <td>${escapeHtml(member.phone || "—")}</td>
      <td>${escapeHtml(member.email || "—")}</td>
      <td><input class="staff-payroll-input staff-daily-rate" type="number" min="0" step="0.01" value="${payroll.dailyRate.toFixed(2)}" aria-label="Daily rate for ${escapeHtml(member.name)}"></td>
      <td><input class="staff-payroll-input staff-payroll-days" type="number" min="0" max="${period.daysInMonth}" step="1" value="${payroll.payableDays}" aria-label="Attendance days for ${escapeHtml(member.name)} in ${escapeHtml(period.label)}"></td>
      <td class="staff-pay-due"><input class="staff-payroll-input staff-payroll-amount" type="number" min="0" step="0.01" value="${payroll.amountDue.toFixed(2)}" aria-label="Amount due for ${escapeHtml(member.name)}"></td>
      <td class="payment-cell"><button type="button" class="staff-payment-action${isPaid ? " is-paid" : isPartPaid ? " is-part-paid" : ""}" data-staff-payment${payroll.amountDue === 0 ? " disabled" : ""} aria-label="${escapeHtml(paymentButtonLabel)} for ${escapeHtml(member.name)} in ${escapeHtml(period.label)}">${paymentButtonLabel}</button></td>
      <td class="row-actions action-cell"><button type="button" class="icon-button edit-staff" title="Edit staff member" aria-label="Edit ${escapeHtml(member.name)}">✎</button><button type="button" class="icon-button delete-staff" title="Delete staff member" aria-label="Delete ${escapeHtml(member.name)}">×</button></td>
    </tr>`;
  }).join("");
  elements.staffTable.hidden = staff.length === 0;
  elements.staffEmpty.hidden = staff.length !== 0;
  updateStaffSummary();
}

function renderProducts() {
  const query = elements.search.value.trim().toLowerCase();
  const filtered = products.filter(product => [product.name, product.sku, product.category].some(value => String(value || "").toLowerCase().includes(query)));
  elements.rows.innerHTML = filtered.map(product => {
    const image = safeImageDataUrl(product.image);
    const thumbnail = image
      ? `<button class="product-image-button" type="button" title="View larger image of ${escapeHtml(product.name)}" aria-label="View image of ${escapeHtml(product.name)}"><img class="product-thumb" src="${escapeHtml(image)}" alt=""></button>`
      : `<span class="product-thumb placeholder" aria-hidden="true">▧</span>`;
    return `<tr data-id="${escapeHtml(product.id)}">
      <td><div class="product-cell">${thumbnail}<span class="product-name">${escapeHtml(product.name)}</span></div></td>
      <td>${escapeHtml(product.sku)}</td>
      <td>${escapeHtml(product.category)}</td>
      <td><span class="stock-badge"><input class="product-qty" aria-label="Quantity for ${escapeHtml(product.name)}" type="number" min="0" step="0.01" value="${Number(product.quantity) || 0}" data-field="quantity"></span></td>
      <td><input class="product-price" aria-label="Price for ${escapeHtml(product.name)}" type="number" min="0" step="0.01" value="${Number(product.price) || 0}" data-field="price"></td>
      <td class="product-amount">${money((Number(product.quantity) || 0) * (Number(product.price) || 0))}</td>
      <td class="row-actions"><button type="button" class="icon-button edit-product" title="Edit product" aria-label="Edit ${escapeHtml(product.name)}">✎</button><button type="button" class="icon-button delete-product" title="Delete product" aria-label="Delete ${escapeHtml(product.name)}">×</button></td>
    </tr>`;
  }).join("");
  elements.empty.hidden = filtered.length !== 0;
  elements.count.textContent = `${filtered.length} ${filtered.length === 1 ? "product" : "products"}`;
  updateDashboard();
  updateInvoiceProductOptions();
}

function openProductImagePreview(product) {
  const image = safeImageDataUrl(product.image);
  if (!image) return;
  $("#product-image-title").textContent = product.name;
  $("#product-image-full").src = image;
  $("#product-image-full").alt = product.name;
  elements.imageDialog.showModal();
}

function renderProductImagePreview(image) {
  const preview = $("#image-preview");
  const safeImage = safeImageDataUrl(image);
  preview.hidden = !safeImage;
  preview.innerHTML = safeImage
    ? `<button class="product-form-image-button" type="button" aria-label="View product image larger"><img src="${escapeHtml(safeImage)}" alt=""></button>`
    : "";
}

function openProductDialog(product = null) {
  elements.form.reset();
  pendingImage = "";
  $("#product-id").value = product?.id || "";
  $("#product-name").value = product?.name || "";
  $("#product-sku").value = product?.sku || "";
  $("#product-category").value = product?.category || "";
  $("#product-quantity").value = product?.quantity ?? 0;
  $("#product-price").value = product?.price ?? 0;
  $("#dialog-title").textContent = product ? "Edit product" : "Add a product";
  const image = safeImageDataUrl(product?.image);
  renderProductImagePreview(image);
  elements.dialog.showModal();
}

function updateInvoiceProductOptions() {
  const validIds = new Set(products.map(product => product.id));
  $$(".invoice-item select").forEach(select => {
    const selected = select.value;
    select.innerHTML = `<option value="">Choose a fabric...</option>${products.map(product => `<option value="${escapeHtml(product.id)}">${escapeHtml(product.name)} · ${escapeHtml(product.sku)}</option>`).join("")}`;
    select.value = validIds.has(selected) ? selected : "";
  });
  renderInvoice();
}

function addInvoiceItem(productId = "") {
  const item = document.createElement("div");
  item.className = "invoice-item";
  item.innerHTML = `<select aria-label="Select fabric"><option value="">Choose a fabric...</option>${products.map(product => `<option value="${escapeHtml(product.id)}">${escapeHtml(product.name)} · ${escapeHtml(product.sku)}</option>`).join("")}</select>
    <input type="number" min="0.01" step="0.01" value="1" aria-label="Quantity in metres">
    <input type="number" min="0" step="0.01" value="0" aria-label="Price per metre">
    <button class="remove-item" type="button" aria-label="Remove invoice item">×</button>`;
  const select = $("select", item);
  select.value = productId;
  if (productId) {
    const product = products.find(entry => entry.id === productId);
    if (product) $("input[aria-label='Price per metre']", item).value = product.price;
  }
  elements.invoiceItems.append(item);
  renderInvoice();
}

function renderInvoice() {
  const items = $$(".invoice-item", elements.invoiceItems).map(item => {
    const id = $("select", item).value;
    const product = products.find(entry => entry.id === id);
    return { item, product, quantity: Math.max(0, Number($("input[aria-label='Quantity in metres']", item).value) || 0), price: Math.max(0, Number($("input[aria-label='Price per metre']", item).value) || 0) };
  }).filter(line => line.product);
  const subtotal = items.reduce((sum, line) => sum + line.quantity * line.price, 0);
  const rate = Math.max(0, Math.min(100, Number($("#tax-rate").value) || 0));
  const tax = subtotal * rate / 100;
  $("#invoice-subtotal").textContent = money(subtotal);
  $("#invoice-tax").textContent = money(tax);
  $("#invoice-total").textContent = money(subtotal + tax);
  $("#preview-invoice-number").textContent = $("#invoice-number").value.trim() || "INV-0001";
  $("#preview-business-name").textContent = profile.businessName || defaultProfile.businessName;
  $("#preview-company-contact").textContent = [profile.contactName, profile.phone, profile.email, profile.address].filter(Boolean).join("\n");
  $("#preview-customer").textContent = $("#customer-name").value.trim() || "Customer name";
  $("#preview-date").textContent = $("#invoice-date").value ? new Date(`${$("#invoice-date").value}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "";
  $("#preview-tax-rate").textContent = rate;
  $("#preview-subtotal").textContent = money(subtotal);
  $("#preview-tax").textContent = money(tax);
  $("#preview-total").textContent = money(subtotal + tax);
  $("#preview-notes").textContent = $("#invoice-notes").value.trim();
  $("#preview-lines").innerHTML = items.length ? items.map(line => `<div class="preview-line">
    <span class="preview-product-name">${escapeHtml(line.product.name)}<small>${escapeHtml(line.product.sku)}</small></span>
    <span>${line.quantity}</span><span>${money(line.price)}</span><span>${money(line.quantity * line.price)}</span>
  </div>`).join("") : `<div class="preview-line"><span class="preview-product-name">No items added</span><span>—</span><span>—</span><span>${money(0)}</span></div>`;
}

function makeInvoiceNumber() {
  const today = new Date();
  return `INV-${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}-01`;
}

function handleProductChange(event) {
  const target = event.target;
  const row = target.closest("tr[data-id]");
  if (!row || !target.dataset.field) return;
  const product = products.find(entry => entry.id === row.dataset.id);
  if (!product) return;
  const field = target.dataset.field;
  const updatedProduct = { ...product, [field]: Math.max(0, Number(target.value) || 0) };
  const nextProducts = products.map(entry => entry.id === product.id ? updatedProduct : entry);
  if (!saveProducts(nextProducts)) {
    target.value = product[field];
    return;
  }
  products = nextProducts;
  $(".product-amount", row).textContent = money(updatedProduct.quantity * updatedProduct.price);
  updateDashboard();
}

async function resizeImage(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Choose a JPG, PNG, or WebP image file.");
  }
  if (file.size > 5 * 1024 * 1024) throw new Error("Choose an image smaller than 5 MB.");
  const image = new Image();
  const source = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("The selected image could not be read."));
      image.src = source;
    });
    if (image.naturalWidth * image.naturalHeight > 20000000) {
      throw new Error("Choose an image with dimensions under 20 megapixels.");
    }
    const scale = Math.min(1, 800 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image processing is unavailable in this browser.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.78);
  } finally {
    URL.revokeObjectURL(source);
  }
}

function workbookRows(data) {
  const normalized = key => String(key || "").toLowerCase().replace(/[\s_-]+/g, "");
  const keys = Object.keys(data[0] || {});
  const findKey = (...names) => keys.find(key => names.includes(normalized(key)));
  const nameKey = findKey("name", "product", "productname");
  const skuKey = findKey("sku", "productsku", "code");
  const categoryKey = findKey("category", "type", "fabric", "fabrictype");
  const quantityKey = findKey("quantity", "qty", "stock", "metres", "meters");
  const priceKey = findKey("price", "rate", "pricepermetre", "pricepermeter");
  if (!nameKey || !skuKey || !quantityKey || !priceKey) {
    throw new Error("Include columns for Name, SKU, Quantity, and Price. Category is optional.");
  }
  const imported = data.map(row => ({
    id: createId("p"),
    name: String(row[nameKey] || "").trim(),
    sku: String(row[skuKey] || "").trim(),
    category: String((categoryKey && row[categoryKey]) || "Fabric").trim(),
    quantity: Number(row[quantityKey]),
    price: Number(row[priceKey]),
    image: ""
  }));
  const invalidCount = imported.filter(product => !product.name || !product.sku || !Number.isFinite(product.quantity) || product.quantity < 0 || !Number.isFinite(product.price) || product.price < 0).length;
  if (invalidCount) {
    throw new Error(`${invalidCount} product row${invalidCount === 1 ? "" : "s"} have missing or invalid values. Check Name, SKU, Quantity, and Price.`);
  }
  return imported;
}

async function importSpreadsheet(file) {
  if (!window.XLSX) throw new Error("Excel support did not load. Check your internet connection and reload the page.");
  if (file.size > 10 * 1024 * 1024) throw new Error("Choose a spreadsheet smaller than 10 MB.");
  const workbook = window.XLSX.read(await file.arrayBuffer(), { type: "array", sheetRows: 10001 });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!firstSheet) throw new Error("The spreadsheet does not contain a readable worksheet.");
  const imported = workbookRows(window.XLSX.utils.sheet_to_json(firstSheet, { defval: "" }));
  if (!imported.length) throw new Error("No valid product rows found. Check the column names and values.");
  if (imported.length > 10000) throw new Error("Import no more than 10,000 products at a time.");
  const nextProducts = products.map(product => ({ ...product }));
  let added = 0;
  let updated = 0;
  imported.forEach(product => {
    const match = nextProducts.find(existing => existing.sku.toLowerCase() === product.sku.toLowerCase());
    if (match) {
      Object.assign(match, { name: product.name, category: product.category, quantity: product.quantity, price: product.price });
      updated++;
    } else {
      nextProducts.push(product);
      added++;
    }
  });
  if (!saveProducts(nextProducts)) return;
  products = nextProducts;
  renderProducts();
  showToast(`Import complete: ${added} added, ${updated} updated.`);
}

function exportSpreadsheet() {
  if (!window.XLSX) {
    const header = ["Name", "SKU", "Category", "Quantity", "Price"];
    const rows = products.map(product => [product.name, product.sku, product.category, product.quantity, product.price]);
    const csvCell = value => {
      const text = String(value ?? "");
      const safeText = /^\s*[=+\-@]/.test(text) ? `'${text}` : text;
      return `"${safeText.replace(/"/g, '""')}"`;
    };
    const csv = [header, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = "selvedge-inventory.csv";
    link.click();
    URL.revokeObjectURL(link.href);
    showToast("Exported inventory as CSV.");
    return;
  }
  const sheet = window.XLSX.utils.json_to_sheet(products.map(({ name, sku, category, quantity, price }) => ({ Name: name, SKU: sku, Category: category, Quantity: quantity, Price: price })));
  const workbook = window.XLSX.utils.book_new();
  window.XLSX.utils.book_append_sheet(workbook, sheet, "Inventory");
  window.XLSX.writeFile(workbook, "selvedge-inventory.xlsx");
  showToast("Inventory exported as Excel.");
}

elements.search.addEventListener("input", renderProducts);
elements.rows.addEventListener("change", handleProductChange);
elements.rows.addEventListener("click", event => {
  const row = event.target.closest("tr[data-id]");
  if (!row) return;
  const product = products.find(entry => entry.id === row.dataset.id);
  if (product && event.target.closest(".product-image-button")) {
    openProductImagePreview(product);
    return;
  }
  if (event.target.closest(".edit-product")) openProductDialog(product);
  if (event.target.closest(".delete-product") && window.confirm(`Delete "${product.name}" from the catalogue?`)) {
    const nextProducts = products.filter(entry => entry.id !== product.id);
    if (!saveProducts(nextProducts)) return;
    products = nextProducts;
    renderProducts();
    showToast("Product deleted.");
  }
});

$("#add-product-button").addEventListener("click", () => openProductDialog());
function openStaffDialog(member = null) {
  const period = getPayrollPeriod();
  elements.staffForm.reset();
  $("#staff-id").value = member?.id || "";
  $("#staff-name").value = member?.name || "";
  $("#staff-role").value = member?.role || "";
  $("#staff-phone").value = member?.phone || "";
  $("#staff-email").value = member?.email || "";
  const defaultDailyRate = member ? member.dailyRate ?? member.monthlyPay / period.daysInMonth : "";
  $("#staff-daily-rate").value = defaultDailyRate === "" ? "" : Number(defaultDailyRate).toFixed(2);
  $("#staff-attendance-days").value = String(member ? calculateStaffPayroll(member, period).payableDays : 0);
  $("#staff-attendance-days").max = String(period.daysInMonth);
  $("#staff-notes").value = member?.notes || "";
  $("#staff-dialog-title").textContent = member ? "Edit staff member" : "Add staff member";
  elements.staffDialog.showModal();
}
$("#add-staff-button").addEventListener("click", () => openStaffDialog());
$$(".staff-dialog .close-dialog").forEach(button => {
  button.addEventListener("click", () => elements.staffDialog.close());
});
elements.staffDialog.addEventListener("click", event => {
  if (event.target === elements.staffDialog) elements.staffDialog.close();
});
elements.staffForm.addEventListener("submit", event => {
  event.preventDefault();
  const id = $("#staff-id").value;
  const dailyRate = Number($("#staff-daily-rate").value);
  const period = getPayrollPeriod();
  const payableDays = Number($("#staff-attendance-days").value);
  if (!Number.isFinite(dailyRate) || dailyRate < 0 || !$("#staff-attendance-days").value.trim() ||
      !Number.isInteger(payableDays) || payableDays < 0 || payableDays > period.daysInMonth) {
    showToast(`Enter a valid daily rate and attendance days from 0 to ${period.daysInMonth}.`, true);
    return;
  }
  const existing = staff.find(member => member.id === id);
  if (id && !existing) {
    showToast("This staff member is no longer in the list. Refresh and try again.", true);
    return;
  }
  const currentPayroll = existing ? calculateStaffPayroll(existing, period) : null;
  const rateOrDaysChanged = !existing || dailyRate !== currentPayroll.dailyRate || payableDays !== currentPayroll.payableDays;
  const manualAmounts = rateOrDaysChanged
    ? clearManualAmountForMonth(existing || { manualAmounts: {} }, period.monthPrefix)
    : { ...existing.manualAmounts };
  const updatedMember = {
    id: id || createId("staff"),
    name: $("#staff-name").value.trim(),
    role: $("#staff-role").value.trim(),
    phone: $("#staff-phone").value.trim(),
    email: $("#staff-email").value.trim(),
    monthlyPay: existing?.monthlyPay ?? 0,
    dailyRate,
    notes: $("#staff-notes").value.trim(),
    attendance: existing?.attendance || {},
    payrollDays: {
      ...existing?.payrollDays,
      [period.monthPrefix]: payableDays
    },
    manualAmounts,
    payments: existing?.payments || {}
  };
  const nextStaff = id
    ? staff.map(member => member.id === id ? updatedMember : member)
    : [...staff, updatedMember];
  if (!saveStaff(nextStaff)) return;
  staff = nextStaff;
  renderStaff();
  elements.staffDialog.close();
  showToast(id ? "Staff member updated." : "Staff member added.");
});
elements.staffRows.addEventListener("change", event => {
  const target = event.target;
  if (!target.matches(".staff-daily-rate, .staff-payroll-days, .staff-payroll-amount")) return;
  const row = target.closest("tr[data-id]");
  const member = staff.find(entry => entry.id === row?.dataset.id);
  if (!member) return;
  const period = getPayrollPeriod();
  let updatedMember;
  if (target.matches(".staff-daily-rate")) {
    const enteredRate = Number(target.value);
    if (!target.value.trim() || !Number.isFinite(enteredRate) || enteredRate < 0) {
      showToast("Enter a valid daily rate.", true);
      renderStaff();
      return;
    }
    const dailyRate = Math.round((enteredRate + Number.EPSILON) * 100) / 100;
    const manualAmounts = dailyRate === calculateStaffPayroll(member, period).dailyRate
      ? { ...member.manualAmounts }
      : clearManualAmountForMonth(member, period.monthPrefix);
    updatedMember = { ...member, dailyRate, manualAmounts };
  } else if (target.matches(".staff-payroll-days")) {
    const payableDays = Number(target.value);
    if (!target.value.trim() || !Number.isInteger(payableDays) || payableDays < 0 || payableDays > period.daysInMonth) {
      showToast(`Enter attendance days from 0 to ${period.daysInMonth}.`, true);
      renderStaff();
      return;
    }
    const manualAmounts = payableDays === calculateStaffPayroll(member, period).payableDays
      ? { ...member.manualAmounts }
      : clearManualAmountForMonth(member, period.monthPrefix);
    updatedMember = {
      ...member,
      payrollDays: { ...member.payrollDays, [period.monthPrefix]: payableDays },
      manualAmounts
    };
  } else {
    const enteredAmount = Number(target.value);
    if (!target.value.trim() || !Number.isFinite(enteredAmount) || enteredAmount < 0) {
      showToast("Enter a valid amount due.", true);
      renderStaff();
      return;
    }
    const amountDue = Math.round((enteredAmount + Number.EPSILON) * 100) / 100;
    updatedMember = {
      ...member,
      manualAmounts: { ...member.manualAmounts, [period.monthPrefix]: amountDue }
    };
  }
  const nextStaff = staff.map(entry => entry.id === member.id ? updatedMember : entry);
  if (!saveStaff(nextStaff)) {
    renderStaff();
    return;
  }
  staff = nextStaff;
  renderStaff();
});
elements.staffRows.addEventListener("click", event => {
  const row = event.target.closest("tr[data-id]");
  if (!row) return;
  const member = staff.find(entry => entry.id === row.dataset.id);
  if (!member) return;
  if (event.target.closest("[data-staff-payment]")) {
    const period = getPayrollPeriod();
    const payroll = calculateStaffPayroll(member, period);
    const payment = member.payments[period.monthPrefix];
    const paidAmount = payment?.paidAmount || 0;
    if (paidAmount >= payroll.amountDue && payroll.amountDue > 0) {
      if (!window.confirm(`Mark ${member.name}'s ${period.label} salary as unpaid?`)) return;
      const payments = { ...member.payments };
      delete payments[period.monthPrefix];
      const updatedMember = { ...member, payments };
      const nextStaff = staff.map(entry => entry.id === member.id ? updatedMember : entry);
      if (!saveStaff(nextStaff)) return;
      staff = nextStaff;
      renderStaff();
      showToast("Salary marked as unpaid.");
      return;
    }
    const balanceDue = Math.max(0, Math.round((payroll.amountDue - paidAmount + Number.EPSILON) * 100) / 100);
    if (!window.confirm(`Confirm payment of ${money(balanceDue)} to ${member.name} for ${period.label}?`)) return;
    const payments = {
      ...member.payments,
      [period.monthPrefix]: {
        paidAmount: Math.round((paidAmount + balanceDue + Number.EPSILON) * 100) / 100,
        paidAt: new Date().toISOString()
      }
    };
    const updatedMember = { ...member, payments };
    const nextStaff = staff.map(entry => entry.id === member.id ? updatedMember : entry);
    if (!saveStaff(nextStaff)) return;
    staff = nextStaff;
    renderStaff();
    showToast("Salary payment confirmed.");
    return;
  }
  if (event.target.closest(".edit-staff")) openStaffDialog(member);
  if (event.target.closest(".delete-staff") && window.confirm(`Remove "${member.name}" from the staff list?`)) {
    const nextStaff = staff.filter(entry => entry.id !== member.id);
    if (!saveStaff(nextStaff)) return;
    staff = nextStaff;
    renderStaff();
    showToast("Staff member removed.");
  }
});
elements.payrollMonth.value = payrollMonth;
elements.payrollMonth.addEventListener("change", event => {
  if (!event.target.value) {
    event.target.value = payrollMonth;
    return;
  }
  payrollMonth = event.target.value;
  renderStaff();
});
$("#user-name").value = userProfile.name;
$("#user-role").value = userProfile.role;
$("#user-email").value = userProfile.email;
$("#user-phone").value = userProfile.phone;
$("#user-emergency-name").value = userProfile.emergencyContactName;
$("#user-emergency-phone").value = userProfile.emergencyContactPhone;
$("#user-photo").value = "";
renderUserPhotoPreview(userProfile.photo);
$("#user-name").addEventListener("input", () => {
  $("#profile-identity-name").textContent = $("#user-name").value.trim() || "Your profile";
  const photo = pendingUserPhoto === null ? userProfile.photo : pendingUserPhoto;
  if (!photo) renderUserPhotoPreview("");
});
$("#user-photo").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    pendingUserPhoto = await resizeImage(file);
    renderUserPhotoPreview(pendingUserPhoto);
  } catch (error) {
    showToast(error.message, true);
  }
});
$("#remove-user-photo").addEventListener("click", () => {
  pendingUserPhoto = "";
  renderUserPhotoPreview("");
});
$("#user-profile-form").addEventListener("submit", event => {
  event.preventDefault();
  const updatedUserProfile = {
    name: $("#user-name").value.trim(),
    role: $("#user-role").value.trim(),
    email: $("#user-email").value.trim(),
    phone: $("#user-phone").value.trim(),
    emergencyContactName: $("#user-emergency-name").value.trim(),
    emergencyContactPhone: $("#user-emergency-phone").value.trim(),
    photo: pendingUserPhoto === null ? userProfile.photo : pendingUserPhoto
  };
  try {
    localStorage.setItem(USER_PROFILE_STORAGE_KEY, JSON.stringify(updatedUserProfile));
    userProfile = updatedUserProfile;
    renderProfileIdentity();
    window.erpCloud?.scheduleSave("user");
    showToast("Personal profile saved.");
  } catch (error) {
    console.error("Could not save the personal profile.", error);
    showToast("Could not save the personal profile on this device.", true);
  }
});
$("#profile-business-name").value = profile.businessName;
$("#profile-contact-name").value = profile.contactName;
$("#profile-email").value = profile.email;
$("#profile-phone").value = profile.phone;
$("#profile-address").value = profile.address;
$("#profile-form").addEventListener("submit", event => {
  event.preventDefault();
  const updatedProfile = {
    businessName: $("#profile-business-name").value.trim(),
    contactName: $("#profile-contact-name").value.trim(),
    email: $("#profile-email").value.trim(),
    phone: $("#profile-phone").value.trim(),
    address: $("#profile-address").value.trim()
  };
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(updatedProfile));
    profile = updatedProfile;
    renderCompanyBrand();
    renderInvoice();
    window.erpCloud?.scheduleSave();
    showToast("Company profile saved.");
  } catch (error) {
    console.error("Could not save the company profile.", error);
    showToast("Could not save the company profile on this device.", true);
  }
});
$$('input[name="appearance-theme"]').forEach(input => {
  input.addEventListener("change", () => applyTheme(input.value, true));
});
$$(".product-dialog .close-dialog").forEach(button => button.addEventListener("click", () => elements.dialog.close()));
elements.dialog.addEventListener("click", event => {
  if (event.target === elements.dialog) elements.dialog.close();
});
$("#image-preview").addEventListener("click", event => {
  if (!event.target.closest(".product-form-image-button")) return;
  const image = $("img", event.currentTarget).src;
  openProductImagePreview({ name: $("#product-name").value.trim() || "Product image", image });
});
$("#close-product-image").addEventListener("click", () => elements.imageDialog.close());
elements.imageDialog.addEventListener("click", event => {
  if (event.target === elements.imageDialog) elements.imageDialog.close();
});
const cashDialog = $("#cash-dialog");
$("#edit-cash-button").addEventListener("click", () => {
  $("#cash-amount").value = cashBalance;
  cashDialog.showModal();
});
$$(".cash-dialog .close-dialog").forEach(button => button.addEventListener("click", () => cashDialog.close()));
cashDialog.addEventListener("click", event => {
  if (event.target === cashDialog) cashDialog.close();
});
$("#cash-form").addEventListener("submit", event => {
  event.preventDefault();
  const amount = Number($("#cash-amount").value);
  if (!Number.isFinite(amount) || amount < 0) {
    showToast("Enter a valid cash balance.", true);
    return;
  }
  try {
    localStorage.setItem(CASH_STORAGE_KEY, String(amount));
    cashBalance = amount;
    updateDashboard();
    window.erpCloud?.scheduleSave();
    cashDialog.close();
    showToast("Cash balance saved.");
  } catch (error) {
    console.error("Could not save the cash balance.", error);
    showToast("Could not save the cash balance on this device.", true);
  }
});
$("#product-image").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    pendingImage = await resizeImage(file);
    renderProductImagePreview(pendingImage);
  } catch (error) {
    showToast(error.message, true);
  }
});
elements.form.addEventListener("submit", event => {
  event.preventDefault();
  const id = $("#product-id").value;
  const product = {
    id: id || createId("p"),
    name: $("#product-name").value.trim(),
    sku: $("#product-sku").value.trim(),
    category: $("#product-category").value.trim(),
    quantity: Number($("#product-quantity").value),
    price: Number($("#product-price").value),
    image: pendingImage || products.find(entry => entry.id === id)?.image || ""
  };
  const duplicate = products.some(entry => entry.sku.toLowerCase() === product.sku.toLowerCase() && entry.id !== id);
  if (duplicate) {
    showToast("That SKU is already in your catalogue.", true);
    return;
  }
  const nextProducts = id
    ? products.map(entry => entry.id === id ? product : entry)
    : [...products, product];
  if (!saveProducts(nextProducts)) return;
  products = nextProducts;
  renderProducts();
  elements.dialog.close();
  showToast(id ? "Product updated." : "Product added.");
});

$("#excel-file").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    await importSpreadsheet(file);
  } catch (error) {
    console.error("Could not import spreadsheet.", error);
    showToast(error.message || "Could not read the spreadsheet.", true);
  } finally {
    event.target.value = "";
  }
});
$("#export-button").addEventListener("click", exportSpreadsheet);
$("#add-invoice-item").addEventListener("click", () => addInvoiceItem());
elements.invoiceItems.addEventListener("input", renderInvoice);
elements.invoiceItems.addEventListener("change", event => {
  if (event.target.matches("select")) {
    const product = products.find(entry => entry.id === event.target.value);
    if (product) $("input[aria-label='Price per metre']", event.target.closest(".invoice-item")).value = product.price;
  }
  renderInvoice();
});
elements.invoiceItems.addEventListener("click", event => {
  if (event.target.closest(".remove-item")) {
    event.target.closest(".invoice-item").remove();
    renderInvoice();
  }
});
["customer-name", "invoice-number", "invoice-date", "tax-rate", "invoice-notes"].forEach(id => $(`#${id}`).addEventListener("input", renderInvoice));
$("#print-invoice").addEventListener("click", () => {
  if (!$$(".invoice-item select", elements.invoiceItems).some(select => select.value)) {
    showToast("Add at least one fabric before printing the invoice.", true);
    return;
  }
  window.print();
});
$("#clear-invoice").addEventListener("click", () => {
  if (!window.confirm("Clear this invoice draft?")) return;
  elements.invoiceItems.innerHTML = "";
  $("#customer-name").value = "";
  $("#invoice-number").value = makeInvoiceNumber();
  $("#invoice-date").value = localDateInputValue();
  $("#tax-rate").value = "0";
  $("#invoice-notes").value = "";
  renderInvoice();
});

const today = new Date();
renderCompanyBrand();
$("#home-date").textContent = today.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
$("#copyright-year").textContent = String(today.getFullYear());
applyTheme(loadTheme());
renderProfileIdentity();
$("#invoice-number").value = makeInvoiceNumber();
$("#invoice-date").value = localDateInputValue();
renderProducts();
renderStaff();
addInvoiceItem();

const navigationLinks = $$(".bottom-nav .nav-link");
let previousScrollY = window.scrollY;

window.addEventListener("scroll", () => {
  const currentScrollY = window.scrollY;
  const header = $(".topbar");

  if (currentScrollY < 12 || currentScrollY < previousScrollY) {
    header.classList.remove("header-hidden");
  } else if (currentScrollY > previousScrollY) {
    header.classList.add("header-hidden");
  }
  updateActiveNavigationFromScroll();
  previousScrollY = currentScrollY;
}, { passive: true });

function setActiveNavigation(href) {
  navigationLinks.forEach(link => {
    link.classList.toggle("active", link.getAttribute("href") === href);
  });
}

function updateActiveNavigationFromScroll() {
  if (document.body.classList.contains("profile-view")) return;
  const activeSection = navigationLinks
    .map(link => document.getElementById(link.hash.slice(1)))
    .filter(section => section && section.id !== "profile" && section.getBoundingClientRect().top <= 120)
    .pop();
  setActiveNavigation(activeSection ? `#${activeSection.id}` : "#overview");
}

function updateProfileVisibility() {
  const isProfileView = window.location.hash === "#profile";
  $(".profile-layout").hidden = !isProfileView;
  document.body.classList.toggle("profile-view", isProfileView);
}

navigationLinks.forEach(link => {
  link.addEventListener("click", () => setActiveNavigation(link.getAttribute("href")));
});
$(".brand").addEventListener("click", () => setActiveNavigation("#overview"));
window.addEventListener("hashchange", () => {
  const currentHash = window.location.hash || "#overview";
  setActiveNavigation(currentHash);
  updateProfileVisibility();
});
const initialHash = window.location.hash || "#overview";
setActiveNavigation(initialHash);
updateProfileVisibility();
updateActiveNavigationFromScroll();

window.erpApp = {
  getCloudData() {
    return { products, staff, profile, cashBalance };
  },
  getCloudUserProfile() {
    return userProfile;
  },
  applyCloudData(data) {
    const cloudData = data && typeof data === "object" && !Array.isArray(data) ? data : {};
    const nextProducts = Array.isArray(cloudData.products) ? cloudData.products : [...starterProducts];
    const nextStaff = Array.isArray(cloudData.staff) ? cloudData.staff : [];
    const nextProfile = cloudData.profile && typeof cloudData.profile === "object" && !Array.isArray(cloudData.profile)
      ? { ...defaultProfile, ...cloudData.profile }
      : { ...defaultProfile };
    const nextCash = Number.isFinite(Number(cloudData.cashBalance)) && Number(cloudData.cashBalance) >= 0
      ? Number(cloudData.cashBalance)
      : 0;

    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextProducts));
    localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(nextStaff));
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(nextProfile));
    localStorage.setItem(CASH_STORAGE_KEY, String(nextCash));
    products = loadProducts();
    staff = loadStaff();
    profile = loadProfile();
    cashBalance = loadCashBalance();
    $("#profile-business-name").value = profile.businessName;
    $("#profile-contact-name").value = profile.contactName;
    $("#profile-email").value = profile.email;
    $("#profile-phone").value = profile.phone;
    $("#profile-address").value = profile.address;
    renderCompanyBrand();
    renderProducts();
    renderStaff();
    renderInvoice();
  },
  applyCloudUserProfile(data) {
    const cloudProfile = data && typeof data === "object" && !Array.isArray(data) ? data : {};
    localStorage.setItem(USER_PROFILE_STORAGE_KEY, JSON.stringify({ ...defaultUserProfile, ...cloudProfile }));
    userProfile = loadUserProfile();
    $("#user-name").value = userProfile.name;
    $("#user-role").value = userProfile.role;
    $("#user-email").value = userProfile.email;
    $("#user-phone").value = userProfile.phone;
    $("#user-emergency-name").value = userProfile.emergencyContactName;
    $("#user-emergency-phone").value = userProfile.emergencyContactPhone;
    renderProfileIdentity();
    renderUserPhotoPreview(userProfile.photo);
  },
  setCloudSyncState(connected, email) {
    const label = $("#auth-state-label");
    const emailLabel = $("#auth-state-email");
    if (connected) {
      label.textContent = "Cloud sync active";
      emailLabel.textContent = email;
    } else if (email) {
      label.textContent = "Signed in · sync unavailable";
      emailLabel.textContent = email;
    }
  },
  showCloudSyncError() {
    showToast("Saved on this device, but cloud sync failed. Check your connection and account settings.", true);
  }
};

if (window.erpCloud) {
  window.erpCloud.initialize().then(result => {
    if (!result?.locked) document.body.classList.remove("app-loading");
  }).catch(error => {
    console.error("Could not connect to the Supabase workspace.", error);
    showToast(error.message || "Could not connect to Supabase. Check the project setup.", true);
    if (localStorage.getItem("erp-authenticated-user")) window.location.replace("login.html");
    else document.body.classList.remove("app-loading");
  });
} else if (localStorage.getItem("erp-authenticated-user")) {
  window.location.replace("login.html");
} else {
  document.body.classList.remove("app-loading");
}

let deferredInstallPrompt = null;
const installAppButton = $("#install-app-button");

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  deferredInstallPrompt = event;
  installAppButton.hidden = false;
});

installAppButton.addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;

  try {
    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice.outcome === "accepted") showToast("ERP Systems installed on this device.");
  } catch (error) {
    console.error("App installation prompt failed.", error);
    showToast("Could not start app installation. Use your browser menu to install.", true);
  } finally {
    deferredInstallPrompt = null;
    installAppButton.hidden = true;
  }
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  installAppButton.hidden = true;
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(error => {
      console.error("Service worker registration failed.", error);
    });
  });
}
