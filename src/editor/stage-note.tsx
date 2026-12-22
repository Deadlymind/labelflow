"use client";

type Props = {
  /** The table holds rows at all. */
  rows: boolean;
  /** Some of them are listed. */
  listed: boolean;
  /** The label in front is not printed. */
  off: boolean;
  /** There is nothing on the label yet. */
  blank: boolean;
  onAddRow: () => void;
  onClearFilters: () => void;
  onSwitchOn: () => void;
};

/** Says over the label why there is nothing to see, and what to do about it. */
export function StageNote({ rows, listed, off, blank, onAddRow, onClearFilters, onSwitchOn }: Props) {
  if (!rows)
    return (
      <div className="stage-note">
        <p>The sheet is empty.</p>
        <button type="button" className="btn small" onClick={onAddRow}>
          Add a row
        </button>
      </div>
    );
  if (!listed)
    return (
      <div className="stage-note">
        <p>No matching records. Clear the filter to print.</p>
        <button type="button" className="btn small" onClick={onClearFilters}>
          Clear filters
        </button>
      </div>
    );
  if (blank)
    return (
      <div className="stage-note" data-middle="">
        <p>This label is still empty. Put a text, a code or a picture on it.</p>
      </div>
    );
  if (!off) return null;
  return (
    <div className="stage-note">
      <p>This row is switched off, so it is not printed.</p>
      <button type="button" className="btn small" onClick={onSwitchOn}>
        Print it again
      </button>
    </div>
  );
}
