// Seller panel: products the data suggests discounting to grow sales, with one-click discounts.
import { api, escapeHtml, toast } from "./core.js";

export async function suggestionsPanel() {
  const data = await api("/api/seller/suggestions").catch(() => ({ suggestions: [] }));
  if (!data.suggestions.length) {
    return `<section class="suggest"><h2>Discount ideas</h2><p class="muted">No suggestions yet. Ideas appear once shoppers view your products and some stay unsold.</p></section>`;
  }
  return `
    <section class="suggest">
      <h2>Discount ideas <span class="count">${data.suggestions.length}</span></h2>
      <p class="muted">These products get attention but are not selling well. A small discount may help.</p>
      <ul class="suggest-list">${data.suggestions.map((item) => `
        <li>
          <div><strong>${escapeHtml(item.name)}</strong><br><span class="muted">${escapeHtml(item.reason)}</span></div>
          <button class="button button-dark" type="button" data-suggest="${escapeHtml(item.productId)}" data-percent="${item.suggestedPercent}">${item.suggestedPercent}% off</button>
        </li>`).join("")}</ul>
    </section>`;
}

// Wires the one-click buttons. Creates a product-level discount that can be ended in the Discounts list.
export function wireSuggestions(body, refresh) {
  body.querySelectorAll("[data-suggest]").forEach((button) => button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      await api("/api/seller/discounts", { method: "POST", body: { scope: "product", productId: button.dataset.suggest, percent: Number(button.dataset.percent) } });
      toast("Discount created.");
      await refresh();
    } catch (error) {
      toast(error.message, true);
      button.disabled = false;
    }
  }));
}
