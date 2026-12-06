# Changelog

Margin’s desktop and Android versions are numbered independently. Dates are in UTC. Each version links to its GitHub release. Versions marked `-rc.` are release candidates.

## Unreleased

## [Desktop 0.12.1](https://github.com/vollero/pdf-annotator/releases/tag/v0.12.1) · [Android 0.7.1](https://github.com/vollero/pdf-annotator/releases/tag/android-v0.7.1) — 2026-12-06

- Hover over a highlighted or commented passage in **Select** to preview it. **Follow highlights and notes on hover** brings cards for highlights, freehand highlighter strokes and notes into view, including while using the Highlight or Note tool with a mouse or hovering pen. Existing hover preferences carry over.
- Moving the pointer out of the PDF viewer dismisses the temporary preview so it clears the way for the next annotation.
- Added a changelog covering desktop and Android releases, including candidates and maintenance updates. GitHub release notes now use the matching entry.

## [Desktop 0.12.0](https://github.com/vollero/pdf-annotator/releases/tag/v0.12.0) · [Android 0.7.0](https://github.com/vollero/pdf-annotator/releases/tag/android-v0.7.0) — 2026-12-06

- Switch the editor between English, Italian, Spanish, French, German, Simplified Chinese and Japanese under **Tools → Language**. The language can follow the device or be set explicitly. Switching works offline with a PDF open and preserves the wording of notes, quotations, authors and tags.
- Enable **Center PDF on card selection** to jump from an annotation card to its location at the current zoom. A ring marks the destination. On narrow screens the annotations panel closes to reveal the passage.
- Page searches recognize localized page labels, including Chinese and Japanese page numbers written with full-width digits. Android pen diagnostics also follow the editor language.

## [Desktop 0.11.0](https://github.com/vollero/pdf-annotator/releases/tag/v0.11.0) · [Android 0.6.0](https://github.com/vollero/pdf-annotator/releases/tag/android-v0.6.0) — 2026-12-06

- Enable **Follow comments on hover** and point at a commented passage or its marker with the Select tool. The annotations panel scrolls to the matching card without moving the PDF. This works across page breaks and with comments saved without markup.
- The preference starts off and is remembered on the device. Note previews stay clear of the annotations panel.

## [Desktop 0.10.0](https://github.com/vollero/pdf-annotator/releases/tag/v0.10.0) · [Android 0.5.0](https://github.com/vollero/pdf-annotator/releases/tag/android-v0.5.0) — 2026-12-04

- **Area fill** marks a region with diagonal lines, crosshatching or a solid color while keeping the underlying text selectable. **Region border** creates an outline that can carry a typed note, a handwritten notebook or both. Drawings and borders have independent line pattern, width and opacity controls.
- **Share or export** offers a readable annotated PDF or an editable transfer, including notebooks. Transfers with custom line styles use format 18. Fills and empty borders use format 19.
- Choose tools by name, wrap the toolbar when there is room, or dock the note editor beside the PDF. Save stays in reach when editing long notes. Page controls and text selections remain reachable at high zoom.
- On Android the writing surface resizes above the software keyboard.

## [Desktop 0.10.0-rc.1](https://github.com/vollero/pdf-annotator/releases/tag/v0.10.0-rc.1) · [Android 0.5.0-rc.1](https://github.com/vollero/pdf-annotator/releases/tag/android-v0.5.0-rc.1) — 2026-12-03

- Added independent line styles, widths and opacity for ink and region borders. Added area fills with diagonal lines, crosshatching and solid color.
- A region border can stand alone or acquire a typed note or notebook later. Added editable transfer formats 18 and 19 for these styles and regions.

## [Desktop 0.9.0](https://github.com/vollero/pdf-annotator/releases/tag/v0.9.0) · [Android 0.4.0](https://github.com/vollero/pdf-annotator/releases/tag/android-v0.4.0) — 2026-12-03

- Copy or save a shaped PDF region as a PNG, paste it into a note or another app, and retain transparency outside the shape. Notes with pasted images can move between devices using annotation format 17.
- Added a standalone **Snapshot** tool. The markup, drawing and region menus show visual previews and focus the selected option when opened.
- Choose a saved drawing from **Recordings** to replay it over its PDF page.

## [Desktop 0.9.0-rc.1](https://github.com/vollero/pdf-annotator/releases/tag/v0.9.0-rc.1) · [Android 0.4.0-rc.1](https://github.com/vollero/pdf-annotator/releases/tag/android-v0.4.0-rc.1) — 2026-12-02

