// Browsing signals and the "did you like this?" popup. Only signed-in customers are tracked; the server ignores everyone else.
import { api, state, escapeHtml, toast } from "./core.js";

const POPUP_DELAY_MS = 9000; // ask after the visitor has looked at a product for a while
const sent = new Set(); // avoid sending the same view twice in one visit

export function track(type, payload = {}) {
  if (!state.user || state.user.role !== "customer") return;
  api("/api/signals", { method: "POST", body: { type, ...payload } }).catch(() => {});
}

export function trackView(productId) {
  const key = `view:${productId}`;
  if (sent.has(key)) return;
  sent.add(key);
  track("view", { productId });
}

export function trackSearch(query) {
  const text = String(query || "").trim();
  if (text.length < 2) return;
  track("search", { query: text });
}

// Shows the popup once per product for signed-in customers who have not answered yet.
export async function maybeAskFeedback(root, product) {
  if (!state.user || state.user.role !== "customer") return;
  const status = await api(`/api/signals/feedback/${encodeURIComponent(product.id)}`).catch(() => ({ answered: true }));
  if (status.answered) return;
  const timer = setTimeout(() => showPopup(root, product), POPUP_DELAY_MS);
  // If the visitor leaves the product page first, drop the popup.
  const cancel = () => { clearTimeout(timer); window.removeEventListener("hashchange", cancel); };
  window.addEventListener("hashchange", cancel);
}

function showPopup(root, product) {
  if (document.getElementById("feedback-popup")) return;
  const popup = document.createElement("div");
  popup.id = "feedback-popup";
  popup.className = "feedback-popup";
  popup.setAttribute("role", "dialog");
  popup.setAttribute("aria-label", "Product feedback");
  popup.innerHTML = `
    <p class="feedback-title">Did you like <strong>${escapeHtml(product.name)}</strong>?</p>
    <p class="muted">Your answer tunes what we show you next time.</p>
    <div class="feedback-actions">
      <button type="button" class="button button-dark" data-answer="like">Yes, I like it 👍</button>
      <button type="button" class="button" data-answer="dislike">Not for me 👎</button>
    </div>
    <button type="button" class="feedback-close" aria-label="Close">×</button>`;
  document.body.appendChild(popup);
  requestAnimationFrame(() => popup.classList.add("show"));

  const close = () => {
    popup.classList.remove("show");
    setTimeout(() => popup.remove(), 250);
  };
  popup.querySelector(".feedback-close").addEventListener("click", close);
  popup.querySelectorAll("[data-answer]").forEach((button) => button.addEventListener("click", async () => {
    try {
      await api("/api/signals", { method: "POST", body: { type: button.dataset.answer, productId: product.id } });
      toast(button.dataset.answer === "like" ? "Thanks! We’ll show more like this." : "Thanks, we’ll show you less like this.");
    } catch (error) {
      toast(error.message, true);
    }
    close();
  }));
}
