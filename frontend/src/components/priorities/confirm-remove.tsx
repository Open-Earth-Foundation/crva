import { Button } from "@open-earth-foundation/gds-react";
import { Dialog } from "@/components/dialog";
import { useTranslation } from "react-i18next";

/** Removing a risk or a factor also deletes its answers and ratings in the service, so it is asked first. */
export function ConfirmRemove({ title, message, onConfirm, onClose }: {
  title: string; message: string; onConfirm: () => void; onClose: () => void;
}) {
  const { t } = useTranslation("priorities");
  return (
    <Dialog title={title} onClose={onClose}>
      <p>{message}</p>
      <div className="actions">
        <Button variant="secondary" onClick={onClose}>{t("cancel")}</Button>
        <Button variant="destructive" onClick={() => { onConfirm(); onClose(); }}>{t("remove-2")}</Button>
      </div>
    </Dialog>
  );
}