- Capture the contents of a selected region as a PNG from its border or preview. Copy the image to the clipboard or save it, preserving transparency around nonrectangular shapes.
- Paste a snapshot into a note or passage comment and include the image in editable transfers using annotation format 17.

## [Desktop 0.8.0](https://github.com/vollero/pdf-annotator/releases/tag/v0.8.0) · [Android 0.3.0](https://github.com/vollero/pdf-annotator/releases/tag/android-v0.3.0) — 2026-12-01

- Attach a note to a rectangle, ellipse, triangle or diamond. Choose a pen, fine pencil, pressure-sensitive brush or translucent highlighter for freehand strokes.
- Record a sequence of strokes and pauses, then play, pause or scrub through the drawing on its original page. The replay slider supports keyboard seeking and shows times below one second.
- Editable annotation format 16 preserves the new shapes, pencil styles and recordings.

## [Desktop 0.7.1](https://github.com/vollero/pdf-annotator/releases/tag/v0.7.1) · [Android 0.2.3](https://github.com/vollero/pdf-annotator/releases/tag/android-v0.2.3) — 2026-12-01

- Apply an effect directly from the visual **Text markup** panel beside a selection. Enable **Attach comment** before choosing the effect, or use **Comment only** to keep the quotation with a note.
- The panel previews the chosen color and makes room for effect labels on narrow screens.

## [Desktop 0.7.0](https://github.com/vollero/pdf-annotator/releases/tag/v0.7.0) — 2026-12-01

- Added desktop packages and installation guides for Microsoft Edge, Mozilla Firefox and Safari on Mac alongside the Chrome/Chromium ZIP. Firefox and Safari support temporary installation.
- Added a direct installation link to the public Chrome Web Store listing.

## [Desktop 0.7.0-rc.1](https://github.com/vollero/pdf-annotator/releases/tag/v0.7.0-rc.1) — 2026-12-01

- First desktop candidate with Firefox, Edge and Safari packages. Browser checks cover opening, annotating, reloading and exporting a PDF, including on Firefox ESR. Private editor tabs use in-memory state where private mode is supported.

## [Desktop 0.6.2](https://github.com/vollero/pdf-annotator/releases/tag/v0.6.2) · [Android 0.2.2](https://github.com/vollero/pdf-annotator/releases/tag/android-v0.2.2) — 2026-12-01

- Open **Annotations → Link tree** to follow outgoing links or backlinks between notes, passage comments, highlights and drawings.
- Preview a linked note on hover or keyboard focus, then follow it to its PDF location. **Back to editing** returns to the source draft. Delete an annotation from the erase action beside Pin.
- The text-selection menu places markup and optional comment controls beside the selected passage. On Android, a long press selects PDF text. **No markup** passage comments use annotation format 15.
- Release and candidate downloads gained SHA-256 checksum files. Desktop builds gained a dedicated Chrome Web Store package tested on stable Chrome and the minimum supported Chrome version.

## [Desktop 0.6.2-rc.4](https://github.com/vollero/pdf-annotator/releases/tag/v0.6.2-rc.4) — 2026-11-30

- Packaged a dedicated Chrome Web Store ZIP with a PDF renderer compatible with Chrome 141. Added a public privacy policy and tested the upload in stable Chrome and the minimum supported version.

## [Android 0.2.2-rc.3](https://github.com/vollero/pdf-annotator/releases/tag/android-v0.2.2-rc.3) — 2026-11-30

- Long-press PDF text on Android to open the selection menu, choose markup or attach a comment. A comment can retain its quotation without a visible markup effect.
- Published a SHA-256 checksum alongside the APK.

## [Desktop 0.6.2-rc.3](https://github.com/vollero/pdf-annotator/releases/tag/v0.6.2-rc.3) — 2026-11-30

- Added a menu beside selected PDF text for applying markup or adding a related comment, including **No markup**. The menu accounts for the visible viewport at the edge of a scrolled page.
- Published SHA-256 checksums for release and candidate installers, including a way to add them to older downloads.

## [Desktop 0.6.2-rc.2](https://github.com/vollero/pdf-annotator/releases/tag/v0.6.2-rc.2) · [Android 0.2.2-rc.2](https://github.com/vollero/pdf-annotator/releases/tag/android-v0.2.2-rc.2) — 2026-11-30

- Fixed linked-note previews disappearing when keyboard focus scrolled the note editor to bring a link into view.

## [Desktop 0.6.2-rc.1](https://github.com/vollero/pdf-annotator/releases/tag/v0.6.2-rc.1) · [Android 0.2.2-rc.1](https://github.com/vollero/pdf-annotator/releases/tag/android-v0.2.2-rc.1) — 2026-11-30

