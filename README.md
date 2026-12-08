# Lumina Market

Lumina Market is a locally runnable multi-seller marketplace for Bangladesh. Sellers each run a shop, list products, and set discounts. Shoppers browse without an account, and sign in to add to a bag, check out, review products they bought, and message sellers.

## Run locally

Requirements: Node.js 18 or newer. There are no packages to install.

```powershell
cd "D:\10th\Ai Literacy\project"
node server.js
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). The server binds to loopback only; set `PORT` to use another port.

On first start the app creates `data\store.json` with three demo sellers, their shops, and their Daraz-based products. Demo accounts:

- Platform admin: `admin@lumina.local` / `DemoAdmin123!` (set `ADMIN_EMAIL` and `ADMIN_PASSWORD` before the first run to change it)
- Demo sellers (password `DemoPass123!`):
  - `sylhet@lumina.local` — Sylhet Garden Co. (green tea, honey)
  - `rangpur@lumina.local` — Rangpur Spice Mart (turmeric, mango pickle)
  - `handloom@lumina.local` — Handloom Bazaar (jute bags, tea cup)

Anyone can create a customer account. Seller accounts are created by the admin from the **Platform admin** tab.

## What each role can do

- **Everyone:** browse, search, filter by category, shop, price, and rating, see discounts, open product details, and read reviews.
- **Customer:** add to a bag (saved to the account), check out in four steps (bag → address → payment → ready to ship), track the order's progress, review products they bought (once each), and message shops.
- **Seller:** add, edit, and remove products in their own shop; set discounts on one product, a whole category, or the whole shop, with an optional end date; update the status of their shop's orders; reply to customer messages.
- **Admin:** create seller accounts with their shops.

When more than one discount applies to a product, the product-specific offer wins, then the category offer, then the shop-wide offer.

## Demo catalogue (Daraz)

`seed/demo-catalog.json` and `public/images/products/` come from `scripts/fetch-daraz-catalog.js`, which reads Daraz Bangladesh search results and downloads the listing images. Titles, prices, and photos belong to the original Daraz sellers and are used here only for a demo. Do not use them in a public product.

To rebuild the catalogue: `node scripts/fetch-daraz-catalog.js`. It replaces the images, so run `npm run resize-images` afterwards to keep them small, then delete `data\store.json` to reseed.

## Tests

With the server running in another window:

```powershell
node scripts/smoke-test.js
node scripts/check-imports.js
```

The smoke test covers browsing without login, login gates, seller and admin access rules, discount precedence, checkout, reviews, and messages. The import check confirms every front-end module import resolves.

## Project files

- `server.js` — HTTP server and static file serving.
- `lib\` — API routes (`routes\`), discount rules (`pricing.js`), login sessions, storage, and shared helpers.
- `public\` — single-page app: `index.html`, `app.js` (router), `js\` (views), `styles.css`.
- `seed\demo-catalog.json` — demo sellers and products.
- `scripts\` — catalogue importer and tests.
- `E-Commerce_Platform_Project_Proposal-v2.pdf` — the project brief.
- `PROMPTS.md` — prompt log for this project.

## Limits and notes

This is a local demo. It does not provide production security: sessions are held in memory and are lost when the server restarts, there is no HTTPS, no rate limiting, and no account recovery. Payments are simulated; no money is collected and no courier is booked. Delivery fees are not calculated. Data is stored in a JSON file, not a database. Do not expose this server to the internet or use real customer data.
