// Account hub: orders and messages for everyone, plus the seller console and the admin panel by role.
import { state, api, $, escapeHtml, money, quantityLabel, toast, notice, dateLabel } from "./core.js";
import { renderSellerTools } from "./views-seller.js";
import { renderAdmin } from "./views-admin.js";
import { logout } from "./views-auth.js";
import { renderMessages } from "./views-messages.js";

const STATUSES = ["Processing", "Packed", "Shipped", "Delivered"];

export async function renderAccount(root, { section = "orders", placed = "" } = {}) {
  if (!state.user) {
    location.hash = "#/login?next=%23%2Faccount";
    return;
  }
  const role = state.user.role;
  const tabs = [["orders", "Orders"], ["messages", "Messages"]];
  if (role === "seller") tabs.push(["seller", "My shop"]);
  if (role === "admin") tabs.push(["admin", "Platform admin"]);
  const active = tabs.some(([id]) => id === section) ? section : "orders";

  root.innerHTML = `
    <section class="page-head account-head">
      <div><p class="eyebrow">${role === "customer" ? "Your account" : role === "seller" ? "Seller account" : "Admin account"}</p><h1>${escapeHtml(state.user.name)}</h1><p class="muted">${escapeHtml(state.user.email)}</p></div>
      <button id="logout" class="text-button" type="button">Sign out ↗</button>
    </section>
    <nav class="tabs" role="tablist">${tabs.map(([id, label]) => `<a role="tab" href="#/account/${id}" class="${id === active ? "active" : ""}">${label}</a>`).join("")}</nav>
    <div id="account-body"></div>`;
  $("#logout", root).addEventListener("click", () => logout().catch((error) => toast(error.message, true)));

  const body = $("#account-body", root);
  if (active === "orders") await renderOrders(body, placed);
  if (active === "messages") await renderMessages(body);
  if (active === "seller") await renderSellerTools(body);
  if (active === "admin") await renderAdmin(body);
}

async function renderOrders(body, placed) {
  const data = await api("/api/orders");
  const isSeller = state.user.role === "seller";
  const placedIds = placed ? placed.split(",") : [];
  const banner = placedIds.length ? `<p class="success-banner">Order${placedIds.length > 1 ? "s" : ""} ${placedIds.map(escapeHtml).join(", ")} placed. We’ll update the status as your parcel moves.</p>` : "";
  body.innerHTML = `${banner}${data.orders.length ? data.orders.map((order) => orderCard(order, isSeller)).join("") : '<p class="empty-state">No orders yet. <a href="#/shop">Start shopping</a>.</p>'}`;
  body.querySelectorAll("[data-status]").forEach((select) => select.addEventListener("change", async () => {
    try {
      await api(`/api/orders/${encodeURIComponent(select.dataset.status)}`, { method: "PATCH", body: { status: select.value } });
      toast("Order status updated.");
    } catch (error) {
      toast(error.message, true);
    }
  }));
}

function orderCard(order, isSeller) {
  const statusControl = isSeller
    ? `<select data-status="${escapeHtml(order.id)}" aria-label="Order status">${STATUSES.map((status) => `<option ${status === order.status ? "selected" : ""}>${status}</option>`).join("")}</select>`
    : `<span class="status-pill">${escapeHtml(order.status)}</span>`;
  return `
    <article class="order-card">
      <div class="order-top"><strong>${escapeHtml(order.id)}</strong><span class="muted">${escapeHtml(order.shopName)} · ${dateLabel(order.createdAt)}</span>${statusControl}</div>
      <ul class="order-items">${order.items.map((item) => `<li>${escapeHtml(item.name)} — ${quantityLabel(item.quantity, item.unit)} × ${money(item.unitPrice)}${item.discountPercent ? ` <span class="discount-badge">-${item.discountPercent}%</span>` : ""} = <strong>${money(item.lineTotal)}</strong></li>`).join("")}</ul>
      <p class="order-foot">Total <strong>${money(order.total)}</strong> · Deliver to ${escapeHtml(order.shipping.recipient)}, ${escapeHtml(order.shipping.district)} ${escapeHtml(order.shipping.postalCode)} · ${escapeHtml(order.payment)}</p>
      <a class="link-button" href="#/track?order=${encodeURIComponent(order.id)}">Track order</a>
    </article>`;
}
