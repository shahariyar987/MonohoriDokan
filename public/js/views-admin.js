// Platform admin: list sellers and their shops, and create a new seller account with a shop.
import { api, $, escapeHtml, toast, notice } from "./core.js";

export async function renderAdmin(body) {
  const data = await api("/api/admin/sellers");
  body.innerHTML = `
    <div class="seller-columns">
      <section>
        <h2>Sellers <span class="count">${data.sellers.length}</span></h2>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Seller</th><th>Shop</th><th>Email</th></tr></thead>
          <tbody>${data.sellers.map((seller) => `
            <tr><td>${escapeHtml(seller.name)}</td><td>${escapeHtml(seller.shop?.name || "—")}</td><td>${escapeHtml(seller.email)}</td></tr>`).join("") || '<tr><td colspan="3">No sellers yet.</td></tr>'}</tbody>
        </table></div>
        <p class="muted">Registered users: ${data.userCount}</p>
      </section>
      <section>
        <form id="new-seller" class="stack-form">
          <h2>Add a seller</h2>
          <p class="muted">Creates a seller login and a shop. Sellers then add their own products and discounts.</p>
          <label>Seller name<input name="name" required minlength="2"></label>
          <label>Shop name<input name="shopName" required minlength="2"></label>
          <label>Email<input name="email" type="email" required></label>
          <label>Temporary password (min 10 characters)<input name="password" type="password" minlength="10" required></label>
          <button class="button button-dark" type="submit">Create seller <span>+</span></button>
          <p id="seller-notice" class="notice" role="status"></p>
        </form>
      </section>
    </div>`;

  $("#new-seller", body).addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await api("/api/admin/sellers", { method: "POST", body: values });
      toast("Seller created.");
      await renderAdmin(body);
    } catch (error) {
      notice($("#seller-notice", body), error.message, true);
    }
  });
}
