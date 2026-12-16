// Adds a newsletter signup to Resend. Env vars: RESEND_API_KEY, RESEND_SEGMENT_ID
const API = "https://api.resend.com";
const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json" },
});

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  let data;
  try { data = await req.json(); } catch { return json(400, { error: "Bad request" }); }

  // Honeypot: bots fill the hidden field. Pretend success.
  if (data.company) return json(200, { ok: true });

  const email = String(data.email || "").trim().toLowerCase();
  const firstName = String(data.firstName || "").trim().slice(0, 80);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) {
    return json(400, { error: "Please enter a valid email address." });
  }

  const key = process.env.RESEND_API_KEY;
  const segment = process.env.RESEND_SEGMENT_ID;
  if (!key || !segment) return json(500, { error: "Signup isn't configured yet." });
  const headers = { Authorization: `Bearer ${key}`, "content-type": "application/json" };

  const body = { email, unsubscribed: false, segments: [{ id: segment }] };
  if (firstName) body.first_name = firstName;
  const res = await fetch(`${API}/contacts`, { method: "POST", headers, body: JSON.stringify(body) });
  if (res.ok) return json(200, { ok: true });

  // Already a contact: make sure they're in the segment and re-subscribed.
  const err = await res.text();
  if (res.status === 409 || /exist/i.test(err)) {
    const enc = encodeURIComponent(email);
    await fetch(`${API}/contacts/${enc}/segments/${segment}`, { method: "POST", headers });
    await fetch(`${API}/contacts/${enc}`, { method: "PATCH", headers, body: JSON.stringify({ unsubscribed: false }) });
    return json(200, { ok: true });
  }
  console.error("Resend error", res.status, err);
  return json(502, { error: "Something went wrong. Please try again." });
};
