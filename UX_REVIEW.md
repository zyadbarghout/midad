# UI and UX review — Midad 0.7.0

22 October 2026. This update concentrates on continuity while reading, a more physical book presentation and a clearer separation between reading and study tools.

## This update

The animation now reveals both new leaf textures together. Browser checks compare the actual canvas images during and after a turn, and verify 10–11 to 12–13 progression. Keyboard navigation stops at the final spread of odd-page books. Advanced OCR controls fit 320px screens, identify the actual engine, protect corrections and show current-page progress while upgrading existing text.

## Findings and changes

| Problem observed | Implemented change | Intended result |
| --- | --- | --- |
| Every page turn rebuilt the application and scrolled to the top | Keep the reader mounted; render the destination before the turn, then change page-specific notes/text | Preserve window and book scroll, focus, zoom, playback and drafts |
| The whole spread briefly rotated and faded | Project a curved sheet made from actual PDF textures, including the reverse, with changing light/shadow | A visible page bends around the spine while the other page stays in place |
| Two-page mode repeated a page on every turn | Pair facing pages; advance whole spreads; cover/final page stand alone | Natural book progression; selecting the facing page changes annotation focus within the same spread |
| Books were too tall and repeatedly needed zoom adjustments | Default fit-to-page, preserve zoom, add focus mode | More space for the book and fewer setup actions between pages |
| All notes, speech, audio and extraction controls appeared at once | Notes/Listen tabs and collapsed Extraction & exports utilities | Surface the task at hand; keep secondary controls available |
| A completed extraction still presented a retry action | Show a disabled Text extracted state; offer retry when failures exist | A clear difference between completion, active work and an error |
| Correction mode, reading size and library filters disappeared during navigation | Keep those preferences in the current session | Continue reviewing the next page or returning to a filtered shelf without repeating setup |
| Mobile offered a selected two-page mode while showing only one page | Reflect the effective layout, disable unavailable spreads, compact the toolbar and preserve single-page scrolling | Controls describe what the user is actually seeing |
| Dragging a zoomed scan could unexpectedly turn the page | Separate zoomed panning from turn gestures; retain native touch panning and mouse drag-to-pan | Inspect a detail without losing the page |
| Navigation directions were inconsistent with an Arabic book | Arabic defaults to right-to-left turn/keyboard/swipe directions; English-only uploads use left-to-right | Spatial controls follow the document's reading direction |
| Keyboard location/focus were hard to follow | Visible focus rings, skip-to-content link, tablist arrow navigation, typing-safe F/Escape shortcuts, live page readout | More predictable keyboard navigation without intercepting writing |
| Opening a freshly uploaded book could race with upload completion | Keep progress references scoped to the upload view; safely clean up after navigation | No null-element error when moving directly into the new book |

## Reader behavior

- Next/previous in a two-page view advances by a spread; single-page view advances by one page. The page field/scrubber always permits a specific page. PDF page numbers include covers.
- Selecting the facing page keeps the same spread and switches notes/highlights/text to that page. Drafts belong to the specific page.
- Both the window scroll and a zoomed book's internal scroll are retained across a turn. Browser back/forward between pages uses the same controller. Short excerpt navigation also retains its reading scroll. Other screens open at their remembered session position, or at the top on the first visit.
- Recorded audio and generated narration continue across turns. Narration text is a book-level draft: turning pages does not silently replace the passage being spoken. Use page text or a selection to choose another passage explicitly.
- Focus mode starts at the reading controls and hides app navigation/study panels. Escape returns to the prior reading position. Annotating a selection or handing text to narration reveals the appropriate tools.
- Layout, ink, fit/zoom, study tab, text size and correction/utility view are session preferences. They are not account-synced settings.
- Reduced-motion preferences omit the curl. Notes, corrections and controls are otherwise fully usable.

## Verification

31 Node checks and 13 Python checks pass. Four browser suites cover the original reader, book/real VoiceTut, uploads/extraction and the new reader experience. The new suite checks window/inner scrolling, stable reader DOM, zoom/draft persistence, history, physical spread boundaries, facing-page focus, keyboard controls, both players, correction view/size, focus mode, typing safety, reduced motion and 390/320-pixel layouts.

`tests/reader_experience_browser.py` records screenshots and a WebM demonstration. It uses real PDFs/recordings and a recorded WAV fixture for player lifecycle; the separate VoiceTut suite verifies actual local inference/playback. Video recording requires Playwright's ffmpeg helper (`python -m playwright install ffmpeg`). There is no animation dependency in the app itself.

## Remaining UX work

1. Test the curl and controls with actual readers on physical phones, Safari/iOS and lower-powered hardware. Current browser automation uses desktop Chrome with mobile viewport widths; it cannot establish subjective realism or device performance.
2. Add a user-selectable reading direction for mixed-language PDFs. Automatic direction currently follows the upload language; Arabic + English defaults to Arabic direction.
3. Introduce an accessible side-by-side scan/correction workspace for long transcription sessions. Current text correction remains below the book, and very long pages can still involve scrolling.
4. Provide stronger, measurable Arabic OCR and clear editorial review. A nicer reader does not fix recognition errors or verify a historical text.
5. Add unified backup restoration, cross-device study data, note conflict handling, long-form narration queues and unfinished-quiz persistence. These remain product/data work, not visual styling.
6. Conduct a manual screen-reader/contrast review and native-device validation. Keyboard and reduced-motion improvements are not a complete accessibility certification.

The current project remains a private local prototype. Production hosting/authentication requirements in PROJECT_STATUS.md and PDF_WORKFLOW.md still apply.
