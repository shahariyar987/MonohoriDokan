// Welcome page at "/": the project story, live marketplace numbers, and entry points into the shop.
import { api, $, escapeHtml } from "./core.js";

export async function renderWelcome(root) {
  root.innerHTML = `
    <section class="welcome-hero">
      <div class="welcome-copy">
        <p class="eyebrow">Welcome to Lumina Market</p>
        <h1>Good things from <em>Bangladesh,</em><br>sold by the people who make them.</h1>
        <p class="page-lede">Lumina is a marketplace where small sellers across Bangladesh open their own shops. Sylhet tea, Rangpur turmeric, handwoven jute and everyday tableware, each listed by the seller who grew, made or chose it.</p>
        <div class="cta-row">
          <a class="button button-dark" href="#/shop">Browse the shop <span>→</span></a>
          <a class="button" href="#/sellers">Meet the sellers <span>↗</span></a>
        </div>
      </div>
      <div class="welcome-stats" id="welcome-stats" aria-live="polite">
        <div class="stat"><strong>…</strong><span>Loading the marketplace</span></div>
      </div>
    </section>

    <section class="welcome-story">
      <div class="story-block">
        <h2>Why we built it</h2>
        <p>Small producers often reach buyers only through a middleman, or not at all. Lumina gives each seller a shop of their own, with their own prices, stock and discounts, and gives buyers one place to find them.</p>
      </div>
      <div class="story-block">
        <h2>How it works</h2>
        <ol>
          <li><strong>Browse freely.</strong> Search, filter and read product details and reviews without an account.</li>
          <li><strong>Sign in to buy.</strong> Your bag is saved to your account and checkout splits your order by shop.</li>
          <li><strong>Sellers stay in control.</strong> Each shop sets its own prices, stock and discounts on a product, a category or the whole shop.</li>
        </ol>
      </div>
      <div class="story-block">
        <h2>Our promise</h2>
        <p>Prices are in taka. Weighed goods are sold by the quarter kilo. You pay on delivery.</p>
      </div>
    </section>`;

  try {
    const stats = await api("/api/stats");
    $("#welcome-stats", root).innerHTML = `
      <div class="stat"><strong>${stats.shops}</strong><span>Independent shops</span></div>
      <div class="stat"><strong>${stats.products}</strong><span>Products listed</span></div>
      <div class="stat"><strong>${stats.onSale}</strong><span>Currently on sale</span></div>
      <div class="stat"><strong>${stats.reviews}</strong><span>Customer reviews</span></div>
      <div class="category-links">${stats.categories.map((category) => `<a href="#/shop?category=${encodeURIComponent(category.name)}">${escapeHtml(category.name)} <span>${category.count}</span></a>`).join("")}</div>`;
  } catch {
    $("#welcome-stats", root).innerHTML = '<div class="stat"><strong>—</strong><span>Marketplace is unavailable right now</span></div>';
  }
}
