import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Crva } from "@/lib/crva/client";
import { Dialog } from "./dialog";
import styles from "./crva-hub.module.css";

export function MethodDialog({
  onClose,
  onStart,
  pending,
  failed,
}: {
  onClose: () => void;
  onStart: (mode: Crva["mode"]) => void;
  pending: boolean;
  failed: boolean;
}) {
  const { t } = useTranslation();
  const [method, setMethod] = useState<Crva["mode"]>("clima");
  const [consent, setConsent] = useState(false);
  const [details, setDetails] = useState(false);
  const commitments = (
    <ul>
      {[0, 1, 2, 3].map((i) => (
        <li key={i}>{t(`commitments.${i}`)}</li>
      ))}
    </ul>
  );

  if (details)
    return (
      <Dialog title={t("handling")} onClose={() => setDetails(false)}>
        {commitments}
        <p>{t("demo-data")}</p>
        <div className="actions">
          <button className="primary" onClick={() => setDetails(false)}>
            ← Back
          </button>
        </div>
      </Dialog>
    );
  return (
    <Dialog title={t("method-title")} wide onClose={onClose}>
      <p className="muted">{t("method-intro")}</p>
      <div className="form-grid" role="radiogroup" aria-label={t("way-of-working")}>
        {(["clima", "manual"] as const).map((mode) => (
          <label key={mode} className={styles.mode} data-selected={method === mode}>
            <strong>
              <input
                type="radio"
                name="method"
                value={mode}
                checked={method === mode}
                onChange={() => {
                  setMethod(mode);
                  setConsent(false);
                }}
                disabled={pending}
              />
              {t(`choice-${mode}`)}
            </strong>
            {mode === "clima" && <span className="tag">{t("recommended")}</span>}
            <ul>
              {Array.from({ length: mode === "clima" ? 5 : 4 }, (_, i) => (
                <li key={i}>
                  {mode === "clima" ? "✓ " : "– "}
                  {t(`benefits-${mode}.${i}`)}
                </li>
              ))}
            </ul>
            <p>{t(`note-${mode}`)}</p>
          </label>
        ))}
      </div>
      <section className={styles.commitments}>
        <strong>{t("commitments-title")}</strong>
        {commitments}
        <button className="link" onClick={() => setDetails(true)}>
          {t("handling")} →
        </button>
      </section>
      {method === "clima" && (
        <label className={styles.consent}>
          <input
            type="checkbox"
            checked={consent}
            onChange={(event) => setConsent(event.target.checked)}
            disabled={pending}
          />
          {t("consent")}
        </label>
      )}
      {failed && (
        <p role="alert" className="notice">
          {t("create-error")}
        </p>
      )}
      <div className="actions">
        <button className="secondary" disabled={pending} onClick={onClose}>
          {t("cancel")}
        </button>
        <button
          className="primary"
          disabled={pending || (method === "clima" && !consent)}
          onClick={() => onStart(method)}
        >
          {pending ? t("starting") : t(`start-${method}`)} →
        </button>
      </div>
    </Dialog>
  );
}
