"use client";

import type { ComponentProps } from "react";
import { Button } from "@/components/ui";

/** Absende-Button, der vor dem Ausführen nachfragt (z. B. beim Löschen). */
export function ConfirmButton({
  confirm: question,
  ...props
}: ComponentProps<typeof Button> & { confirm: string }) {
  return (
    <Button
      type="submit"
      {...props}
      onClick={(e) => {
        if (!window.confirm(question)) e.preventDefault();
      }}
    />
  );
}
