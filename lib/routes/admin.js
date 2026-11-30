// Platform admin: create seller accounts with their shop, and list all sellers and users.
const crypto = require("node:crypto");
const { sendJson, readJson, cleanText } = require("../http");
const { requireUser, publicUser } = require("../session");
const { passwordRecord } = require("../store");
const { shopFor } = require("../views");

async function handleAdmin({ store, request, response, pathname, method, persist }) {
  if (!pathname.startsWith("/api/admin/")) return false;
  const user = requireUser(store, request, response, ["admin"]);
  if (!user) return true;

  if (pathname === "/api/admin/sellers" && method === "GET") {
    const sellers = store.users.filter((item) => item.role === "seller").map((item) => ({ ...publicUser(item), shop: shopFor(store, `shop-${item.id}`) }));
    sendJson(response, 200, { sellers, userCount: store.users.length });
    return true;
  }

  if (pathname === "/api/admin/sellers" && method === "POST") {
    const body = await readJson(request);
    const name = cleanText(body.name, 70);
    const email = cleanText(body.email, 160).toLowerCase();
    const shopName = cleanText(body.shopName, 80);
    const password = typeof body.password === "string" ? body.password : "";
    if (name.length < 2 || shopName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10) {
      sendJson(response, 400, { error: "Enter a name, shop name, valid email, and a password of at least 10 characters." });
      return true;
    }
    if (store.users.some((item) => item.email === email)) {
      sendJson(response, 409, { error: "An account with that email already exists." });
      return true;
    }
    const seller = { id: crypto.randomUUID(), name, email, role: "seller", createdAt: new Date().toISOString(), ...(await passwordRecord(password)) };
    const shop = { id: `shop-${seller.id}`, sellerId: seller.id, name: shopName, description: cleanText(body.description, 240), createdAt: new Date().toISOString() };
    store.users.push(seller);
    store.shops.push(shop);
    persist();
    sendJson(response, 201, { seller: { ...publicUser(seller), shop } });
    return true;
  }

  sendJson(response, 404, { error: "API route not found." });
  return true;
}

module.exports = { handleAdmin };
