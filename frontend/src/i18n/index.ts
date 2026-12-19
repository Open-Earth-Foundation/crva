import i18next from "i18next";
import { initReactI18next } from "react-i18next";

import common from "./locales/en/common.json";
import hub from "./locales/en/hub.json";
import assessment from "./locales/en/assessment.json";
import clima from "./locales/en/clima.json";
import sources from "./locales/en/sources.json";
import context from "./locales/en/context.json";
import climate from "./locales/en/climate.json";
import districts from "./locales/en/districts.json";
import priorities from "./locales/en/priorities.json";
import results from "./locales/en/results.json";
import report from "./locales/en/report.json";

const en = { common, hub, assessment, clima, sources, context, climate, districts, priorities, results, report };

export const i18n = i18next.createInstance();
void i18n.use(initReactI18next).init({
  lng: "en",
  fallbackLng: "en",
  ns: Object.keys(en),
  defaultNS: "common",
  resources: { en },
  interpolation: { escapeValue: false },
});
