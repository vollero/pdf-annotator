# Privacy policy for Margin – PDF Annotator for desktop browsers

Effective December 1, 2026.

Margin opens the PDF you choose and lets you annotate it on your device. The developer receives no PDFs, annotations, browsing history or usage reports from the extension. Margin has no account, analytics, ads, cloud backup or synchronization service.

## What stays in your browser

In a regular browser profile, Margin saves a local copy of the PDFs you open, their filenames and a document fingerprint so you can reopen a draft or import annotations onto the same file. It saves the material you add, including selected passages, drawings, handwritten notebooks, comments, replies, dates, tags, links, and any author names you enter. If you choose **Record drawing**, Margin saves the timing of your strokes on that page. These timings travel with the drawing when you export it. It also remembers reading and editing preferences. A PDF or a note may contain personal or sensitive information of your choosing.

The editor keeps a previous draft for recovery. If you enable history, it also keeps the revisions or timeline snapshots you ask it to record. These copies can contain earlier or deleted text. In a Chrome or Edge private window where you enabled Margin, documents and annotations stay in memory for that editor session. Use a regular window for the Firefox and Safari packages. Export work you want to keep before a temporary installation expires. Files you deliberately export remain wherever you save them.

## When a website is contacted

When you click the toolbar button, Margin checks the current tab’s address to see whether you have chosen a PDF. For a matching PDF, it temporarily hands the address to the editor through extension session storage. The editor can claim it once within one minute. The entry is removed when claimed or when the editor tab closes. Margin does not keep a list of sites you visit.

Firefox describes this use of a selected URL as “browsing activity” in its data permission. Opening a web PDF this way sends a request to the address you selected. Its host receives the request URL, including any query string, your IP address and ordinary network request information. Margin omits cookies, HTTP credentials and the referring page, and refuses redirects. Remote PDF requests use HTTPS. Margin also supports PDFs served on your own computer at `localhost` or `127.0.0.1`. Opening a PDF with the file picker works offline. Clicking an external link in a note opens that site in a separate browser tab, where that site’s privacy practices apply.

## Region snapshots and the clipboard

Choosing **Copy image** puts the selected PDF region and its visible annotations on your device’s clipboard. **Paste image** or a paste command in a note lets Margin read the image you chose to paste. Saved note images are included in annotation exports and in exported PDFs containing that note. On Android, the clipboard shares the copied PNG through an app-cache file.

## Exporting and deleting your work

**Export PDF** saves a PDF with the visible annotation sets. **Export annotations** saves a file containing all sets, including hidden or archived annotations and any included authors, replies, note history and notebooks. You choose whether to send those files to anyone. The developer does not sell or share your data, use it for advertising, or use it to determine creditworthiness or eligibility for lending.

You can delete an annotation in the editor and clear recorded snapshots under **Timeline → Clear recorded drafts**. To erase the entire local workspace, remove Margin from the browser profile that holds it. Repeat for each installation or profile you used. Export any work you want to keep first. Files you downloaded or shared have their own lifecycle and can be deleted separately.

Updates to this policy will appear here with a new effective date. For a privacy question, contact the maintainer through the project’s issue tracker. It is public, so please omit private documents and identifying details. [Contact the maintainer](https://github.com/vollero/pdf-annotator/issues)
