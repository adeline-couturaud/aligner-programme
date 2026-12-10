// Liste d'attente « Mon Carnet Aligné » (alignerconseil.fr/mon-carnet-aligne.html)
// 1. Enregistre l'inscription dans public.carnet_waitlist (service role, RLS sans politique).
// 2. Crée (ou retrouve) le contact dans Systeme.io et lui ajoute le tag « Newsletter ».
// 3. Envoie un e-mail de confirmation via Resend (au plus 1 par adresse).
// Secrets : SYSTEME_API_KEY, RESEND_API_KEY (déjà utilisés), SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY (fournis par Supabase).

const ORIGINES = ["https://alignerconseil.fr", "https://www.alignerconseil.fr"];
const API = "https://api.systeme.io/api";
const TAG_NEWSLETTER = 2319526;
const FROM = "Adeline · Aligner Conseil <adeline@notifications.alignerconseil.fr>";
const REPLY_TO = "contact@alignerconseil.fr";
const PAGE = "https://alignerconseil.fr/mon-carnet-aligne.html";

function cors(origin: string | null) {
  const o = origin && ORIGINES.includes(origin) ? origin : ORIGINES[0];
  return { "Access-Control-Allow-Origin": o, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type", "Vary": "Origin" };
}
function json(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors(origin) } });
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
async function hash(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 24);
}

