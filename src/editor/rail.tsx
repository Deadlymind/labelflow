"use client";
import { type Tool, tools } from "./parts";
import type { Load } from "./carry";

/** What can be put on a label. A click puts it in the middle, pulling it puts it where it is let go. */
export function Rail({ onAdd, carry }: { onAdd: (tool: Tool) => void; carry: (load: Load) => (event: React.PointerEvent<HTMLElement>) => void }) {
  return (
    <fieldset className="rail">
      <legend className="unseen">Put on the label</legend>
      {(Object.keys(tools) as Tool[]).map((tool) => {
        const { name, icon: Icon } = tools[tool];
        return (
          <button key={tool} type="button" onPointerDown={carry({ tool, name })} onClick={() => onAdd(tool)}>
            <Icon size={24} strokeWidth={1.9} aria-hidden="true" />
            <span>{name}</span>
          </button>
        );
      })}
    </fieldset>
  );
}
