"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { switchOrganization, viewActingOrganization, type ActingOrganization } from "@/lib/api";

// Sent on window after a switch: router.push() to the page already open keeps its client components
// mounted with the old organization's data, so a page that shows organization data reloads on it
export const ORGANIZATION_SWITCHED = "careerbridge:organization-switched";

// FR-UC14.11, mockup recruiter-postings (.orgsw): the organization the recruiter acts for, in the header
export default function OrganizationSwitcher({ token }: { token: string }) {
  const router = useRouter();
  const [state, setState] = useState<ActingOrganization | null>(null);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  // /styleguide may draw a second switcher beside the header's
  const listId = useId();

  useEffect(() => {
    viewActingOrganization(token).then(setState, () => setState(null));
  }, [token]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const closeOutside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  if (!state?.acting) {
    return null;
  }
  const acting = state.acting;

  async function choose(organizationId: number) {
    setOpen(false);
    if (organizationId === acting.organizationId) {
      return;
    }
    try {
      setState(await switchOrganization(token, organizationId));
      setFailed(false);
      window.dispatchEvent(new Event(ORGANIZATION_SWITCHED));
      // A page of the other organization would answer "not found": start again from the postings list
      router.push("/recruiter/postings");
      router.refresh();
    } catch {
      setFailed(true);
    }
  }

  const label = "flex h-[42px] w-full min-w-0 items-center gap-2 rounded-box border border-base-300 bg-base-100 px-2.5 text-sm font-semibold text-base-content";

  if (state.organizations.length < 2) {
    return (
      <span className={`${label} shrink`}>
        <span className="truncate">{acting.name}</span>
      </span>
    );
  }

  return (
    <div ref={root} className="relative min-w-0 shrink">
      <button
        ref={trigger}
        type="button"
        aria-label={`Acting for ${acting.name}. Switch organization`}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(!open)}
        className={label}
      >
        <span className="truncate">{acting.name}</span>
        <span className="text-muted" aria-hidden="true">
          ▾
        </span>
      </button>
      {failed && (
        <span role="alert" className="absolute left-0 top-full mt-1 rounded-box bg-error px-2 py-1 text-xs text-error-content">
          Could not switch. Try again.
        </span>
      )}
      {open && (
        <ul
          id={listId}
          role="menu"
          className="menu absolute right-0 top-full z-10 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-box md:left-0 md:right-auto border border-base-300 bg-base-100 p-2 text-base-content"
        >
          {state.organizations.map((organization) => {
            const current = organization.organizationId === acting.organizationId;
            return (
              <li key={organization.organizationId}>
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={current}
                  className={current ? "font-semibold" : undefined}
                  onClick={() => choose(organization.organizationId)}
                >
                  {organization.name}
                  {current && <span aria-hidden="true"> ✓</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
