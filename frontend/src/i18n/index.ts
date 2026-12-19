import i18next from "i18next";
import { initReactI18next } from "react-i18next";

import common from "./locales/en/common.json";

/** English only for now; other languages are added as keys are translated. */
export const i18n = i18next.createInstance();
void i18n.use(initReactI18next).init({
  lng: "en",
  fallbackLng: "en",
  ns: ["common"],
  defaultNS: "common",
  resources: { en: { common } },
  interpolation: { escapeValue: false },
});
