import { useEffect, useState } from "react";
import { getPushStatus, subscribeToPush, type PushStatus } from "./push";

const LABEL: Record<PushStatus, string> = {
  subscribed: "Aktiviert",
  granted: "Erlaubnis erteilt, Gerät noch nicht verbunden",
  default: "Noch nicht aktiviert",
  denied: "Blockiert. Erlaube Mitteilungen in den Geräteeinstellungen.",
  unsupported: "Nicht unterstützt",
  "ios-install": "Auf dem iPhone: in Safari auf Teilen → Zum Home-Bildschirm, dann Wavelo von dort öffnen.",
};

export function PushButton({ userId }: { userId: string }) {
  const [status, setStatus] = useState<PushStatus>("default");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getPushStatus().then(setStatus).catch((e) => setError(e.message));
  }, []);

  async function enable() {
    setBusy(true);
    setError("");
    try {
      await subscribeToPush(userId);
      setStatus("subscribed");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Aktivierung fehlgeschlagen");
    } finally {
      setBusy(false);
    }
  }

  const blocked = status === "unsupported" || status === "ios-install" || status === "denied";
  return (
    <div className="stack">
      <button type="button" className="primary" onClick={enable} disabled={busy || blocked}>
        {busy ? "Wird aktiviert…" : "Push-Benachrichtigungen auf diesem Gerät aktivieren"}
      </button>
      <small role="status">Status: {LABEL[status]}</small>
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
