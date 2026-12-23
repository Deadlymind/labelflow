"use client";
import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import { rtl } from "@/i18n";
import "./controls.css";

type Props = {
  /** What the button shows. */
  button: ReactNode;
  /** Its name, when it only shows a sign. */
  name?: string;
  className?: string;
  disabled?: boolean;
  /** Which edge of the button the sheet lines up with. */
  side?: "start" | "end";
  children: ReactNode;
};

/** A button that opens a small sheet. A click on anything marked `data-close` closes it again. */
export function Menu({ button, name, className = "", disabled, side = "start", children }: Props) {
  const id = useId();
  const opener = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  // A table can have eighty of these, so the sheet is empty until somebody opens it.
  const [open, setOpen] = useState(false);

  // Below the button when there is room, above it when there is not, and never outside the window.
  const place = useCallback(() => {
    const box = opener.current?.getBoundingClientRect();
    const menu = sheet.current;
    if (!box || !menu) return;
    const { offsetWidth: width, offsetHeight: height } = menu;
    const below = box.bottom + 6 + height <= window.innerHeight - 8 || box.top < height + 14;
    const left = (side === "end") === rtl() ? box.left : box.right - width;
    menu.style.top = `${Math.min(window.innerHeight - height - 8, Math.max(8, below ? box.bottom + 6 : box.top - 6 - height))}px`;
    menu.style.left = `${Math.min(Math.max(8, left), window.innerWidth - width - 8)}px`;
    menu.style.visibility = "";
  }, [side]);
  // A phone that is turned, a keyboard that comes up or a page that is scrolled takes the button along, and the sheet stays with it.
  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, { capture: true, passive: true });
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, { capture: true });
    };
  }, [open, place]);
  return (
    <>
      <button ref={opener} type="button" className={className} popoverTarget={id} aria-label={name} title={name} disabled={disabled}>
        {button}
      </button>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the click comes from the buttons inside, which work with the keyboard */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: it only listens to the buttons inside */}
      <div
        ref={sheet}
        id={id}
        popover="auto"
        className="menu"
        onBeforeToggle={(event) => {
          if (event.newState !== "open") return;
          // It has no size before it is open, so it stays unseen until it has found its place.
          event.currentTarget.style.visibility = "hidden";
          setOpen(true);
        }}
        onToggle={(event) => {
          if (event.newState !== "open") {
            setOpen(false);
            return;
          }
          place();
          requestAnimationFrame(place);
        }}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("[data-close]")) sheet.current?.hidePopover();
        }}
      >
        {open && children}
      </div>
    </>
  );
}

export function MenuItem({ icon, children, onClick, disabled, on }: { icon?: ReactNode; children: ReactNode; onClick: () => void; disabled?: boolean; /** For things that are either on or off. */ on?: boolean }) {
  return (
    <button type="button" className="menu-item" data-close="" onClick={onClick} disabled={disabled} aria-pressed={on}>
      <span className="menu-icon" aria-hidden="true">
        {icon}
      </span>
      {children}
    </button>
  );
}
