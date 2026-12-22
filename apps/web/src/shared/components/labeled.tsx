import * as React from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "@ui/ui/field";

/** A label, one control and its error/help text. `error` comes from the server's field errors. */
export function Labeled({ label, htmlFor, error, hint, children }: { label: React.ReactNode; htmlFor?: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={htmlFor}>{label}</FieldLabel>
      {children}
      {hint && !error && <FieldDescription>{hint}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}
