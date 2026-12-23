import { TextField } from "@open-earth-foundation/gds-react";
import { useState, type ComponentProps } from "react";

type Value = string | number;
type Props = Omit<ComponentProps<typeof TextField>, "value" | "onChange" | "onValueChange"> & {
  value: Value;
  /** Turns the typed text into the value to save. */
  parse: (text: string) => Value;
  /** Turns a saved value into the text to show. */
  format?: (value: Value) => Value;
  onValueChange: (value: Value) => void;
};

/** The number in the text, or the text itself when it isn't a number (yet). */
export function parseNumber(text: string): Value {
  return text.trim() && Number.isFinite(Number(text)) ? Number(text) : text;
}

/** Saves a converted value but keeps the text as typed, so "12." can become "12.5". */
export function NumberField({ value, parse, format = (saved) => saved, onValueChange, ...props }: Props) {
  const [typed, setTyped] = useState<{ text: string; value: Value }>();
  return (
    <TextField {...props} value={typed && typed.value === value ? typed.text : String(format(value))}
      onChange={(event) => {
        const text = event.target.value, next = parse(text);
        setTyped({ text, value: next });
        onValueChange(next);
      }} />
  );
}
