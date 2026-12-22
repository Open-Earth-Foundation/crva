import type { BadgeKind } from "@open-earth-foundation/gds-react";
import type { ReactNode } from "react";

/** GDS fields always show their label. This names a field for assistive technology when the layout already labels it. */
export function FieldLabel({ children, accessible }: { children?: ReactNode; accessible: string }) {
  return (<>{children && <span aria-hidden="true">{children}</span>}<span className="sr-only">{accessible}</span></>);
}

const levelKinds: Record<string, BadgeKind> = {
  very_low: "good", low: "good", medium: "warning", high: "critical", very_high: "critical",
};

export const levelKind = (level: string | undefined): BadgeKind => levelKinds[level ?? ""] ?? "neutral";
