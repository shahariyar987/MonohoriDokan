// Seller console: shop summary and product management. Discounts are in views-seller-discounts.js.
import { api, $, escapeHtml, money, toast, notice } from "./core.js";
import { CATEGORIES, wireDiscountForm, discountRow } from "./views-seller-discounts.js";
import { productRow } from "./views-seller-rows.js";
import { suggestionsPanel, wireSuggestions } from "./views-seller-suggest.js";

export async function renderSellerTools(body) {
  const [summary, products, discounts] = await Promise.all([
    api("/api/seller/summary"),
    api("/api/seller/products"),
    api("/api/seller/discounts")
  ]);
  body.innerHTML = `
    <div class="stat-row">
      <div class="stat"><strong>${summary.productCount}</strong><span>Products</span></div>
      <div class="stat"><strong>${summary.orderCount}</strong><span>Orders</span></div>
      <div class="stat"><strong>${money(summary.revenue)}</strong><span>Revenue</span></div>
      <div class="stat"><strong>${summary.lowStock.length}</strong><span>Low stock</span></div>
    </div>
    <div class="seller-columns">
      <section>
        <h2>Your products</h2>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Product</th><th>Price</th><th>Stock</th><th>Offer</th></tr></thead>
          <tbody>${products.products.map(productRow).join("") || '<tr><td colspan="4">No products yet.</td></tr>'}</tbody>
        </table></div>
        <form id="new-product" class="stack-form">
          <h3>Add a product</h3>
          <label>Name<input name="name" required maxlength="100"></label>
          <div class="form-row">
            <label>Category<select name="category">${CATEGORIES.map((item) => `<option>${item}</option>`).join("")}</select></label>
            <label>Price (৳)<input name="price" type="number" min="1" step="1" required></label>
          </div>
          <div class="form-row">
            <label>Sell by<select name="unit"><option value="piece">Piece</option><option value="kg">Kilogram (kg)</option></select></label>
            <label>Stock<input name="stock" type="number" min="0" step="1" required></label>
          </div>
          <label>Description<input name="description" required maxlength="240"></label>
          <button class="button button-dark" type="submit">Add product <span>+</span></button>
          <p id="product-notice" class="notice" role="status"></p>
        </form>
      </section>
      <section>
        <h2>Discounts</h2>
        <form id="new-discount" class="stack-form">
          <label>Apply to<select name="scope"><option value="product">One product</option><option value="category">A category</option><option value="shop">Whole shop</option></select></label>
          <label data-only="product">Product<select name="productId">${products.products.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join("")}</select></label>
          <label data-only="category" hidden>Category<select name="category">${CATEGORIES.map((item) => `<option>${item}</option>`).join("")}</select></label>
          <div class="form-row">
            <label>Discount %<input name="percent" type="number" min="1" max="90" step="1" required></label>
            <label>Ends on (optional)<input name="endsAt" type="date"></label>
          </div>
          <button class="button button-dark" type="submit">Create discount <span>+</span></button>
          <p id="discount-notice" class="notice" role="status"></p>
        </form>
        <ul class="discount-list">${discounts.discounts.map(discountRow).join("") || '<li class="muted">No discounts yet.</li>'}</ul>
      </section>
    </div>`;

  const refresh = () => renderSellerTools(body);
  const suggestHtml = await suggestionsPanel();
  body.insertAdjacentHTML("beforeend", suggestHtml);
  wireSuggestions(body, refresh);
  wireProductForm(body, refresh);
  wireDiscountForm(body, refresh);
  body.querySelectorAll("[data-stock]").forEach((input) => input.addEventListener("change", () => updateProduct(input.dataset.stock, { stock: Number(input.value) }, refresh)));
  body.querySelectorAll("[data-price]").forEach((input) => input.addEventListener("change", () => updateProduct(input.dataset.price, { price: Number(input.value) }, refresh)));
  body.querySelectorAll("[data-delete-product]").forEach((button) => button.addEventListener("click", () => removeProduct(button.dataset.deleteProduct, refresh)));
}

function wireProductForm(body, refresh) {
  const form = $("#new-product", body);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    try {
      await api("/api/seller/products", { method: "POST", body: { ...values, price: Number(values.price), stock: Number(values.stock) } });
      toast("Product added.");
      await refresh();
    } catch (error) {
      notice($("#product-notice", body), error.message, true);
    }
  });
}

async function updateProduct(id, change, refresh) {
  try {
    await api(`/api/seller/products/${encodeURIComponent(id)}`, { method: "PATCH", body: change });
    toast("Saved.");
    await refresh();
  } catch (error) {
    toast(error.message, true);
  }
}

async function removeProduct(id, refresh) {
  if (!confirm("Remove this product from your shop?")) return;
  try {
    await api(`/api/seller/products/${encodeURIComponent(id)}`, { method: "DELETE" });
    toast("Product removed.");
    await refresh();
  } catch (error) {
    toast(error.message, true);
  }
}
