import { Alert, Badge, Button, Radio, RadioGroup } from "@open-earth-foundation/gds-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Crva } from "@/api/client";
import { Dialog } from "./dialog";
import { FieldLabel } from "@/components/gds-helpers";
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
        <div className="actions"><Button variant="primary" onClick={() => setDetails(false)}>{t("back")}</Button></div>
      </Dialog>
    );
  return (
    <Dialog title={t("method-title")} wide onClose={onClose}>
      <p className="muted">{t("method-intro")}</p>
      <RadioGroup className="form-grid" label={<FieldLabel accessible={t("way-of-working")} />} aria-label={t("way-of-working")}
        value={method ?? ""} onValueChange={(value) => setMethod(value as Crva["mode"])} disabled={pending}>
        {(["clima", "manual"] as const).map((mode) => (
          <Radio key={mode} value={mode} className={styles.mode}>
            <div className={styles.option}>
              <strong>{t(`choice-${mode}`)}</strong>
              <div className={styles.optionDetails}>
                {mode === "clima" && (
                  <><Badge>{t("recommended")}</Badge><span className={styles.consent}>{t("consent")}</span></>
                )}
              </div>
              {list(`benefits-${mode}`, mode === "clima" ? "✓ " : "– ")}
              <p>{t(`note-${mode}`)}</p>
            </div>
          </Radio>
        ))}
      </RadioGroup>
      <section className={styles.commitments}>
        <strong>{t("commitments-title")}</strong>
        {list("commitments")}
        <Button variant="tertiary" size="sm" onClick={() => setDetails(true)}>
          {t("handling")} →
        </Button>
      </section>
      {failed && (<Alert kind="critical" title={t("create-error")} />)}
      <div className={`actions ${styles.methodActions}`}>
        <Button variant="secondary" disabled={pending} onClick={onClose}>{t("cancel")}</Button>
        <Button variant="primary" disabled={pending || !method} onClick={() => method && onStart(method)}>
          {pending ? t("starting") : t("continue")} →
        </Button>
      </div>
    </Dialog>
  );
}
