import { isOutsideAddress, type Opens, type Ref } from "@wxbase/contracts";
import { cx } from "@wxbase/ui";
import { createContext, type MouseEvent, type ReactNode, use } from "react";
import { opensRef } from "./opens";

/**
 * Step 2.20, planning's change C4: who opens a page outside the app. A browser opens it in a new tab. In a desktop window the
 * program around the page decides, so the app may give its own way here, and the link goes there.
 */
export const OutsideDoor = createContext<((address: string) => void) | null>(null);

/** What a press on a link out does: the app's own way when it gave one, and the browser's when it did not. */
export function useOutside(address: string): { onClick: ((e: MouseEvent) => void) | undefined; says: string } {
  const door = use(OutsideDoor);
  return {
    onClick: door
      ? (e) => {
          e.preventDefault();
          door(address);
        }
      : undefined,
    says: door ? "opens outside this app" : "opens in a new tab",
  };
}

/** The site an address leads to, as a person knows it: github.com. */
export const siteOf = (address: string): string => new URL(address).hostname.replace(/^www\./, "");

/** The site a row leads to, with the mark that says it leaves the app, so a person knows before the press. Row S5. */
export const LeadsOut = ({ address, className }: { address: string; className?: string }) => (
  <span data-leads-out="" className={cx("text-xs whitespace-nowrap text-text-2", className)}>
    {siteOf(address)} <span aria-hidden="true">↗</span>
  </span>
);

const NOTHING = () => undefined;

/**
 * What a row is pressed on: its record, which opens as a float, or a page outside, in a new tab. The address is checked again as it is
 * drawn, so one that is not https is never a link. Rows S5 and A5.
 */
export function RowOpens({ opens, says, onOpen, className, children }: { opens: Opens; /** What the row says, for a screen reader. Left out, a button is read by its own words. */ says?: string | undefined; onOpen: (r: Ref, from: DOMRect) => void; className: string; children: ReactNode }) {
  const address = "address" in opens ? opens.address : "";
  const out = useOutside(address);
  if (!("address" in opens))
    return (
      <button type="button" data-row="" ref={opensRef(opens)} onClick={(e) => onOpen(opens, e.currentTarget.getBoundingClientRect())} aria-label={says === undefined ? undefined : `${says}. Opens ${opens.label}.`} className={cx("wx-btn text-left", className)}>
        {children}
      </button>
    );
  if (!isOutsideAddress(address)) return <span className={className}>{children}</span>;
  return (
    <a href={address} target="_blank" rel="noopener noreferrer" data-row="" data-outside="" onClick={out.onClick ?? NOTHING} aria-label={`${says === undefined ? "" : `${says}. `}Leads to ${siteOf(address)}, and ${out.says}.`} className={cx("wx-btn text-left text-inherit no-underline", className)}>
      {children}
    </a>
  );
}

/** A row's name, and its second line when it has one, to tell it from another of the same name. */
export const RowName = ({ label, line, className }: { label: string; line?: string | undefined; className?: string }) => (
  <span className={className}>
    {label}
    {line ? <span className="block text-xs text-text-2">{line}</span> : null}
  </span>
);
/** What stands after a row's value: where it leads, for one that leads out. */
export const RowLeads = ({ opens }: { opens: Opens }) => ("address" in opens && isOutsideAddress(opens.address) ? <LeadsOut address={opens.address} className="ml-2" /> : null);

/** A row's own key: two rows of one name, or two that open one thing, are told apart by the app's id. */
export const rowKey = (r: { id?: string | undefined; label: string; opens: Opens }): string => r.id ?? `${r.label}${"address" in r.opens ? r.opens.address : `${r.opens.app}/${r.opens.type}/${r.opens.id}`}`;
/** The record a row opens, or null for one that leads out. */
export const recordOpened = (o: Opens): Ref | null => ("address" in o ? null : o);
