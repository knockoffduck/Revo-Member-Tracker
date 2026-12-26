import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const origin = process.env.ORIGIN || "http://localhost:4120";
let cookie = "";
async function call(path, body, expected = 200) {
  const r = await fetch(origin + path, {
    method: body ? "POST" : "GET",
    headers: { origin, cookie, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  console.log(path, r.status);
  assert.equal(r.status, expected);
  if (r.headers.getSetCookie().length)
    cookie = r.headers
      .getSetCookie()
      .map((s) => s.split(";")[0])
      .join("; ");
  return r;
}
const pref = "/api/account/gym-preferences";
const credentials = {
  email: randomUUID() + "@example.com",
  password: randomUUID() + "Aa1",
};
await call(pref, ["Belmont"], 401);
const signup = await (
  await call("/api/account/sign-up", {
    ...credentials,
    name: "Migration test",
  })
).json();
assert.equal(signup.user.isAdmin, false);
await call(pref, ["bad gym"], 400);
await call(pref, ["Belmont"]);
assert.deepEqual((await (await call(pref)).json())[0].GymPreferences, [
  "Belmont",
]);
await call("/api/auth/sign-out", {});
await call("/api/account/sign-in", credentials);
assert.deepEqual((await (await call(pref)).json())[0].GymPreferences, [
  "Belmont",
]);
assert.match(await (await call("/gyms")).text(), /data-account=.*Belmont/);
await call("/api/auth/sign-out", {});
