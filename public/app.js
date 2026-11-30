const state = { products: [], user: null, cart: readCart(), authMode: "login", orders: [], messages: [] };
const currency = new Intl.NumberFormat("en-BD", { maximumFractionDigits: 0 });
const quantityNumber = new Intl.NumberFormat("en-BD", { maximumFractionDigits: 2 });
const byId = (id) => document.getElementById(id);
let toastTimer;

function formatMoney(amount) {
  return `৳${currency.format(amount)}`;
}

function productUnit(product) {
  return product.unit === "kg" ? "kg" : "piece";
}

function quantityStep(product) {
  return productUnit(product) === "kg" ? 0.25 : 1;
}

function formatQuantity(quantity, unit) {
  if (unit === "kg") return `${quantityNumber.format(quantity)} kg`;
  return `${quantityNumber.format(quantity)} ${quantity === 1 ? "piece" : "pieces"}`;
}

function roundQuantity(quantity) {
  return Math.round(quantity * 100) / 100;
}

function readCart() {
  try {
    const saved = JSON.parse(localStorage.getItem("lumina-cart") || "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers }
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Something went wrong. Please try again.");
  return result;
}

function saveCart() {
  localStorage.setItem("lumina-cart", JSON.stringify(state.cart));
  renderCart();
}

function showToast(message) {
  const toast = byId("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2300);
}

function setNotice(element, message, error = false) {
  element.textContent = message;
  element.classList.toggle("error", error);
}

function renderProducts() {
  const query = byId("search-input").value.trim().toLowerCase();
  const category = byId("category-filter").value;
  const maxPrice = Number(byId("price-filter").value) || Infinity;
  const minimumRating = Number(byId("rating-filter").value) || 0;
  const sort = byId("sort-filter").value;
  let products = state.products.filter((product) =>
    (!category || product.category === category) &&
    product.price <= maxPrice &&
    product.rating >= minimumRating &&
    `${product.name} ${product.category} ${product.description}`.toLowerCase().includes(query)
  );
  if (sort === "price-low") products = [...products].sort((a, b) => a.price - b.price);
  if (sort === "price-high") products = [...products].sort((a, b) => b.price - a.price);
  if (sort === "rating") products = [...products].sort((a, b) => b.rating - a.rating);
  byId("result-count").textContent = `${products.length} thoughtful ${products.length === 1 ? "find" : "finds"}`;
  byId("product-grid").innerHTML = products.length ? products.map((product) => `
    <article class="product-card">
      <div class="product-art" style="--product-color:${escapeHtml(product.color)}">
        <span class="product-tag">${escapeHtml(product.category)}</span><span class="product-symbol" aria-hidden="true">${escapeHtml(product.symbol || "✳")}</span>
        <button class="product-add" data-add="${escapeHtml(product.id)}" aria-label="Add ${escapeHtml(formatQuantity(quantityStep(product), productUnit(product)))} of ${escapeHtml(product.name)} to bag" ${product.stock < quantityStep(product) ? "disabled" : ""}>${product.stock < quantityStep(product) ? "–" : "+"}</button>
        <span class="product-purchase-label">${productUnit(product) === "kg" ? "Add 0.25 kg" : "Add to bag"}</span>
      </div>
      <div class="product-info"><div class="product-title-row"><h3>${escapeHtml(product.name)}</h3><span class="product-price">${formatMoney(product.price)}<small> / ${productUnit(product) === "kg" ? "kg" : "piece"}</small></span></div>
        <p class="product-description">${escapeHtml(product.description)}</p><div class="product-rating">★★★★★ <span>${Number(product.rating).toFixed(1)} · ${product.stock > 0 ? `${formatQuantity(product.stock, productUnit(product))} available` : "Sold out"}</span></div></div>
    </article>`).join("") : '<p class="empty-cart">No finds just yet. Try another search.</p>';
  renderInventory();
}

function renderCart() {
  const count = Object.keys(state.cart).length;
  byId("cart-count").textContent = count;
  const items = state.products.filter((product) => state.cart[product.id]);
  byId("cart-items").innerHTML = items.length ? items.map((product) => `
    <div class="cart-row"><div class="cart-thumb" style="--product-color:${escapeHtml(product.color)}">${escapeHtml(product.symbol || "✳")}</div>
      <div><h4>${escapeHtml(product.name)}</h4><p>${formatMoney(product.price)} / ${productUnit(product) === "kg" ? "kg" : "piece"}</p><div class="quantity-control">
        <button data-quantity="${escapeHtml(product.id)}" data-delta="${-quantityStep(product)}" aria-label="Reduce ${escapeHtml(product.name)} quantity">−</button><span>${formatQuantity(state.cart[product.id], productUnit(product))}</span>
        <button data-quantity="${escapeHtml(product.id)}" data-delta="${quantityStep(product)}" aria-label="Increase ${escapeHtml(product.name)} quantity" ${state.cart[product.id] + quantityStep(product) > product.stock ? "disabled" : ""}>+</button></div></div>
      <span class="cart-line-price">${formatMoney(product.price * state.cart[product.id])}</span></div>`).join("") : '<p class="empty-cart">Your bag is taking a little breather. Find something you love above.</p>';
  const total = items.reduce((sum, product) => sum + product.price * state.cart[product.id], 0);
  byId("cart-total").textContent = formatMoney(total);
}

function renderAccount() {
  byId("account-label").textContent = state.user ? `Hi, ${state.user.name.split(" ")[0]}` : "";
  byId("account-button").textContent = state.user ? "♧" : "♙";
  byId("account-button").setAttribute("aria-label", state.user ? "Your account" : "Sign in");
  byId("account-area").hidden = !state.user;
  byId("admin-area").hidden = !state.user || state.user.role !== "admin";
  byId("checkout-form").querySelector('[name="recipient"]').value = state.user?.name || "";
  renderInventory();
}

async function refreshProducts() {
  const result = await api("/api/bootstrap");
  state.products = result.products;
  state.user = result.user;
  const selected = byId("category-filter").value;
  const categories = [...new Set(state.products.map((product) => product.category))].sort();
  byId("category-filter").innerHTML = '<option value="">All categories</option>' + categories.map((item) => `<option value="${escapeHtml(item)}">${escapeHtml(item)}</option>`).join("");
  byId("category-filter").value = selected;
  renderProducts();
  renderCart();
  renderAccount();
  if (state.user) await refreshAccount();
}

async function refreshAccount() {
  if (!state.user) return;
  const [orders, messages] = await Promise.all([api("/api/orders"), api("/api/messages")]);
  state.orders = orders.orders;
  state.messages = messages.messages;
  renderOrders();
  renderMessages();
}

function renderOrders() {
  const statuses = ["Processing", "Packed", "Shipped", "Delivered"];
  byId("orders-list").innerHTML = state.orders.length ? state.orders.map((order) => `
    <article class="order-card"><div class="order-card-top"><strong>${escapeHtml(order.id)}${state.user.role === "admin" ? "" : ` · ${escapeHtml(order.status)}`}</strong>${state.user.role === "admin" ? `<label class="sr-only">Update order status</label><select class="order-status-select" data-order-status="${escapeHtml(order.id)}">${statuses.map((status) => `<option ${status === order.status ? "selected" : ""}>${status}</option>`).join("")}</select>` : ""}<span>${new Date(order.createdAt).toLocaleDateString()}</span></div>
      <p>${order.items.map((item) => `${formatQuantity(item.quantity, item.unit || "piece")} × ${escapeHtml(item.name)}`).join(", ")}<br>Total ${formatMoney(order.total)} · ${escapeHtml(order.shipping?.courierName || "Demo courier")} · ${escapeHtml(order.payment)}</p></article>`).join("") : '<p class="empty-cart">Your first order will feel right at home here.</p>';
}

function renderMessages() {
  const conversationLabel = byId("conversation-label");
  let visibleMessages = state.messages;
  if (state.user.role === "admin") {
    const select = byId("conversation-select");
    const previousSelection = select.value;
    const conversations = [...new Map(state.messages.map((message) => [message.userId, message.sender === "buyer" ? message.senderName : message.userId])).entries()];
    select.innerHTML = conversations.map(([userId, name]) => `<option value="${escapeHtml(userId)}">${escapeHtml(name)}</option>`).join("");
    if (conversations.some(([userId]) => userId === previousSelection)) select.value = previousSelection;
    conversationLabel.hidden = false;
    visibleMessages = state.messages.filter((message) => message.userId === select.value);
    select.disabled = conversations.length === 0;
  } else {
    conversationLabel.hidden = true;
  }
  byId("messages-list").innerHTML = visibleMessages.length ? visibleMessages.map((message) => `
    <div class="message-bubble ${message.sender === (state.user.role === "admin" ? "seller" : "buyer") ? "mine" : ""}">${escapeHtml(message.text)}
      <span class="message-meta">${escapeHtml(message.senderName)} · ${new Date(message.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span></div>`).join("") : '<p class="empty-cart">Questions, ideas, delivery updates — drop us a note.</p>';
  byId("messages-list").scrollTop = byId("messages-list").scrollHeight;
}

function renderInventory() {
  if (!state.user || state.user.role !== "admin") return;
  byId("inventory-list").innerHTML = state.products.map((product) => `
    <div class="inventory-row"><details class="inventory-edit"><summary>${escapeHtml(product.name)} · ${formatMoney(product.price)} / ${productUnit(product) === "kg" ? "kg" : "piece"}</summary><form data-edit-product="${escapeHtml(product.id)}" class="inventory-edit-form">
      <label>Name<input name="name" value="${escapeHtml(product.name)}" maxlength="100" required></label>
      <div class="form-row"><label>Category<input name="category" value="${escapeHtml(product.category)}" maxlength="40" required></label><label>Price (৳)<input name="price" type="number" value="${product.price}" step="1" min="1" required></label></div>
      <label>Description<input name="description" value="${escapeHtml(product.description)}" maxlength="240" required></label><button class="button button-dark" type="submit">Save details</button>
    </form></details><label class="inventory-stock">Stock (${productUnit(product) === "kg" ? "kg" : "pcs"})<input type="number" min="0" step="${quantityStep(product)}" value="${product.stock}" aria-label="Stock for ${escapeHtml(product.name)}" data-stock="${escapeHtml(product.id)}"></label><button data-delete="${escapeHtml(product.id)}">Remove</button></div>`).join("") || '<p class="empty-cart">Add your first product to the collection.</p>';
}

function openAuth(mode = "login") {
  state.authMode = mode;
  byId("auth-notice").textContent = "";
  byId("auth-form").reset();
  byId("auth-title").innerHTML = mode === "login" ? "Come on <em>in.</em>" : "Let’s make it <em>yours.</em>";
  byId("auth-name-label").hidden = mode !== "register";
  byId("auth-form").elements.password.autocomplete = mode === "login" ? "current-password" : "new-password";
  byId("login-tab").classList.toggle("selected", mode === "login");
  byId("register-tab").classList.toggle("selected", mode === "register");
  byId("auth-form").querySelector(".auth-submit").innerHTML = `${mode === "login" ? "Sign in" : "Create account"} <span>→</span>`;
  byId("auth-dialog").showModal();
}

document.addEventListener("click", async (event) => {
  const addButton = event.target.closest("[data-add]");
  const quantityButton = event.target.closest("[data-quantity]");
  const deleteButton = event.target.closest("[data-delete]");
  try {
    if (addButton) {
      const product = state.products.find((item) => item.id === addButton.dataset.add);
      const quantity = roundQuantity((state.cart[product.id] || 0) + quantityStep(product));
      if (quantity > product.stock) {
        showToast(`Only ${formatQuantity(product.stock, productUnit(product))} available.`);
        return;
      }
      state.cart[product.id] = quantity;
      saveCart();
      showToast(`${formatQuantity(quantityStep(product), productUnit(product))} of ${product.name} added.`);
    }
    if (quantityButton) {
      const id = quantityButton.dataset.quantity;
      const product = state.products.find((item) => item.id === id);
      state.cart[id] = roundQuantity(Math.max(0, (state.cart[id] || 0) + Number(quantityButton.dataset.delta)));
      if (state.cart[id] > product.stock) return;
      if (!state.cart[id]) delete state.cart[id];
      saveCart();
    }
    if (deleteButton) {
      if (!confirm("Remove this product from the collection?")) return;
      await api(`/api/products/${encodeURIComponent(deleteButton.dataset.delete)}`, { method: "DELETE" });
      await refreshProducts();
      showToast("Product removed.");
    }
  } catch (error) {
    showToast(error.message);
  }
});

byId("search-input").addEventListener("input", renderProducts);
byId("category-filter").addEventListener("change", renderProducts);
byId("price-filter").addEventListener("change", renderProducts);
byId("rating-filter").addEventListener("change", renderProducts);
byId("sort-filter").addEventListener("change", renderProducts);
document.querySelectorAll("[data-category-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    byId("category-filter").value = button.dataset.categoryFilter;
    renderProducts();
    byId("shop").scrollIntoView({ behavior: "smooth" });
  });
});
byId("product-unit").addEventListener("change", () => {
  const unit = byId("product-unit").value;
  byId("product-stock").step = unit === "kg" ? "0.25" : "1";
  byId("product-stock").value = "";
  byId("product-stock").setAttribute("aria-label", `Opening stock in ${unit === "kg" ? "kilograms" : "pieces"}`);
});
byId("conversation-select").addEventListener("change", () => refreshAccount().catch((error) => showToast(error.message)));
byId("account-button").addEventListener("click", () => state.user ? byId("account-area").scrollIntoView({ behavior: "smooth" }) : openAuth());
byId("login-tab").addEventListener("click", () => openAuth("login"));
byId("register-tab").addEventListener("click", () => openAuth("register"));
byId("auth-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const payload = { email: form.get("email"), password: form.get("password") };
  if (state.authMode === "register") payload.name = form.get("name");
  try {
    const result = await api(`/api/${state.authMode}`, { method: "POST", body: JSON.stringify(payload) });
    state.user = result.user;
    byId("auth-dialog").close();
    await refreshProducts();
    showToast(`Welcome${state.user.name ? `, ${state.user.name.split(" ")[0]}` : ""}.`);
  } catch (error) {
    setNotice(byId("auth-notice"), error.message, true);
  }
});
byId("auth-dialog").querySelector(".dialog-close").addEventListener("click", () => byId("auth-dialog").close());
byId("logout-button").addEventListener("click", async () => {
  await api("/api/logout", { method: "POST" });
  state.user = null;
  state.orders = [];
  state.messages = [];
  renderAccount();
  showToast("You’ve signed out.");
});
byId("checkout-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const items = Object.entries(state.cart).map(([id, quantity]) => ({ id, quantity }));
  if (!items.length) {
    setNotice(byId("checkout-notice"), "Your bag is empty — add something lovely first.", true);
    return;
  }
  if (!state.user) {
    setNotice(byId("checkout-notice"), "Sign in or create an account to place your order.", true);
    openAuth("login");
    return;
  }
  const form = new FormData(event.currentTarget);
  const shipping = Object.fromEntries(["recipient", "phone", "address", "district", "division", "postalCode", "courierService"].map((key) => [key, form.get(key)]));
  try {
    const result = await api("/api/orders", { method: "POST", body: JSON.stringify({ items, shipping }) });
    state.cart = {};
    saveCart();
    await refreshProducts();
    setNotice(byId("checkout-notice"), `Order ${result.order.id} is in! This is a demo order; no payment was collected.`);
    byId("account-area").scrollIntoView({ behavior: "smooth" });
    showToast("Order placed. Thank you!");
  } catch (error) {
    setNotice(byId("checkout-notice"), error.message, true);
    await refreshProducts();
  }
});
byId("message-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = event.currentTarget.elements.text;
  try {
    const payload = { text: input.value };
    if (state.user.role === "admin") payload.userId = byId("conversation-select").value;
    await api("/api/messages", { method: "POST", body: JSON.stringify(payload) });
    input.value = "";
    await refreshAccount();
  } catch (error) {
    showToast(error.message);
  }
});
byId("product-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.currentTarget));
  try {
    await api("/api/products", { method: "POST", body: JSON.stringify(values) });
    event.currentTarget.reset();
    setNotice(byId("admin-notice"), "Your new find is on the shelf.");
    await refreshProducts();
  } catch (error) {
    setNotice(byId("admin-notice"), error.message, true);
  }
});
byId("inventory-list").addEventListener("change", (event) => {
  if (event.target.matches("[data-stock]")) {
    api(`/api/products/${encodeURIComponent(event.target.dataset.stock)}`, { method: "PATCH", body: JSON.stringify({ stock: Number(event.target.value) }) })
      .then(async () => { await refreshProducts(); showToast("Stock updated."); })
      .catch((error) => showToast(error.message));
  }
});
byId("inventory-list").addEventListener("submit", async (event) => {
  const form = event.target.closest("[data-edit-product]");
  if (!form) return;
  event.preventDefault();
  try {
    const values = Object.fromEntries(new FormData(form));
    await api(`/api/products/${encodeURIComponent(form.dataset.editProduct)}`, { method: "PATCH", body: JSON.stringify(values) });
    await refreshProducts();
    showToast("Product details updated.");
  } catch (error) {
    showToast(error.message);
  }
});
byId("orders-list").addEventListener("change", async (event) => {
  const select = event.target.closest("[data-order-status]");
  if (!select) return;
  try {
    await api(`/api/orders/${encodeURIComponent(select.dataset.orderStatus)}`, { method: "PATCH", body: JSON.stringify({ status: select.value }) });
    await refreshAccount();
    showToast("Order status updated.");
  } catch (error) {
    showToast(error.message);
  }
});
byId("year").textContent = new Date().getFullYear();
refreshProducts().catch((error) => {
  byId("result-count").textContent = error.message;
  showToast("The local shop could not load.");
});
setInterval(() => {
  if (state.user) refreshAccount().catch((error) => console.error("Could not refresh account data.", error));
}, 5000);
