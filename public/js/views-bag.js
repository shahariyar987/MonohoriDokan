// Bag, saved on the customer account. Checkout is in views-checkout.js.
import { state, api, $, escapeHtml, money, quantityLabel, stepFor, roundQuantity, toast, refreshBagCount } from "./core.js";
import { PRODUCT_IMAGE_FALLBACK } from "./views-shop.js";
import { renderCheckoutForm } from "./views-checkout.js";

export async function renderBag(root) {
  if (!state.user) {
    root.innerHTML = signInPrompt("Sign in to see your bag", "Your bag is saved to your account, so it follows you across devices.", "#/bag");
    return;
  }
  if (state.user.role !== "customer") {
    root.innerHTML = '<p class="empty-state">Bags are for customer accounts. Seller and admin accounts manage the shop instead.</p>';
    return;
  }
  const bag = await api("/api/bag");
  root.innerHTML = `
    <section class="page-head"><p class="eyebrow">Your bag</p><h1>Almost <em>yours.</em></h1></section>
    <div class="checkout-layout">
      <div id="bag-items" class="bag-items"></div>
      <div id="checkout-slot"></div>
    </div>`;
  drawItems(root, bag);
  renderCheckoutForm(root, bag);
}

export function drawItems(root, bag) {
  const list = $("#bag-items", root);
  if (!bag.items.length) {
    list.innerHTML = '<p class="empty-state">Your bag is empty. <a href="#/">Find something lovely</a>.</p>';
  } else {
    list.innerHTML = bag.items.map((item) => {
      const product = item.product;
      const step = stepFor(product);
      return `
        <div class="bag-row">
          <img src="${escapeHtml(product.image || PRODUCT_IMAGE_FALLBACK)}" alt="" onerror="this.src='${PRODUCT_IMAGE_FALLBACK}'">
          <div>
            <h3>${escapeHtml(product.name)}</h3>
            <p class="muted">${escapeHtml(product.shop?.name || "")} · ${money(product.price)} / ${product.unit === "kg" ? "kg" : "piece"}${product.discountPercent ? ` <span class="discount-badge">-${product.discountPercent}%</span>` : ""}</p>
            <div class="qty-row small">
              <button class="qty-button" data-change="${escapeHtml(product.id)}" data-qty="${roundQuantity(item.quantity - step)}" aria-label="Decrease">−</button>
              <span class="qty-value">${quantityLabel(item.quantity, product.unit)}</span>
              <button class="qty-button" data-change="${escapeHtml(product.id)}" data-qty="${roundQuantity(item.quantity + step)}" aria-label="Increase" ${item.quantity + step > product.stock ? "disabled" : ""}>+</button>
              <button class="link-button" data-remove="${escapeHtml(product.id)}">Remove</button>
            </div>
          </div>
          <strong class="line-total">${money(item.lineTotal)}</strong>
        </div>`;
    }).join("");
  }
  list.querySelectorAll("[data-change]").forEach((button) => button.addEventListener("click", () => {
    if (Number(button.dataset.qty) > 0) mutate(root, () => api(`/api/bag/${encodeURIComponent(button.dataset.change)}`, { method: "PATCH", body: { quantity: Number(button.dataset.qty) } }));
  }));
  list.querySelectorAll("[data-remove]").forEach((button) => button.addEventListener("click", () => {
    mutate(root, () => api(`/api/bag/${encodeURIComponent(button.dataset.remove)}`, { method: "DELETE" }));
  }));
}

async function mutate(root, request) {
  try {
    const updated = await request();
    await refreshBagCount();
    drawItems(root, updated);
    renderCheckoutForm(root, updated);
  } catch (error) {
    toast(error.message, true);
  }
}

export function signInPrompt(title, text, next) {
  return `
    <section class="page-head"><p class="eyebrow">Account needed</p><h1>${title}</h1><p class="page-lede">${text}</p></section>
    <div class="cta-row">
      <a class="button button-dark" href="#/login?next=${encodeURIComponent(next)}">Sign in <span>→</span></a>
      <a class="button" href="#/register?next=${encodeURIComponent(next)}">Create an account <span>↗</span></a>
    </div>`;
}
