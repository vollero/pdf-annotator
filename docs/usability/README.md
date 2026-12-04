# Margin usability review

**Decision for the next desktop and tablet release.** Put both export choices behind a clearly labeled header action and keep Save within reach while editing a note. Prototype those changes first in the release UI. Keep testing the toolbar and the side-docked editor before making either the default. Tool visibility improved when the toolbar wrapped, but the extra rows competed with the PDF. Docking a note helped readers see its source while making a long paragraph harder to read in portrait.

Reviewed on 4 December 2026 against desktop **0.10.0-rc.1** and Android **0.5.0-rc.1**. The three proposals run against Margin’s real editor, local save and export code in a separate research build. [Release candidate source](https://github.com/vollero/pdf-annotator/commit/cb41ba2) · [Try the current layouts](#try-the-current-layouts)

## Three design decisions

### 1. Let people choose the export by what the recipient needs

With the Annotations panel closed, the RC offers **Export PDF** in the header. The editable export is in the footer of that panel. A reviewer who has just written two notebook pages needs to know which file another Margin user can continue editing. The RC exposes neither the second choice nor its purpose at the first export decision.

![Header and annotation-panel export controls in the RC, followed by the prototype chooser with an explanation for each format](figures/export.webp)

The prototype offers **Annotated PDF** and **Editable annotations** together, identifies who can use each, and explains that editable migration needs the same original PDF. On desktop the two choices downloaded a PDF and a notebook-bearing `.marginbook`. A document without notebooks can produce annotation JSON. From a closed sidebar, editable export takes two activations in both designs. Direct PDF export goes from one to two. The benefit to test is choosing the right file on the first attempt. Advance the chooser and retain the sidebar shortcut. [Migration formats and scope](../annotation-migration.md)

### 2. Bring Save closer and preserve room for a long note

Editing the same review note with a link, more than 1,400 characters and an unfinished action took 14 Tab presses from its text to **Save note** in the RC. The prototype took 11. Both showed a solid keyboard focus outline on Save. At 200% browser zoom, Save initially lay below the RC dialog’s visible area. The prototype kept it visible. In both builds a reviewer could visit a linked note, return with the new sentence intact and save it.

![A centered note editor covers the marked passage in the RC. The prototype places the editor at the right and groups author, tags and placement.](figures/notes.webp)

At 1280 px, docking increased the total visible width of PDF outside the dialog from **221 to 472 CSS px**. The writing field went from 562 × 304 to 572 × 224 px. At 800 px portrait its width fell from **562 to 346 px**. Advance the sticky actions and collapsible author, tag and placement fields. Offer a wide writing view for sustained composition. Test docking with readers who consult a source repeatedly, including with larger note fonts and the Android keyboard open.

### 3. Expose region tools without sacrificing the drawing surface

After importing a review at 800 px portrait, **548 CSS px** of the RC toolbar fell outside its scrollable viewport. A reviewer could scroll to the tools, but could not survey the available choices at once. The prototype brought every tool into view. The bar grew from **52 to 156 px**. In landscape it grew to 120 px. Fill marks the inside of a region. A border outlines a figure and can carry a note or notebook. Snapshot captures an image.

![Crops of the same portrait workspace after import. The RC shows one horizontally scrolled row. The prototype displays the tool names and separate shape controls across rows.](figures/tools.webp)

At 200% zoom the first prototype occupied 156 of the available 400 CSS px. One scripted region placement timed out, and sampled visible paper fell from 25% of the viewport to 14%. The revised prototype uses the compact RC toolbar in windows 500 CSS px high or shorter. This restored visible paper to 25% and all three region operations completed at 200%. In taller layouts, test a compact, labeled tool chooser with an always-visible current mode and undo action against the expanded rows. Keep independent actions for fill, border and snapshot. [First zoom comparison](https://github.com/vollero/pdf-annotator/actions/runs/47328377433/job/145025348010)

## Measurements

The table uses the six-page review fixture, both side panels open, and the same setup sequence for each build. Width, height and overflow are CSS pixels. Visible paper is the share of the viewport where a sampled point actually hits the current PDF page, including panel occlusion. The grid samples every 20 px, so treat percentages as approximate. In the note measurements above, visible width sums the strips beside the dialog and does not guarantee that the marked sentence is readable.

| Browser viewport | Toolbar overflow, RC → prototype | Toolbar height | Visible paper |
| --- | ---: | ---: | ---: |
| Desktop, 1280 × 800 | 74 → 0 | 52 → 84 | 41% → 41% |
| Laptop, 1024 × 768 | 367 → 0 | 52 → 81 | 38% → 36% |
| Touch landscape, 1100 × 800 | 291 → 0 | 52 → 120 | 36% → 33% |
| Touch portrait, 800 × 1100 | 548 → 0 | 52 → 156 | 28% → 26% |
| Browser at 200%, 640 × 400 effective | 1 → 1 | 50 → 50 | 25% → 25% |

**Keyboard and visual hierarchy.** The RC uses a rust accent for primary actions and selected tools. Body text on white measured 14.27:1, muted text 4.93:1 and white primary-action text on rust 5.71:1. Keep those text pairings. The pale divider on white measured 1.34:1. Adjacent style arrows and tools need discernible grouping, particularly where a small arrow opens options and the larger button starts marking. The tested Save focus outline, explicit button labels, pressed states and local-save text are worth preserving. The next keyboard pass should check the entire toolbar, popovers, Escape and focus return, with a screen reader as well as a visible focus ring.

**Touch and enlargement.** All 23 visible RC toolbar buttons measured less than 44 CSS px in at least one dimension in the portrait browser test. Measure the actual hit rectangles and spacing on a tablet and try adjacent controls with a finger. The prototype requests larger coarse-pointer targets. A size sample alone cannot establish accessibility conformance. The WCAG 2.2 minimum target criterion uses 24 CSS px with spacing and other exceptions, while Android recommends 48 dp for touch. The 200% test here covers a common enlarged workspace. A full web reflow check also needs the 320 CSS px case. [W3C target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) · [W3C reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) · [Android touch target guidance](https://developer.android.com/guide/topics/ui/accessibility/apps)

## Prioritized backlog

Priority reflects the consequence of a wrong choice and how often the control is encountered in these workflows. Actual user frequencies and error rates await observation. Effort is relative to the existing editor.

| Rank | How to reproduce and why it matters | Change and acceptance check | Effort / confidence |
| --- | --- | --- | --- |
| 1 · High | Attach two handwritten pages, close Annotations and look in the header for a file a colleague can edit. Only the PDF shortcut is visible. A wrong handoff can omit the editable work. | Add the two-purpose chooser. In a six-person study, at least five should choose both files unassisted. Verify PDF marks in a viewer and editable pages after import against the exact original. | Small / high on placement, user error rate unknown |
| 2 · High | At 200%, edit a long linked note. Save starts outside the visible part of the RC dialog. Repeated editing incurs 14 Tab stops from text to Save. | Pin the footer, group occasional metadata and keep the writer’s font and box settings. Verify Save with keyboard and soft keyboard, unsaved text after a link visit, and return focus on close. | Small / high on desktop, soft keyboard needs a device |
| 3 · High | Import the dense review on a portrait tablet. Move between fill, border, snapshot and undo. Several controls lie beyond the current toolbar view. | Test a labeled tool chooser. Require that people can find all three region functions without coaching and still place the mark on the intended spot at 200%. Compare visible paper against the compact baseline. | Medium / high on geometry, medium on preferred arrangement |
| 4 · Medium | Open the note while looking at the marked sentence. In portrait, compare writing width with docking on and off. | Make docking optional or responsive. Verify a legible paragraph at the user’s preferred font size and that returning from the linked destination preserves the edit. | Medium / high on dimensions, preference unmeasured |
| 5 · Medium | At 200%, select the downstream sentence. In the RC the markup panel is inside the viewport but intersects the selection. | Position the panel on the free side of the selection or provide a way to move it. Retest near each screen edge and with native selection handles, keeping the intended words visible. | Medium / high for the measured line |
| 6 · Medium | Start a notebook in 800 px portrait and compare it with landscape. The source reference is hidden in portrait. On a scan the text layer has zero selectable spans. | Test a momentary source preview with return to the same handwritten page. For an image-only page, test a short prompt pointing to Region or Snapshot when someone tries to select text. | Medium / high on existing states, proposed guidance needs testing |
| 7 · Medium | Compare a style arrow with its adjacent drawing tool, then switch to an unfinished-action filter. Small targets and muted boundaries increase precision demands. | Test finger accuracy, active mode and filter recognition. Keep text labels and visible focus, improve grouping where mistakes recur, and validate target spacing on hardware. | Small–medium / medium pending observation |

Start with the export choice, then test note actions independently. Follow with a toolbar experiment on the same fixtures, preserving the short-window placement test as a regression check. Gate docked portrait editing, scan guidance and source preview on observations from the relevant tasks. [Participant tasks and decision criteria](study.md)

## Coverage and limits

A local fixture generator makes a two-page selectable PDF, a two-page raster scan and a six-page review with 36 seeded annotations. Each contains linked review notes. Desktop and portrait exercised all three. Laptop, landscape and enlarged desktop exercised the dense review. Each variant used isolated browser profiles. The Android emulator separately used the bundled *Reading the Alps* sample.

| Walkthrough | Checks performed |
| --- | --- |
| Read | Zoom, continuous scroll mode, hide workspace, move to page 2, restore workspace, single page and fit. |
| Mark a passage | Select the same text range and attach a highlight comment. The scan records zero text spans. The desktop script sets a DOM selection. Native long-press is exercised by the Android release regression. |
| Mark regions | Place fill and border separately, capture part of the page, create and save a note containing the image. This checks tool outcomes. The dedicated region tests cover drag shapes, clipboard and attachment options. |
| Review a long note | Measure focus and geometry, add a sentence, follow a link, go back, verify the draft and save. Existing regressions separately exercise note appearance, replies and deletion recovery. |
| Write a notebook | Start from the review note, append a second page, inject a pen stroke, wait for the local save, undo and return to source. |
| Find and hand off work | Filter unfinished actions, assert one match, close the panel and download a viewable PDF and the editable notebook package. File suffixes are checked here. Restore and handwriting round-trip have separate release tests. |

**Browser outcomes.** Across nine fixture/layout combinations per build, all 52 applicable task sequences completed in each build. Two additional passage attempts per build exercised the image-only scan and found zero text spans. Both actual browser-zoom runs reported a zoom factor of 2. The unmodified selection panel still overlapped the selected line at 200% in both builds. [Per-task measurements and timings](evidence/walkthrough.json) · [Full screenshots and runner logs](https://github.com/vollero/pdf-annotator/actions/runs/47329086228)

**Native Android outcomes.** In an API 37 tablet emulator, the RC toolbar overflowed by 506 px at 800 × 1120 portrait and 249 px at 1100 × 840 landscape. The prototype reduced both to zero. In all four runs the Area fill control activated, Save stayed inside the visual viewport during the long-note edit, and editable export reached Android’s document picker. The test canceled at the picker. These were WebView control activations with default system settings. The screen capture below shows why a physical writing and software-keyboard session still matters. [Tablet measurements](evidence/tablet.json) · [Native run and original screenshots](https://github.com/vollero/pdf-annotator/actions/runs/47329086228/job/145027767997)

![The same long note in portrait Android WebView. The centered RC offers a wider paragraph. The docked prototype shows more of the workspace beside it.](figures/android-notes.webp)

The recorded first action is the script’s prescribed route. Durations include browser automation, assertions and sometimes screenshots. They are useful for reproducing runs. A participant’s first choice, wrong turns, reading comfort and unassisted completion time require observed sessions. The hardware pen, TalkBack, desktop screen readers and cross-browser appearance still need direct review. [Chromium release checks](https://github.com/vollero/pdf-annotator/actions/runs/47139839310) · [Android release checks](https://github.com/vollero/pdf-annotator/actions/runs/47140135025) · [Moderated session and Xiaomi Focus Pen checklist](study.md)

## Try the current layouts

The development build now includes the header export chooser, fixed note actions, collapsible metadata, and a labeled tool chooser. Centered editing and a single toolbar row are the defaults. To compare the layouts, choose **Tools → Wrap toolbar onto multiple rows** and **Note appearance → Editor position → Dock right**. Short windows keep the toolbar compact. On narrow screens the editor uses the configured centered writing width. The selection menu can scroll its controls above or below a passage at high zoom.

The implementation passed 52 applicable browser tasks in each layout configuration. At 200% zoom the toolbar occupied 50 CSS px, the tested selection remained visible, and the region task completed. In Android WebView, bringing up the software keyboard reduced the portrait viewport from 1064 to 768 CSS px and the landscape viewport from 784 to 488. **Save note** stayed visible and editable export opened the native file picker in both layout configurations and both orientations. [Implementation walkthrough and screenshots](https://github.com/vollero/pdf-annotator/actions/runs/47332567039) · [Cross-browser checks](https://github.com/vollero/pdf-annotator/actions/runs/47332567184)

Run these commands from the repository root with Node.js 24. Load `dist` in a temporary Chromium profile via **Extensions → Developer mode → Load unpacked**.

```sh
npm ci
npm run build
npx playwright-core install chromium
node docs/usability/walkthrough.mjs
```

The walkthrough exercises the current build with default settings and with wrapping and docking enabled. It writes JSON and full-size screenshots under `artifacts/review-evidence`. The **Review workflow audit** also tests a debug APK in the Android emulator. For the original release-candidate comparison and build instructions, use the archived audit revision. [Current workflow](../../.github/workflows/usability.yml) · [Original prototypes and instructions](https://github.com/vollero/pdf-annotator/tree/af4df5c/docs/usability#try-the-prototypes)
