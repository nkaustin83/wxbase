// Step 1.45, row S14: the mount's error boundaries. Nate's note on wx-lift, kept in docs/build/mount-shape.md: "The
// mount owns the error boundaries." Around the stage, the pane, each float, the dock, and each surface an app gives. A
// region that throws while it draws says so in its own place, with Try again and the way back, and the rest of the page
// keeps working. The error goes to the console only: nothing leaves the device, row S10.
import { Button } from "@wxbase/ui";
import { Component, createContext, type ErrorInfo, Fragment, type ReactNode, use } from "react";

/** The regions the mount guards. */
export type Region = "stage" | "pane" | "float" | "dock" | "surface";
export const regions: readonly Region[] = ["stage", "pane", "float", "dock", "surface"];

/** Where the way back goes, and what its button says, like Back to the Brief. */
export type WayBack = { label: string; go: () => void };

/** What a region that stopped says, in one place. */
export const STOPPED_WORDS = { says: "This part stopped working.", again: "Try again" } as const;

type StoppedProps = {
  region: Region;
  back: WayBack;
  /** For a check only: drawn first inside the region, like a part that throws. Row S14's checks plant one. */
  plant?: ReactNode;
  children: ReactNode;
};
type StoppedState = { failed: boolean; draws: number };

/**
 * One region's boundary. Try again draws the region fresh, as a new part, so nothing it held while it failed comes back.
 * The way back does what it says, then draws fresh too, for a region that stays on the screen, like the dock.
 */
export class Stopped extends Component<StoppedProps, StoppedState> {
  override state: StoppedState = { failed: false, draws: 0 };

  static getDerivedStateFromError(): Partial<StoppedState> {
    return { failed: true };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(`[wx] The ${this.props.region} stopped working.`, error, info.componentStack);
  }

  private fresh = () => this.setState((s) => ({ failed: false, draws: s.draws + 1 }));

  private goBack = () => {
    this.props.back.go();
    this.fresh();
  };

  override render() {
    const { region, back, plant, children } = this.props;
    if (!this.state.failed) {
      return (
        <Fragment key={this.state.draws}>
          {plant}
          {children}
        </Fragment>
      );
    }
    return (
      <div role="alert" data-stopped={region} className="grid content-start gap-2 p-3 text-sm">
        <p className="m-0">{STOPPED_WORDS.says}</p>
        <div className="flex flex-wrap gap-2">
          <Button data-stopped-again="" onClick={this.fresh}>
            {STOPPED_WORDS.again}
          </Button>
          <Button tone="quiet" data-stopped-back="" onClick={this.goBack}>
            {back.label}
          </Button>
        </div>
      </div>
    );
  }
}

/** What a float's boundary needs from the mount: the way back's words, and, for a check, what to plant. */
export type Guards = { back: string; plant?: ((region: Region) => ReactNode) | undefined };
export const GuardsContext = createContext<Guards | null>(null);

/**
 * Each float's boundary. Its way back closes the float, back to the place. Outside a mount, a float draws as it did,
 * with no boundary.
 */
export function FloatGuard({ close, children }: { close: () => void; children: ReactNode }) {
  const g = use(GuardsContext);
  if (!g) return children;
  return (
    <Stopped region="float" back={{ label: g.back, go: close }} plant={g.plant ? g.plant("float") : null}>
      {children}
    </Stopped>
  );
}