- Added an erase action beside Pin. Hover over or focus a note link to preview its destination, then activate it to jump there. Return to the unfinished source note with **Back to editing**.

## [Desktop 0.6.1](https://github.com/vollero/pdf-annotator/releases/tag/v0.6.1) · [Android 0.2.1](https://github.com/vollero/pdf-annotator/releases/tag/android-v0.2.1) — 2026-11-29

- Added an **Erase** tool for removing Margin annotations directly from the PDF and a visible delete button on annotation cards. Undo restores the annotation and its attached discussion or notebook.
- Improved hit targets for erasing strokes. Restoring marks preserves their order, and autosave preserves the editing session’s redo history.

## [Desktop 0.6.0](https://github.com/vollero/pdf-annotator/releases/tag/v0.6.0) · [Android 0.2.0](https://github.com/vollero/pdf-annotator/releases/tag/android-v0.2.0) — 2026-11-29

- Link a note to multiple annotations or precise points in the same PDF. Search a document-wide registry, preview the destination or pick a point on the page before attaching it.
- Follow outgoing links and backlinks from the sidebar. Highlights and drawings can also have destinations. Editable transfers in format 14 preserve links and verify the source PDF before import.

## [Android 0.1.0](https://github.com/vollero/pdf-annotator/releases/tag/android-v0.1.0) — 2026-11-29

- First signed Android release for tablets running Android 12 or later with WebView 141 or later. Open and save files with the Android document picker and annotate offline.
- Write multi-page notebooks beside a PDF with pressure-sensitive ink, pen-button assignments and on-device pen diagnostics. Recover the open notebook after restarting the app and exchange editable notebooks with desktop 0.5.0.

## [Desktop 0.5.0](https://github.com/vollero/pdf-annotator/releases/tag/v0.5.0) — 2026-11-28

- First stable desktop release with handwritten notebooks attached to annotations. Write across multiple pages, lasso and move strokes, rearrange pages and export selected notebooks as a printable PDF.
- Transfer editable handwriting, page order, paper and annotations in a document-verified `.marginbook` package. Concurrent edits to a notebook page survive import as separate copies. Format 13 carries notebook references and pressure-aware ink.

## [Desktop 0.5.0-rc.1](https://github.com/vollero/pdf-annotator/releases/tag/v0.5.0-rc.1) — 2026-11-28

- Introduced linked multi-page handwritten notebooks, pressure ink, page tools and notebook PDF export. Added editable notebook exchange, recovery after an interrupted save, and conflict copies for pages edited independently.

## [Desktop 0.4.0](https://github.com/vollero/pdf-annotator/releases/tag/v0.4.0) — 2026-11-28

- Organize a PDF into named annotation sets, rename them, choose which to display or write in, archive completed sets and see their annotation counts. PDF export uses visible sets. Editable transfer includes archived and hidden sets.
- Attribute comments to authors, add searchable tags, reply in threads and optionally track note revisions by contributor. Restore the preceding saved draft when needed.
- Creation and edit dates appear on annotations. The timeline shows dated marks, replies and saved versions. Optional local recording lets you revisit earlier PDF drafts, including deleted marks.
- Markdown notes gained inline and display LaTeX equations and clickable web links. Editable transfers support formats 1–12.

## [Desktop 0.4.0-rc.8](https://github.com/vollero/pdf-annotator/releases/tag/v0.4.0-rc.8) — 2026-11-28

- Added creation and last-edit dates and a timeline for annotations, replies and saved versions. Turn on draft recording for a PDF to preview earlier states. Format 12 preserves known annotation dates.

## [Desktop 0.4.0-rc.7](https://github.com/vollero/pdf-annotator/releases/tag/v0.4.0-rc.7) — 2026-11-28

- Track the version history of individual comments, restore a saved wording and reply to a particular response in a thread. Versions and replies retain dates and contributors in transfer format 11.
- **Restore previous draft** recovers the state before the last saved annotation change.

## [Desktop 0.4.0-rc.6](https://github.com/vollero/pdf-annotator/releases/tag/v0.4.0-rc.6) — 2026-11-28

- Display document-wide annotation counts beside each set, including hidden and archived sets.

## [Desktop 0.4.0-rc.5](https://github.com/vollero/pdf-annotator/releases/tag/v0.4.0-rc.5) — 2026-11-28

- Added author attribution, searchable tags and filters for comments. Archive or restore review sets while retaining their marks. Format 10 carries authors, tags and archived set names.

## [Desktop 0.4.0-rc.4](https://github.com/vollero/pdf-annotator/releases/tag/v0.4.0-rc.4) — 2026-11-28

