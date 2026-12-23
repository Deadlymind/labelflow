"use client";
import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { DesignNote } from "@/design/DesignSwitch";
import { clearShelves, type Inventory, isEmpty, lookThrough } from "@/editor/kept";
import { forgetHandover } from "@/handover";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { useLocale } from "@/use-locale";
import { Stickers } from "./stickers";
import "./pages.css";
import "./privacy.css";

export function Privacy() {
  return (
    <div className="page privacy">
      <Stickers text="Privacy" className="small" />
      <p className="privacy-lead">Your tables, pictures and labels never leave this device.</p>
      <Shelves />
      <div className="privacy-words">
        <section>
          <h2>Files stay on your device</h2>
          <p>LabelFlow reads your files, draws the labels and writes the PDF inside this browser. Nothing you open is uploaded, and there is no account, no tracking and no advertising.</p>
          <p>As with every website, the server that delivers these pages sees which internet address asks for them. It does not learn what you do here.</p>
          <DesignNote />
        </section>
        <section>
          <h2>Downloads</h2>
          <p>A PDF or a saved work file contains what your table contains. Look through it for personal information before you pass it on.</p>
          <p>If you send a PDF on to another Loadout app, it goes there inside this browser, without an upload.</p>
        </section>
      </div>
    </div>
  );
}

/** A packing list of what lies in the storage of this browser right now. */
function Shelves() {
  useLocale();
  const [found, setFound] = useState<Inventory | "refused" | undefined>();
  const look = useCallback(async () => setFound(await lookThrough().catch(() => "refused" as const)), []);
  useEffect(() => {
    void look();
    // The editor may be open in another tab and save there.
    const back = () => {
      if (document.visibilityState === "visible") void look();
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [look]);

  const clear = async () => {
    try {
      const putBack = await clearShelves();
      forgetHandover();
      toast.success(t("The saved work is gone from this browser."), {
        id: "cleared",
        duration: 20_000,
        action: { label: t("Undo"), onClick: () => void putBack().then(look, () => toast.error(t("It could not be put back. The storage of this browser may be full."), { id: "cleared" })) },
      });
    } catch {
      toast.error(t("This browser did not allow it. Clear the data of this site in the settings of your browser instead."), { id: "cleared" });
    }
    await look();
  };

  const held = typeof found === "object" ? found : undefined;
  const nothing = held !== undefined && isEmpty(held);
  const title = (one: NonNullable<Inventory["work"]>) => <bdi data-user-content="">{plural(one.rows, "“{name}” with {count} row", "“{name}” with {count} rows", { name: one.name })}</bdi>;
  const work = (one: Inventory["work"]) => (one ? title(one) : t("none"));
  const list = (names: readonly string[]) => (names.length ? <bdi data-user-content="">{names.join(", ")}</bdi> : t("none"));
  return (
    <section className="packing" aria-labelledby="packing-title">
      <h2 id="packing-title">What this browser keeps for you</h2>
      <p>The editor saves as you work, so that closing the tab loses nothing. This is what lies here right now.</p>
      {found === "refused" ? (
        <p className="packing-note">This browser keeps nothing for websites, so there is nothing to clear. Private windows often work like that.</p>
      ) : (
        <dl aria-busy={!held}>
          <div>
            <dt>Work in progress</dt>
            <dd translate="no">{held ? work(held.work) : "…"}</dd>
          </div>
          {held?.other && (
            <div>
              <dt>Work from another tab</dt>
              <dd translate="no">{work(held.other)}</dd>
            </div>
          )}
          {held && held.earlier.length > 0 && (
            <div>
              <dt>Earlier work</dt>
              <dd translate="no">
                {held.earlier.map((one, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: two pieces of work may have the same name
                  <p key={index}>{title(one)}</p>
                ))}
              </dd>
            </div>
          )}
          <div>
            <dt>Saved designs</dt>
            <dd translate="no">{held ? list(held.designs) : "…"}</dd>
          </div>
          <div>
            <dt>Your own sheets</dt>
            <dd translate="no">{held ? list(held.stocks) : "…"}</dd>
          </div>
          <div>
            <dt>Printer corrections</dt>
            <dd translate="no">{held ? (held.papers ? plural(held.papers, "for {count} size of paper", "for {count} sizes of paper") : t("none")) : "…"}</dd>
          </div>
          <div>
            <dt>Language and theme</dt>
            <dd>as you chose them</dd>
          </div>
        </dl>
      )}
      <div className="packing-foot">
        {held && !nothing && (
          <button type="button" className="btn" onClick={() => void clear()}>
            <Trash2 size={20} aria-hidden="true" />
            <span>Clear saved work</span>
          </button>
        )}
        <p role="status">{nothing ? "No work is saved here at the moment." : "Language and theme stay until you clear the data of this site in your browser."}</p>
      </div>
    </section>
  );
}
