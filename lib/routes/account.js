// Registration, sign-in, sign-out, and the current session.
const crypto = require("node:crypto");
const { passwordRecord, hashPassword } = require("../store");
const { sendJson, readJson, cleanText } = require("../http");
const { createSession, endSession, setSessionCookie, sessionCookie, currentUser, publicUser } = require("../session");
const { shopFor } = require("../views");

async function handleAccount({ store, request, response, pathname, method, persist }) {
  if (method === "GET" && pathname === "/api/session") {
    const user = currentUser(store, request);
    const shop = user && user.role === "seller" ? shopFor(store, `shop-${user.id}`) : null;
    sendJson(response, 200, { user: publicUser(user), shop });
    return true;
  }

  if (method === "POST" && pathname === "/api/register") {
    const body = await readJson(request);
    const name = cleanText(body.name, 70);
    const email = cleanText(body.email, 160).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10) {
      sendJson(response, 400, { error: "Enter your name, a valid email, and a password of at least 10 characters." });
      return true;
    }
    if (store.users.some((user) => user.email === email)) {
      sendJson(response, 409, { error: "An account with that email already exists." });
      return true;
    }
    // Public sign-up always creates a customer. Sellers are added by the platform admin.
    const user = { id: crypto.randomUUID(), name, email, role: "customer", createdAt: new Date().toISOString(), ...(await passwordRecord(password)) };
    store.users.push(user);
    persist();
    sendJson(response, 201, { user: publicUser(user) }, setSessionCookie(response, createSession(user.id)));
    return true;
  }

  if (method === "POST" && pathname === "/api/login") {
    const body = await readJson(request);
    const email = cleanText(body.email, 160).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const user = store.users.find((entry) => entry.email === email);
    const candidate = user ? await hashPassword(password, user.salt) : "";
    const valid = user && candidate.length === user.hash.length && crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(user.hash));
    if (!valid) {
      sendJson(response, 401, { error: "Email or password is incorrect." });
      return true;
    }
    sendJson(response, 200, { user: publicUser(user) }, setSessionCookie(response, createSession(user.id)));
    return true;
  }

  if (method === "POST" && pathname === "/api/logout") {
    endSession(request);
    sendJson(response, 200, { ok: true }, { "Set-Cookie": sessionCookie("", 0) });
    return true;
  }

  return false;
}

module.exports = { handleAccount };