- Rename a named annotation set while preserving its membership, visibility and selection as the current writing set.

## [Desktop 0.4.0-rc.3](https://github.com/vollero/pdf-annotator/releases/tag/v0.4.0-rc.3) — 2026-11-28

- Group a PDF’s annotations into named sets, choose a writing set and toggle each set’s visibility. PDF export includes visible marks. Editable transfer includes the sets and their contents in format 9.

## [Desktop 0.4.0-rc.2](https://github.com/vollero/pdf-annotator/releases/tag/v0.4.0-rc.2) — 2026-11-28

- Open HTTP and HTTPS links from Markdown notes in a separate tab. Exported PDF comments include the link label and copyable address.

## [Desktop 0.4.0-rc.1](https://github.com/vollero/pdf-annotator/releases/tag/v0.4.0-rc.1) — 2026-11-28

- Typeset inline and display LaTeX equations in Markdown notes and their formatting previews. Equations have accessible text, and dollar signs inside code are preserved.

## [Desktop 0.3.0](https://github.com/vollero/pdf-annotator/releases/tag/v0.3.0) — 2026-11-28

- Attach comments to selected passages, including across page breaks, or to rectangular regions. Move and resize notes, convert point notes to regions and back, pin a preview while reading, or place notes in either page margin.
- Adjust note typeface, text size and box size. Format notes with optional Markdown, including fenced code blocks.
- Track actions with checkboxes and filter them by status. Search annotations by their text, quotation or page.
- Added solid, dashed and dotted underlines, strikethrough and outline markup. Create a named color palette and recolor an existing mark. Editable transfers support formats 1–8.

## [Desktop 0.3.0-rc.15](https://github.com/vollero/pdf-annotator/releases/tag/v0.3.0-rc.15) — 2026-11-28

- Added fenced code blocks to Markdown notes. Multi-line samples retain indentation and blank lines in previews and exports.

## [Desktop 0.3.0-rc.14](https://github.com/vollero/pdf-annotator/releases/tag/v0.3.0-rc.14) — 2026-11-28

- Added opt-in Markdown formatting for emphasis, lists and inline code, with a formatting preview. Format 8 preserves the editable source and formatting choice.

## [Desktop 0.3.0-rc.13](https://github.com/vollero/pdf-annotator/releases/tag/v0.3.0-rc.13) — 2026-11-28

- Place a note in the left or right PDF margin beside its source passage. Adjacent margin notes are positioned when the page appears, and keyboard focus returns to the note after editing. Format 7 preserves its placement.

## [Desktop 0.3.0-rc.12](https://github.com/vollero/pdf-annotator/releases/tag/v0.3.0-rc.12) — 2026-11-28

- Pin a note preview while scrolling, zooming or changing pages. Pinned previews respect the chosen note box size.

## [Desktop 0.3.0-rc.11](https://github.com/vollero/pdf-annotator/releases/tag/v0.3.0-rc.11) — 2026-11-28

- Convert an existing point note to a rectangular region note or convert a region back to a point while retaining its comment.

## [Desktop 0.3.0-rc.10](https://github.com/vollero/pdf-annotator/releases/tag/v0.3.0-rc.10) — 2026-11-28

- Attach a note to a rectangular region, move it by its outline or resize it by the corner. The interior stays available for reading and text selection. Format 6 preserves region notes.

## [Desktop 0.3.0-rc.9](https://github.com/vollero/pdf-annotator/releases/tag/v0.3.0-rc.9) — 2026-11-28

- Resize an individual point note on the PDF by dragging its corner or using the keyboard. The expanded box is preserved on PDF export and in editable transfer format 5.

## [Desktop 0.3.0-rc.8](https://github.com/vollero/pdf-annotator/releases/tag/v0.3.0-rc.8) — 2026-11-28

- Drag a point-note marker to a new location on its page. Touch drags on the marker move the note without scrolling the PDF.

## [Desktop 0.3.0-rc.7](https://github.com/vollero/pdf-annotator/releases/tag/v0.3.0-rc.7) — 2026-11-28

- Change the color of an existing highlight, drawing, note or passage comment from its annotation card.

## [Desktop 0.3.0-rc.6](https://github.com/vollero/pdf-annotator/releases/tag/v0.3.0-rc.6) — 2026-11-28

- Create named annotation colors and customize the palette used by highlights, text markup, notes and drawings.

## [Desktop 0.3.0-rc.5](https://github.com/vollero/pdf-annotator/releases/tag/v0.3.0-rc.5) — 2026-11-28

