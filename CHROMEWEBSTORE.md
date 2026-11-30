# Chrome Web Store submission for Margin

Updated November 30, 2026. The first Store submission is a draft. This page supplies the ZIP instructions, listing copy, artwork and reviewer notes for the publisher.

## Store listing

| Dashboard field | Value |
| --- | --- |
| Name | Margin – PDF Annotator |
| Summary (from the manifest) | Highlight, draw and leave notes on PDFs in a private, local workspace. |
| Single purpose | Annotate a PDF you choose and export your annotations. |
| Category | Productivity → Workflow & Planning |
| Language | English |
| Distribution | Public, free of charge |
| Homepage | https://github.com/vollero/pdf-annotator |
| Support | https://github.com/vollero/pdf-annotator/issues |
| Privacy policy | https://github.com/vollero/pdf-annotator/blob/main/PRIVACY.md |

### Detailed description

```text
Highlight a passage, mark a figure or write in the margin of a PDF. Open a file from your computer, or click Margin in the toolbar while viewing a web PDF. You can try everything on the included three-page sample.

Select text to highlight, underline or strike it through. Attach a comment to the selection, draw on a scanned page, or open a handwritten notebook for a longer derivation. Link a note to several places in the document. Use author names, replies, tags and checkboxes to keep track of a review.

Your drafts stay in your Chrome profile. Choose Export PDF to share a readable copy with the visible marks. Choose Export annotations to move editable notes to another installation. Margin checks that the receiving PDF matches the original file.

Local files work offline. No account is required. For a web PDF, Margin contacts the document address you choose when you click the toolbar button.
```

### Images to upload

| Field | File | Description |
| --- | --- | --- |
| Store icon | [icon-128.png](extension/assets/icon-128.png) | 128 × 128 PNG with transparent padding |
| Screenshot | [editor.png](docs/chrome-web-store/editor.png) | 1280 × 800. An annotated page of *Reading the Alps* with the page tools and annotation list visible. |
| Small promotional tile | [promo.png](docs/chrome-web-store/promo.png) | 440 × 280. Margin’s document, highlighter and pencil. |

The browser test captures the sample directly from the packaged extension. For a UI change, download the new `editor.png` from the **chrome-web-store** Actions artifact and review it before replacing the listing image. [Google’s image specifications](https://developer.chrome.com/docs/webstore/images)

## Privacy practices

| Permission or question | Dashboard justification |
| --- | --- |
| `activeTab` | When the user clicks Margin, it reads the address of that tab to open the selected PDF. On other pages the button opens the local editor. |
| `storage` | The toolbar hands the selected PDF address to the new editor tab through Chrome session storage. This lets the editor receive the address once, even if Chrome suspends the background worker. |
| Host permissions | None requested. The toolbar gesture gives temporary access for the selected tab. |
| Remote code | Select **No**. All executable JavaScript, workers and WebAssembly are inside the ZIP. The packaged PDF renderer uses WebAssembly for document decoding and color handling. A PDF downloaded at the user’s request is document data. |

Disclose **Website content** (chosen PDF and selected text), **Web history** (the address checked on toolbar click), **Personally identifiable information** (optional author names), and **Personal communications** (user-written review comments and replies). Documents, annotations and editor preferences are processed locally. The selected PDF’s host receives its own URL and normal connection information when fetching that document. Margin has no analytics, account, advertising or developer-operated data collection. It does not track browsing across tabs or websites. The public policy describes retention, exports and deletion. [Privacy policy](PRIVACY.md) · [Google’s user-data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)

The publisher can certify that user data is never sold or transferred outside permitted uses, used for purposes unrelated to PDF annotation, or used to determine creditworthiness or for lending. Review the dashboard declarations whenever permissions, storage or network behavior change. [Privacy fields in the dashboard](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy)

## Reviewer test instructions

1. Use desktop Chrome 141 or later. No login, file URL permission or external service is needed. From a new tab click **Extensions → Margin – PDF Annotator**. On first use the bundled sample *Reading the Alps* opens with three annotations.
2. Select some text, choose **Underline** and **Comment**, type a comment and save. Click the new entry in **Annotations** to find its passage. Reload the editor to verify the draft reopens.
3. Click **Export PDF** and open the downloaded copy in Chrome to see the marks. **Export annotations** downloads the editable review. For an import test, open the same original PDF and choose **Import annotations**. A file with different PDF bytes is rejected.
4. To check toolbar access on a direct PDF, open the [W3C’s one-page sample PDF](https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf) and click Margin. Sites requiring a login or redirect may require downloading a local copy and using **Open PDF**.

## Build and submit

1. Use Node.js 24 and Python 3. From a clean checkout run `npm ci --ignore-scripts`, `npm run package:store` and `npm test`. The publisher upload is `artifacts/chrome-web-store/margin-chrome-web-store.zip`. The ordinary GitHub installer contains a surrounding folder for manual installation.
2. For an official release, download **margin-chrome-web-store.zip** and its **.sha256** from the same desktop release. Verify both in the download directory with `sha256sum -c margin-chrome-web-store.zip.sha256`, or use `shasum -a 256 -c margin-chrome-web-store.zip.sha256` on macOS. CI extracts the upload and exercises it in stable Google Chrome for Testing before publication.
3. Sign in with the publisher account that will own future updates. Complete registration and the verified contact email, two-step verification and applicable account declarations. In the dashboard choose **New item** and upload the unopened Store ZIP. Fill out **Store listing**, **Privacy practices**, **Distribution** and **Test instructions** using the sections above. Confirm the publisher identity and intended regions in the account. [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) · [Google’s publishing guide](https://developer.chrome.com/docs/webstore/publish)
4. Submit for review. Once approved and published, record the public item URL here and in the README. For updates use the same dashboard item and increase the numeric manifest version. The Store assigns an extension ID. Users moving from an unpacked install should export annotations for each original PDF and import them into the Store installation before removing their old copy.

## Submission history

| Display version | Numeric manifest version | Date | Status |
| --- | --- | --- | --- |
| 0.6.2-rc.4 | 0.6.1.4 | 2026-11-30 | First Store package, with PDF rendering support for Chrome 141 and HTTPS for remote PDF imports. Publisher upload and Google review pending. |
