import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import { setTranslator } from "@domain/text";

import common from "./locales/en/common.json";
import domain from "./locales/en/domain.json";

const en = { common, domain };

/** English only for now; other languages are added as keys are translated. */
export const i18n = i18next.createInstance();
void i18n.use(initReactI18next).init({
  lng: "en",
  fallbackLng: "en",
  ns: Object.keys(en),
  defaultNS: "common",
  resources: { en },
  interpolation: { escapeValue: false },
});
setTranslator((key, values) => i18n.t(key, { ns: "domain", ...values }));
