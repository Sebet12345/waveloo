import { supabase } from "@/integrations/supabase/client"; // ggf. Pfad anpassen
import { sendPush } from "./push.functions";

export type PushStatus = "unsupported" | "ios-install" | "denied" | "default" | "granted" | "subscribed";

const supported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export async function registerServiceWorker() {
  if (!supported()) return null;
  await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
}

export async function getPushStatus(): Promise<PushStatus> {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  if (ios && !window.matchMedia("(display-mode: standalone)").matches) return "ios-install";
  if (!supported()) return "unsupported";
  if (Notification.permission !== "granted") return Notification.permission;
  const reg = await registerServiceWorker();
  return (await reg?.pushManager.getSubscription()) ? "subscribed" : "granted";
}

function toBytes(base64url: string) {
  const b64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
}

export async function subscribeToPush(userId: string) {
  if (!supported()) throw new Error("Push wird auf diesem Gerät nicht unterstützt.");
  // muss direkt aus dem Klick heraus passieren (iOS)
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Erlaubnis nicht erteilt.");
  const key = import.meta.env["VITE_VAPID_PUBLIC_KEY"] as string | undefined;
  if (!key) throw new Error("VITE_VAPID_PUBLIC_KEY fehlt.");
  const reg = (await registerServiceWorker())!;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) }));
  const { endpoint, keys } = sub.toJSON();
  // "as any", bis die Supabase-Typen neu generiert sind
  const { error } = await (supabase as any).from("push_subscriptions").insert({ user_id: userId, endpoint, keys });
  if (error) throw new Error(error.message);
}

/** Vor supabase.auth.signOut() aufrufen */
export async function unsubscribeFromPush() {
  if (!supported()) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await (supabase as any).from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}

/** Blockiert nie den Anruf/die Nachricht; Fehler landen nur in der Konsole */
export async function notifyPush(kind: "call" | "dm", id: string) {
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    await sendPush({ data: { kind, id, accessToken: data.session.access_token } });
  } catch (e) {
    console.warn("Push fehlgeschlagen", e);
  }
}
