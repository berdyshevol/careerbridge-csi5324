"use client";

import { useEffect, useRef, type ReactNode } from "react";

// The frame of a dialog drawn in the page: focus moves into it when it opens, and Escape cancels unless a
// request is under way
export default function DialogShell({
  titleId,
  busy,
  onCancel,
  children,
}: {
  titleId: string;
  busy: boolean;
  onCancel: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !busy) {
          onCancel();
        }
      }}
      className="max-w-md rounded-2xl border border-base-300 bg-base-100 p-5 shadow-md outline-none"
    >
      {children}
    </div>
  );
}