- Added solid, dashed and dotted underlines, strikethrough and outline boxes for PDF text. Choose a style before marking or change an existing mark. Format 4 carries the selected style.

## [Desktop 0.3.0-rc.4](https://github.com/vollero/pdf-annotator/releases/tag/v0.3.0-rc.4) — 2026-11-28

- Attach an editable comment to selected text, including passages spanning pages. Search the quotation and the comment together. The editor keeps long quotations readable and reports save limits. Format 3 carries passage comments.

## [Desktop 0.3.0-rc.3](https://github.com/vollero/pdf-annotator/releases/tag/v0.3.0-rc.3) — 2026-11-28

- Search annotations by note text, highlighted words or page number. Combine search with the current-page and action-status filters.

## [Desktop 0.3.0-rc.2](https://github.com/vollero/pdf-annotator/releases/tag/v0.3.0-rc.2) — 2026-11-27

- Mark a note as an action, check it off from the annotation list and filter by completion status. PDF export and editable transfer format 2 preserve that status.

## [Desktop 0.3.0-rc.1](https://github.com/vollero/pdf-annotator/releases/tag/v0.3.0-rc.1) — 2026-11-27

- Choose a note typeface, text size and reading box size with a live preview. The editor fits smaller viewports, and changing pages dismisses the previous page’s note preview.

## [Desktop 0.2.1](https://github.com/vollero/pdf-annotator/releases/tag/v0.2.1) — 2026-11-27

- Kept annotation import and export controls inside the sidebar on narrow displays and illustrated their location in the installation guide.

## [Desktop 0.2.0](https://github.com/vollero/pdf-annotator/releases/tag/v0.2.0) — 2026-11-27

- Export just the editable annotations to JSON and import them against the exact original PDF. A SHA-256 fingerprint identifies the document even if the filename changes. Import merges matching marks, preserves other annotations and can be undone in one step.
- Brought continuous scrolling, zoom, fit to width, the hideable workspace and remembered reading position into the stable release alongside the security fixes from the candidates.

## [Desktop 0.1.1-rc.4](https://github.com/vollero/pdf-annotator/releases/tag/v0.1.1-rc.4) — 2026-11-27

- Brought secure re-export of deleted or replaced notes, restricted toolbar PDF imports, processing limits and memory-only Incognito drafts to the candidate that included the new reading controls.

## [Desktop 0.1.0+security.1](https://github.com/vollero/pdf-annotator/releases/tag/v0.1.0%2Bsecurity.1) — 2026-11-27

- Fixed an export issue that could leave old Margin note text in a PDF after a note was deleted or replaced. Reopening the file and exporting a fresh copy removes the retired Margin objects and preserves native replies.
- Restricted toolbar PDF imports, bounded document processing and kept Incognito drafts in memory. [Security review and re-export instructions](https://github.com/vollero/pdf-annotator/blob/v0.1.0%2Bsecurity.1/docs/security-review.md)

## [Desktop 0.1.1-rc.3](https://github.com/vollero/pdf-annotator/releases/tag/v0.1.1-rc.3) — 2026-11-27

- Added the Apache-2.0 license and third-party notices to the candidate build with the new reading controls.

## [Desktop 0.1.0+license.1](https://github.com/vollero/pdf-annotator/releases/tag/v0.1.0%2Blicense.1) — 2026-11-27

- Repackaged the original stable editor with its Apache-2.0 license and the notices for bundled libraries, fonts and decoders.

## [Desktop 0.1.1-rc.2](https://github.com/vollero/pdf-annotator/releases/tag/v0.1.1-rc.2) — 2026-11-27

- Added continuous scrolling, a hideable workspace, zoom controls and fit to width. Margin remembers the latest reading position and supports highlighting across page breaks.

## [Desktop 0.1.1-rc.1](https://github.com/vollero/pdf-annotator/releases/tag/v0.1.1-rc.1) — 2026-11-27

- First release candidate. Added an illustrated first-use walkthrough and published the candidate as a separately downloadable GitHub prerelease.

## [Desktop 0.1.0](https://github.com/vollero/pdf-annotator/releases/tag/v0.1.0) — 2026-11-27

- First public desktop release for Chrome and Chromium 141 or later, distributed as a ready-to-load ZIP. Open a local PDF, drag one into the editor or open a PDF tab from the browser toolbar. A bundled sample demonstrates the tools offline.
- Highlight text or a rectangular area, draw freehand and attach point notes. Use the annotations list to navigate or delete marks, and undo or redo edits during the session.
- Drafts are saved in the browser profile. Export a separate annotated PDF to share or reopen for editing.
