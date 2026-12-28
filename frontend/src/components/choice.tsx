import { Select } from "@open-earth-foundation/gds-react";
import type { ReactNode } from "react";

export type ChoiceOption<Value extends string = string> = { value: Value; label: ReactNode };

type Props<Value extends string> = {
  /** The field's name. With `hideLabel` it is only read by assistive technology. */
  label: ReactNode;
  hideLabel?: boolean;
  value: Value | "";
  onChange: (value: Value) => void;
  options: ChoiceOption<Value>[];
  /** Shown while nothing is chosen. Empty is not an option then: use an option with value "" when it is an answer. */
  placeholder?: ReactNode;
  /** An optional answer: lists the placeholder as an option too, so a chosen value can be cleared back to "". */
  clearable?: boolean;
  description?: ReactNode;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  /** For a field that appears already open, such as "Change source". */
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
};

/** A GDS Select with the shape of the native select it replaces: a string value, "" for nothing chosen. */
export function Choice<Value extends string = string>({ value, onChange, options, clearable, ...field }: Props<Value>) {
  const empty = options.some((option) => option.value === "");
  const listed = clearable && !empty ? [{ value: "" as const, label: field.placeholder }, ...options] : options;
  return (
    <Select<Value | "">
      {...field}
      value={value === "" && !empty ? null : value}
      onValueChange={(next) => onChange((next ?? "") as Value)}>
      {listed.map((option) => (
        <Select.Option<Value | ""> key={option.value} value={option.value}>{option.label}</Select.Option>
      ))}
    </Select>
  );
}
