import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Crva } from "@/api/client";
import { Dialog } from "./dialog";
import styles from "./crva-hub.module.css";

export function MethodDialog({ onClose, onStart, pending, failed }: {
  onClose: () => void;
  onStart: (mode: Crva["mode"]) => void;
  pending: boolean; failed: boolean;
}) {
  const { t } = useTranslation();
  const [method, setMethod] = useState<Crva["mode"] | null>(null);
  const [details, setDetails] = useState(false);
  const list = (key: string, prefix = "") => (
    <ul>{(t(key, { returnObjects: true }) as string[]).map(line => <li key={line}>{prefix}{line}</li>)}</ul>
  );

  if (details)
    return (
      <Dialog title={t("handling")} onClose={() => setDetails(false)}>
        {list("commitments")}
        <p>{t("demo-data")}</p>
        <div className="actions"><button className="primary" onClick={() => setDetails(false)}>{t("back")}</button></div>
      </Dialog>
    );
  return (
    <Dialog title={t("method-title")} wide onClose={onClose}>
      <p className="muted">{t("method-intro")}</p>
      <div className="form-grid" role="radiogroup" aria-label={t("way-of-working")}>
        {(["clima", "manual"] as const).map((mode) => (
          <label key={mode} className={styles.mode} data-selected={method === mode}>
            <strong>
              <input type="radio" name="method" value={mode} checked={method === mode} onChange={() => setMethod(mode)} disabled={pending}
              />
              {t(`choice-${mode}`)}
            </strong>
            <div className={styles.optionDetails}>
              {mode === "clima" && (
                <><span className="tag">{t("recommended")}</span><span className={styles.consent}>{t("consent")}</span></>
              )}
            </div>
            {list(`benefits-${mode}`, mode === "clima" ? "✓ " : "– ")}
            <p>{t(`note-${mode}`)}</p>
          </label>
        ))}
      </div>
      <section className={styles.commitments}>
        <strong>{t("commitments-title")}</strong>
        {list("commitments")}
        <button className="link" onClick={() => setDetails(true)}>
          {t("handling")} →
        </button>
      </section>
      {failed && (<p role="alert" className="notice">{t("create-error")}</p>)}
      <div className={`actions ${styles.methodActions}`}>
        <button className="secondary" disabled={pending} onClick={onClose}>{t("cancel")}</button>
        <button className="primary" disabled={pending || !method} onClick={() => method && onStart(method)}>
          {pending ? t("starting") : t("continue")} →
        </button>
      </div>
    </Dialog>
  );
}
