# Lumina Market

Lumina Market is a locally runnable e-commerce MVP for considered everyday goods. It includes a searchable and filterable catalog, a persistent shopping bag, customer accounts, stock-aware demo checkout, order history, seller inventory tools, and buyer/seller support messages that refresh in near real time.

The storefront is localized for a Bangladesh-focused demo: prices use Bangladeshi taka (BDT), weight-based products sell in 0.25 kg increments, and piece-based goods retain whole-piece quantities. The landing page introduces the collection and links to category-filtered shopping.

## Run locally

Requirements: Node.js 18 or newer. The app uses Node's built-in modules and needs no package installation.

```powershell
cd "D:\10th\Ai Literacy\project"
node server.js
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). The server binds to loopback only. To use a different port, set `PORT` before starting it.

On its first run, the app creates `data\store.json` with sample products and a demo administrator:

- Email: `admin@lumina.local`
- Password: `DemoAdmin123!`

For a fresh local store with different administrator credentials, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` before the first run. The initial password must be at least 10 characters. These variables only seed a new data file; they do not reset or modify existing accounts. The data directory is ignored by Git.

Create a customer account in the storefront to try shopping. As the administrator, add or edit products, change stock, remove listings, advance order statuses through Processing, Packed, Shipped, and Delivered, review customer conversations, and reply in the selected conversation. Product, account, order, and message records persist between server restarts. Session sign-ins are kept in memory, so users sign in again after a restart. The browser stores the shopping bag locally.

Checkout accepts a Bangladesh delivery address and lets shoppers select Pathao, RedX, or Steadfast. These are demo labels only: no courier API, live availability, rate quote, fee, or booking is connected. The checkout total is the items subtotal; delivery cost is not included.

To back up the demo data, stop the server and copy `data\store.json` to a safe location. To restore it, stop the server and replace that file with the backup.

## Headlining feature

**Student decision required before submission.** A provisional candidate is the *Thoughtful Finds* experience: discover small-batch everyday goods through price, rating, and category filters, with buyer-to-seller conversations available alongside order support. This is only a suggested direction, not a confirmed student-defined feature; choose or revise the headlining feature and update this section before submitting.

## Scope and safety notes

Checkout creates a local demo order and updates inventory. It does **not** collect payment details, contact a payment provider, or charge money. Do not enter real payment information. The Bangladesh address and courier selection are stored with demo orders only; they do not initiate delivery.

Passwords are stored as salted scrypt hashes. The local demo uses an HTTP-only, SameSite cookie and loopback HTTP; it is not a production deployment. It does not provide production-grade session persistence, HTTPS, account recovery, rate limiting, a payment integration, or a transactional database. Do not expose this server to the public internet or use real customer data. A real deployment needs HTTPS, hardened authentication/session handling, a maintained database with transactions and backups, and a compliant payment provider.

## Project files

- `server.js` — dependency-free HTTP server, API, local JSON persistence, password hashing, and demo admin setup.
- `public\` — responsive storefront and browser client.
- `data\store.json` — created on first start; contains local demo data and is not committed.
- `E-Commerce_Platform_Project_Proposal-v2.pdf` — supplied project brief.
- `PROMPTS.md` — prompts and project brief used to guide this implementation.