function emailConfirmation(prenom: string) {
  const sujet = `${prenom}, votre place sur la liste d'attente est réservée ✨`;
  const texte = [
    `Bonjour ${prenom},`, "",
    "Merci pour votre inscription ! Vous serez prévenue en premier à l'ouverture de Mon Carnet Aligné · Mon dressing, mon style, le 11 janvier 2027.", "",
    "21 jours d'exercices courts, avec vos propres vêtements, pour trouver ou retrouver une image qui vous ressemble.", "",
    "Offre Fondatrices : 37 € au lieu de 47 €, pour les 30 premières, du 11 au 20 janvier.", "",
    "D'ici là, je vous envoie quelques conseils pour préparer votre dressing.", "",
    "À très vite,", "Adeline", "Aligner Conseil · Révéler l'humain, renforcer l'impact", PAGE, "",
    "Vous recevez cet e-mail parce que vous vous êtes inscrite à la liste d'attente de Mon Carnet Aligné. Vous recevrez aussi mes conseils image et style, avec une désinscription possible à tout moment.",
  ].join("\n");
  const p = esc(prenom);
  const html = `<!DOCTYPE html><html lang="fr"><body style="margin:0;padding:0;background:#fcf8f2;font-family:Arial,Helvetica,sans-serif;color:#2b2b2b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fcf8f2"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#9b0047;padding:22px 28px;color:#ffffff;font-family:Georgia,'Times New Roman',serif;font-size:20px">Mon Carnet Aligné</td></tr>
<tr><td style="padding:28px;font-size:16px;line-height:1.6">
<p style="margin:0 0 14px">Bonjour ${p},</p>
<p style="margin:0 0 18px">Merci pour votre inscription ! Vous serez prévenue <strong>en premier</strong> à l'ouverture de <strong>Mon Carnet Aligné · Mon dressing, mon style</strong>, le <strong>11 janvier 2027</strong>.</p>
<div style="background:#f1d9d5;border-radius:12px;padding:20px;margin:0 0 20px">
<p style="margin:0 0 6px;font-family:Georgia,'Times New Roman',serif;color:#9b0047;font-size:18px"><strong>Offre Fondatrices</strong></p>
<p style="margin:0;color:#174d46">37 € au lieu de 47 €, pour les 30 premières, du 11 au 20 janvier.</p></div>
<p style="margin:0 0 18px">21 jours d'exercices courts, avec vos propres vêtements, pour trouver ou retrouver une image qui vous ressemble. D'ici là, je vous envoie quelques conseils pour préparer votre dressing.</p>
<p style="margin:0">À très vite,<br><strong>Adeline</strong><br><span style="color:#174d46">Aligner Conseil · Révéler l'humain, renforcer l'impact</span><br><a href="${PAGE}" style="color:#9b0047">Découvrir le carnet</a></p>
</td></tr>
<tr><td style="padding:16px 28px 24px;font-size:12px;line-height:1.5;color:#777">Vous recevez cet e-mail parce que vous vous êtes inscrite à la liste d'attente de Mon Carnet Aligné. Vous recevrez aussi mes conseils image et style, avec une désinscription possible à tout moment.</td></tr>
</table></td></tr></table></body></html>`;
  return { sujet, texte, html };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "POST") return json({ ok: false, erreur: "methode" }, 405, origin);
  if (!origin || !ORIGINES.includes(origin)) return json({ ok: false, erreur: "origine" }, 403, origin);

  let d: Record<string, unknown> = {};
  try { d = await req.json(); } catch { return json({ ok: false, erreur: "format" }, 400, origin); }
  if (typeof d.site === "string" && d.site.trim() !== "") return json({ ok: true }, 200, origin); // champ piège

  const email = String(d.email ?? "").trim().toLowerCase();
  const prenom = String(d.prenom ?? "").replace(/[^\p{L}\s'’-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 40);
  const source = String(d.source ?? "").replace(/[^a-z0-9_-]/gi, "").slice(0, 40) || null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return json({ ok: false, erreur: "email" }, 400, origin);
  if (!prenom) return json({ ok: false, erreur: "prenom" }, 400, origin);
  if (d.consentement !== true) return json({ ok: false, erreur: "consentement" }, 400, origin);

  // 1. Liste d'attente (bloquant : c'est la source de vérité pour prévenir à l'ouverture)
  const sbUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const sbKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const w = await fetch(`${sbUrl}/rest/v1/carnet_waitlist?on_conflict=email`, {
    method: "POST",
    headers: { apikey: sbKey, Authorization: "Bearer " + sbKey, "Content-Type": "application/json", Prefer: "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify({ email, prenom, source }),
  });
  if (!w.ok) { console.error("waitlist", w.status, (await w.text()).slice(0, 300)); return json({ ok: false, erreur: "enregistrement" }, 502, origin); }
  const inseres = await w.json().catch(() => []);
  const nouveau = Array.isArray(inseres) && inseres.length > 0;

  // 2. Systeme.io (non bloquant)
  const cle = (Deno.env.get("SYSTEME_API_KEY") ?? "").trim().replace(/^["']|["']$/g, "").trim();
  if (cle) {
    const H = { "X-API-Key": cle, "Content-Type": "application/json", "Accept": "application/json" };
    let id: number | null = null;
    const r = await fetch(`${API}/contacts`, { method: "POST", headers: H, body: JSON.stringify({ email, locale: "fr", fields: [{ slug: "first_name", value: prenom }] }) });
    if (r.ok) { id = (await r.json().catch(() => ({})))?.id ?? null; }
    else {
      const t = await r.text();
      if (r.status === 422 && /already|déjà|used|utilis/i.test(t)) {
        const g = await fetch(`${API}/contacts?email=${encodeURIComponent(email)}`, { headers: H });
        id = (await g.json().catch(() => ({})))?.items?.[0]?.id ?? null;
      } else console.error("Systeme.io creation", r.status, t.slice(0, 300));
    }
    if (id) {
      const t = await fetch(`${API}/contacts/${id}/tags`, { method: "POST", headers: H, body: JSON.stringify({ tagId: TAG_NEWSLETTER }) });
      if (!t.ok && t.status !== 422) console.error("Systeme.io tag", t.status, (await t.text()).slice(0, 300));
    }
  } else console.error("SYSTEME_API_KEY manquante");

  // 3. Confirmation (non bloquant, une seule fois par adresse)
  const resend = Deno.env.get("RESEND_API_KEY") ?? "";
  if (resend && nouveau) {
    const m = emailConfirmation(prenom);
    const e = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Authorization": "Bearer " + resend, "Content-Type": "application/json", "Idempotency-Key": "carnet-attente-" + (await hash(email)) },
      body: JSON.stringify({ from: FROM, to: [email], reply_to: REPLY_TO, subject: m.sujet, text: m.texte, html: m.html }),
    });
    if (!e.ok) console.error("Resend", e.status, (await e.text()).slice(0, 300));
  }

  return json({ ok: true, nouveau }, 200, origin);
});
