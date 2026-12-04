"use client";

import { createContext, useContext, useTransition, type ComponentProps } from "react";

const PendingContext = createContext(false);
export const useActionFormPending = () => useContext(PendingContext);

/**
 * Formular, das eine Server-Aktion aufruft, ohne die Eingaben danach
 * zurückzusetzen. (Ein normales <form action={…}> leert in React 19 alle
 * Felder, auch wenn die Aktion einen Fehler meldet. Dann müsste man alles neu tippen.)
 */
export function ActionForm({
  action,
  ...props
}: Omit<ComponentProps<"form">, "action" | "onSubmit"> & { action: (data: FormData) => void }) {
  const [pending, start] = useTransition();
  return (
    <PendingContext value={pending}>
      <form
        {...props}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
          start(() => action(data));
        }}
      />
    </PendingContext>
  );
}
