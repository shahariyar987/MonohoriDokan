// Checkout form: delivery details, then one order per shop is created on the server.
import { api, $, escapeHtml, money, notice, toast, refreshBagCount, state } from "./core.js";

const DIVISIONS = ["Barishal", "Chattogram", "Dhaka", "Khulna", "Mymensingh", "Rajshahi", "Rangpur", "Sylhet"];

export function renderCheckoutForm(root, bag) {
  const slot = $("#checkout-slot", root);
  const hasItems = bag.items.length > 0;
  slot.innerHTML = `
    <form id="checkout-form" class="checkout-card">
      <h2>Delivery across Bangladesh</h2>
      <label>Recipient name<input name="recipient" autocomplete="name" value="${escapeHtml(state.user?.name || "")}" required></label>
      <label>Mobile number<input name="phone" type="tel" autocomplete="tel" placeholder="01XXXXXXXXX" required></label>
      <label>Street address<input name="address" autocomplete="street-address" required></label>
      <div class="form-row">
        <label>District<input name="district" required></label>
        <label>Division<select name="division" required><option value="">Choose division</option>${DIVISIONS.map((item) => `<option>${item}</option>`).join("")}</select></label>
      </div>
      <label>4-digit postal code<input name="postalCode" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required></label>
      <div class="order-total"><span>Items subtotal</span><strong>${money(bag.total)}</strong></div>
      <p class="fine-print">You’ll pay in cash when the courier hands over your parcel.</p>
      <button class="button button-dark wide" type="submit" ${hasItems ? "" : "disabled"}>Place order <span>→</span></button>
      <p id="checkout-notice" class="notice" role="status"></p>
    </form>`;
  $("#checkout-form", slot).addEventListener("submit", (event) => placeOrder(event, root));
}

async function placeOrder(event, root) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const shipping = Object.fromEntries(["recipient", "phone", "address", "district", "division", "postalCode"].map((key) => [key, form.get(key)]));
  try {
    const result = await api("/api/checkout", { method: "POST", body: { shipping } });
    await refreshBagCount();
    toast("Order placed. Thank you!");
    location.hash = `#/orders?placed=${encodeURIComponent(result.orders.map((order) => order.id).join(","))}`;
  } catch (error) {
    notice($("#checkout-notice", root), error.message, true);
  }
}
