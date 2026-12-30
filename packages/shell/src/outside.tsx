import { isOutsideAddress, isOwnPage, type Opens, opensRecord, type Ref } from "@wxbase/contracts";
import { cx } from "@wxbase/ui";
import { createContext, type MouseEvent, type ReactNode, use } from "react";
import { opensKey, opensRef } from "./opens";
import { Sentences } from "./sentences";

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

/**
 * Step 2.44: the mark on a row that opens one of the app's own pages from before WX. The person stays in the app and in this tab, so it is
 * not the mark of a way out. It stands well clear of the value: "Closed older page" close together reads as one thing.
 */
export const OwnPageMark = ({ className }: { className?: string }) => (
  <span data-own-page-mark="" className={cx("text-xs whitespace-nowrap text-text-2", className)}>
    older page <span aria-hidden="true">→</span>
  </span>
);

const NOTHING = () => undefined;

/** What a row says may be a whole sentence with its full stop, and then it needs no second one. */
const ended = (says: string) => (/[.!?]$/.test(says) ? says : `${says}.`);

/**
 * What a row is pressed on: its record, which opens as a float, a page outside, in a new tab, or one of the app's own pages from before WX,
 * in this tab. An address is checked again as it is drawn, so one that breaks its rule is never a link. Rows S5 and A5.
 *
 * `says` is what the row says, for a screen reader. A link's own name takes the place of the words in it, so it always carries them. Step
 * 2.44: it was left out in a long list, and every row that led outside was read as the same one. `plain`: a button is read by its words.
 */
export function RowOpens({ opens, says, plain, onOpen, className, children }: { opens: Opens; says: string; plain?: boolean; onOpen: (r: Ref, from: DOMRect) => void; className?: string; children: ReactNode }) {
  const address = "address" in opens ? opens.address : "";
  const out = useOutside(address);
  const row = cx("wx-btn text-left", className);
  if (opensRecord(opens))
    return (
      <button type="button" data-row="" ref={opensRef(opens)} onClick={(e) => onOpen(opens, e.currentTarget.getBoundingClientRect())} aria-label={plain ? undefined : `${ended(says)} Opens ${opens.label}.`} className={row}>
        {children}
      </button>
    );
  const link = cx(row, "text-inherit no-underline");
  if ("page" in opens)
    return isOwnPage(opens.page) ? (
      <a href={opens.page} data-row="" data-own-page="" aria-label={`${ended(says)} Opens an older page, in this tab.`} className={link}>
        {children}
      </a>
    ) : (
      <span className={className}>{children}</span>
    );
  if (!isOutsideAddress(address)) return <span className={className}>{children}</span>;
  return (
    <a href={address} target="_blank" rel="noopener noreferrer" data-row="" data-outside="" onClick={out.onClick ?? NOTHING} aria-label={`${ended(says)} Leads to ${siteOf(address)}, and ${out.says}.`} className={link}>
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
/**
 * A row's value, and at the row's end where it leads: the site, for one that leads out, or the mark of the app's own older page. Step 2.47:
 * the mark stood right after the value, so in a list no two were in line, and "B 12. In" with "older page" read as one phrase.
 */
export function RowValue({ words, opens, className, ...rest }: { words: string; opens: Opens; className?: string } & Record<`data-${string}`, string>) {
  const end = "ml-auto shrink-0";
  const leads = "address" in opens ? isOutsideAddress(opens.address) && <LeadsOut address={opens.address} className={end} /> : "page" in opens && isOwnPage(opens.page) && <OwnPageMark className={end} />;
  if (!leads)
    return (
      <span {...rest} className={cx("wrap-anywhere", className)}>
        <Sentences words={words} />
      </span>
    );
  return (
    <span {...rest} className={cx("flex items-baseline gap-4 wrap-anywhere", className)}>
      <span className="min-w-0">
        <Sentences words={words} />
      </span>
      {leads}
    </span>
  );
}

/** A row's own key: two rows of one name, or two that open one thing, are told apart by the app's id. */
export const rowKey = (r: { id?: string | undefined; label: string; opens: Opens }): string => r.id ?? `${r.label}${opensKey(r.opens)}`;
/** The record a row opens, or null for one that opens a page. */
export const recordOpened = (o: Opens): Ref | null => (opensRecord(o) ? o : null);
