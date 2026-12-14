import { createServerFn } from "@tanstack/react-start";
import { buildPushPayload } from "@block65/webcrypto-web-push";

type Input = { kind: "call" | "dm"; id: string; accessToken: string };

export const sendPush = createServerFn({ method: "POST" })
  .validator((d: Input) => d)
  .handler(async ({ data }) => {
    const env = process.env;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any; // push_subscriptions fehlt noch in den generierten Typen

    const { data: auth } = await db.auth.getUser(data.accessToken);
    const me = auth.user?.id;
    if (!me) throw new Error("Nicht angemeldet");

    // Empfänger und Text kommen nur aus der Datenbank, nie vom Client
    let to: string;
    let text = "";
    if (data.kind === "call") {
      const { data: call } = await db.from("calls").select("callee_id")
        .eq("id", data.id).eq("caller_id", me).eq("status", "ringing").single();
      if (!call) throw new Error("Anruf nicht gefunden");
      to = call.callee_id;
    } else {
      const { data: m } = await db.from("messages").select("body, conversation_id")
        .eq("id", data.id).eq("sender_id", me).single();
      if (!m?.conversation_id) throw new Error("DM nicht gefunden");
      const { data: c } = await db.from("conversations").select("user_a, user_b")
        .eq("id", m.conversation_id).single();
      if (!c) throw new Error("Chat nicht gefunden");
      to = c.user_a === me ? c.user_b : c.user_a;
      text = (m.body || "Anhang").slice(0, 100);
    }

    const { data: profile } = await db.from("profiles").select("display_name").eq("id", me).single();
    const name: string = profile?.display_name ?? "Jemand";

    const { data: subs, error } = await db.from("push_subscriptions").select("endpoint, keys").eq("user_id", to);
    if (error) throw new Error(error.message);

    const vapid = {
      subject: env['VAPID_SUBJECT']!,
      publicKey: env['VAPID_PUBLIC_KEY']!,
      privateKey: env['VAPID_PRIVATE_KEY']!,
    };
    const isCall = data.kind === "call";
    const message = {
      data: {
        title: isCall ? "Eingehender Anruf" : name,
        body: isCall ? `${name} ruft dich an...` : text,
        url: "/",
        isCall,
      },
      options: { ttl: isCall ? 45 : 86400, urgency: "high" as const },
    };

    const results = await Promise.allSettled(
      (subs ?? []).map(async ({ endpoint, keys }: any) => {
        const payload = await buildPushPayload(message, { endpoint, keys, expirationTime: null }, vapid);
        const res = await fetch(endpoint, payload);
        if (res.status === 404 || res.status === 410) {
          await db.from("push_subscriptions").delete().eq("endpoint", endpoint);
        }
        if (!res.ok) {
          console.error("Push abgelehnt", res.status, await res.text());
          throw new Error(String(res.status));
        }
      }),
    );
    return { sent: results.filter((r) => r.status === "fulfilled").length };
  });
