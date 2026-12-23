![A roll of jam labels in LabelFlow: every label carries another name and its own barcode](.github/screenshot.jpg)

# LabelFlow

**[labelflow.deadlymind.com](https://labelflow.deadlymind.com)**

A label for every row of a spreadsheet. Design one, and LabelFlow prints the rest: names, prices, pictures, barcodes and QR codes, on label sheets, on plain paper or on a roll. It runs in the browser, and nothing you open is uploaded.

It is one of the free [Loadout](https://deadlymind.com/en/loadout) apps.

## What it does

- **Tables.** Opens Excel, OpenDocument, CSV and TSV files with up to 5,000 rows, or cells pasted from a spreadsheet. Every cell can be edited in place. Rows can be searched, sorted, switched off and added, and repeated ones skipped.
- **A free designer.** Text, bars, QR codes, pictures, lines and boxes, placed by dragging with snapping, by typing millimetres or with the arrow keys. Several parts move, line up and spread out together. Any text can hold columns. Seven designs to start from, and your own are kept.
- **Codes.** EAN-13, EAN-8, UPC, ITF-14, Code 128 and QR for every row. A wrong check digit is found and explained, and numbers that have lost their first zeros or their last digit are completed with one click.
- **Checks.** Every label is looked at before it prints: words that do not fit or have the colour of their ground, codes that are wrong, too small, covered or crowded, texts and codes that reach over the edge, pictures and columns that are missing.
- **Sheets.** 26 sheets by size and order number, five rolls, plain paper with marks or lines to cut along, and sheets you describe yourself. Places that are already used up are left out. Copies can come from a column, and every label can carry a running number.
- **Your printer.** A test sheet and four measured lengths are enough to correct what a printer shifts or stretches.
- **A sharp PDF.** Bars, lines and boxes are shapes, letters are set at 600 dots per inch. Long jobs show how far they are and can be stopped.
- **Nothing lost.** Every step can be undone, the work is kept in the browser, and it can be saved as a file and opened elsewhere. The editor works without a connection once it has been open.

Twenty languages, light and dark, on phones too.

## Privacy

There is no server behind it, no account and no tracking. Files are read, labels are drawn and PDFs are written on the device. The work in progress stays in the storage of the browser; the privacy page lists it and clears it.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and this new one. The button in the header changes between them, and a cookie remembers the choice. The branch `new-design` holds the finished state of the new design, [`main`](https://github.com/Deadlymind/labelflow/tree/main) the classic one. `.github/workflows/publish.yml` on `main` builds both and publishes them together, and `src/design/` explains how the change works.

The classic design keeps a table only while its page is open. Once there is work on that page, the button opens this design in a new tab.

## How it is built

A static [Next.js](https://nextjs.org) site in strict TypeScript. The only library in the tool itself is SheetJS, which loads in a worker when somebody opens a workbook.

- **One hand draws everything.** [`draw.ts`](src/label/draw.ts) draws a label with a *pen*. There are two: one for a canvas and one for a page of a PDF. The stage, the sheet view, the home page and the file share the same lines of code, so what you see is what you print.
- **The PDF is written here**, in [`pdf.ts`](src/label/pdf.ts) and [`print.ts`](src/label/print.ts). Shapes stay shapes. Letters become black and white masks at 600 dpi, so Arabic, Hindi or Japanese print exactly as the browser sets them. They are packed the way fax machines do it, which keeps files small, and a text that comes back on every label is stored once. The work is cut into slices of a few milliseconds, so the page stays alive while thousands of labels are drawn.
- **So are the encoders**, in [`codes/`](src/label/codes). They are tested against published patterns, and what they find wrong is said in words.
- **A design can change its size.** [`resize`](src/label/design.ts) keeps what stands at a margin at that margin and shares the new height out between the gaps, so one design fits a price tag and a parcel.
- **The table shows five thousand rows** and keeps about thirty of them in the page.

The folders: `src/label` is the engine and knows nothing about React, `src/editor` the workspace, `src/home` the front page, `src/site` the frame and the other pages, `src/kit` what all Loadout apps share.

## Development

Use Node.js 26.

```sh
npm ci
npm run dev        # http://localhost:3000
npm run check      # lint, types, unit tests and a production build
npm run e2e        # browser tests against the built site
```

`npm run build` writes the whole site to `out/`. A push to `main` builds both designs, tries them in a browser and publishes them.
