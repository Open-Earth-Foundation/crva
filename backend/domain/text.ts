import type english from "../../frontend/src/i18n/locales/en/domain.json";

type Translate = (key: keyof typeof english, values?: Record<string, string | number>) => string;

let translate: Translate = (key) => key;

/** The app passes its translator in, so these rules do not depend on an i18n library. */
export function setTranslator(next: Translate) {
  translate = next;
}

/** Read a text when it is shown, never at import time, so it follows the language. */
export const text: Translate = (key, values) => translate(key, values);
