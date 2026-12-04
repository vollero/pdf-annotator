# Moderated review session

Use this session to evaluate the export and note changes and decide whether wrapped tools or right docking should become defaults. The automated comparison establishes that a known route works and measures the space and key presses it takes. This session measures whether people can find that route, recognize the outcome and recover when they choose a different one.

## Setup

Recruit six volunteers if available. Aim for three occasional PDF readers and three people who regularly mark long documents. Include someone who navigates by keyboard or uses enlarged text and someone who writes on a tablet. Record input method, display size, zoom, handedness and prior Margin use. With six people, report counts and observations by task. Percentages alone can give a misleading impression of precision.

Allow 45 minutes each. Run the released RC and the current build in separate temporary profiles. In the current build, let writers compare the centered editor with **Dock right** and the compact toolbar with **Wrap toolbar onto multiple rows**. Prepare two comparable local PDFs with a selectable sentence, a diagram, a linked review note and enough pages to navigate. Include an image-only scan. Give half the group the RC first and alternate which PDF goes first. Let each participant use their usual input method. Provide a spare profile with only the original PDF for the final editable handoff.

Ask permission before recording. Use the provided documents and a participant code. Keep participant records locally with the moderator. Allow people to stop or skip tasks. Start each task from the same workspace state in both versions. If a task runs over three minutes, record its state, offer a neutral prompt and move on. Allow extra time for the notebook exercise.

## Prompts to read aloud

| Task | Prompt | What the observer verifies |
| --- | --- | --- |
| Read | “Find the next station. Make the figures comfortable to read, scroll between pages, then get back to where you can mark the document.” | Page, zoom and workspace state. Can the reader recover from hiding the tools? |
| Mark a passage | “Flag the downstream reading and explain why it needs checking. Can you do the same thing on this scanned page?” | Text anchored to the intended words. On the scan, can the reader find a usable area or image alternative? Record any repeated text-selection attempt. |
| Mark a region | “Show which area should be removed. Separately outline a figure without adding a comment. Put a picture of that figure in a note.” | Mark types, unwanted dialog, distinguishable border and fill, visible image in saved note. |
| Work on a long note | “Add a sentence to this review. Read its linked observation and come back. Make the text comfortable for you, save the change, then respond as a second reviewer.” | Draft retained, same editing position, appearance control found, reply on correct thread. Observe accidental dismissal, truncation and how Save is reached. |
| Write a derivation | “Start a calculation beside the figure. Continue onto a second handwritten page, remove a mistaken stroke, check the source, then resume writing.” | Correct page after return, legible ink, accidental marks, finger navigation, recovery. Give the participant a pen when available. |
| Hand off work | “Find the actions that are still open. Give one colleague a marked PDF they can read in any viewer. Give a second colleague what they need to continue the handwritten work in Margin.” | Open the first download in a separate viewer. Reopen the exact original PDF and import the second file in the spare profile. Verify an editable mark and both notebook pages. Ask what the phrase ‘Saved locally’ means. |

After each task ask “What did you expect to happen?” and “How easy or difficult was that?” (1 = very difficult, 7 = very easy). Avoid naming a command until the unassisted attempt is over. Ask at the end which workspace they would choose for sustained reading and for long-form writing, and why.

## Record and decide

Use one row per participant, variant, device and task. Record the first control tried, intended outcome, elapsed seconds, unassisted / prompted / abandoned, wrong turns, recovery path, ease score and a short observation. Count a wrong turn when a person acts and reverses course or explains that the result differed from their intention. Record a wrong exported format separately. Time starts when the prompt ends and stops when the artifact or state is verified. Record help and interruptions separately.

For the next design review, require at least five of six people to produce both correct handoffs unassisted and no lost edits during a linked-note visit. Treat choosing the wrong file for handwritten work as a reason to revise the chooser. Compare paired completion, wrong turns and median times per task, keeping mouse, keyboard and pen observations visible. If wrapping the toolbar improves discovery but interferes with pointing at the PDF, revise and retest that layout. Keep the wide editor available if participants struggle to compose or reread a long paragraph in portrait.

## Xiaomi Focus Pen session

On the target Xiaomi tablet, record model, Android/HyperOS version, WebView version, pen model, orientation, display scale and keyboard type. Have the writer rest their palm on the page, vary pressure across a stroke, pan with a finger, rotate midway through a two-page derivation and return from the source PDF. Repeat portrait note editing with the software keyboard open. Try each available pen button and record the actual effect, including when the OS intercepts it. Verify the last stroke and current page after closing and reopening. The emulator and injected pen input cannot establish comfort, palm rejection, latency or button behavior on this hardware.
