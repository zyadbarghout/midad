# Current Arabic print OCR

See [the Absir Mini evaluation](REVIEW_24.md) for December 15 results and the six-sample benchmark. Auto uses the fast local pipeline. Absir Mini is selectable for Arabic print. The Qari default described below is historical.

# OCR review — 0.7.0

The old whole-page Tesseract pipeline produced unusable text on the historical Arabic scan. The replacement uses **local Qari Arabic OCR by default**, with faster PaddleOCR available explicitly and Tesseract retained for clean English scans.

## Measured comparison

These are our measurements on a manually transcribed body crop from **Al-Ajurrumiyyah, PDF page 15**. Lower error is better. Normalization ignores diacritics/punctuation and folds alef/dotless-ya variants.

| Pipeline | Character error | Word error | Inference time | Decision |
| --- | ---: | ---: | ---: | --- |
| Tesseract, Arabic + English | 76.6% | 116.2% | Not timed | Keep for clean English; not the Arabic default |
| PaddleOCR-VL 1.6 | 20.0% | 70.3% | 7.7 s | Faster vision option |
| Arabic-Qwen3.5-OCR-v4 | Incomplete/repetitive | Incomplete | 134 s | Rejected |
| OpenITI apt + layout | 86.7% | 100% | 5.9 s | Crop segmentation fragmented; rejected for this workflow |
| Qari, NF4 inference | 13.5% | 60.8% | 68.2 s | Lower-memory detailed option |
| Qari, merged BF16 computation | 14.6% | 62.2% | 33.2 s | Speed optimization when GPU memory permits |

Word error can exceed 100% because inserted words also count. These results still show **substantial word-level errors**. One small passage does not establish accuracy on the entire book, unseen PDFs, handwriting or exact vocalization. Text remains unreviewed until a person checks it.

Full-page tests also used pages 10, 15 and 20. OpenITI's full-page result was better than its cropped result, but still contained many mistakes; its layout pipeline was not dependable enough on this scan. Higher-resolution Paddle input and grayscale preprocessing gave modest gains (about 18% character error on the crop); whitening/binarizing did not establish a better default. Qari's full-page 15 result was materially more legible, while retaining errors. No reference text or known book transcription was supplied during inference.

A separate merge back into four-bit weights was rejected: it was faster on the crop (44 s) but increased character error to 24.3%. The normal service retains the more accurate unmerged NF4 path when there is insufficient memory for BF16 computation.

## Research and selection

- [Qari's model card and paper](https://huggingface.co/NAMAA-Space/Qari-OCR-0.2.2.1-VL-2B-Instruct): an Arabic OCR adaptation of Qwen2-VL, trained with diacritized text. Its published scores are not our project's scores.
- [PaddleOCR-VL 1.6](https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.6): a compact multilingual recognizer. We use Transformers recognition, not the publisher's complete page-layout parser or its benchmark pipeline.
- [OpenITI's Arabic-script print models](https://github.com/OpenITI/AOCP_print_models) and [Kraken](https://kraken.re/main/index.html): directly evaluated in a separate experimental environment. Useful research direction, but results on this particular printing were inconsistent.
- [Arabic PP-OCRv5 line recognition](https://huggingface.co/PaddlePaddle/arabic_PP-OCRv5_mobile_rec) and [Surya](https://github.com/datalab-to/surya): researched, not benchmarked here.
- [Falcon's Arabic announcement](https://huggingface.co/blog/tiiuae/falcon-ocr-arabic): promising reported results, but we did not find a downloadable Arabic checkpoint and did not integrate its playground.

## Implemented behavior

- Digital pages retain embedded text. Arabic/mixed scans use Qari; English scans use Tesseract. **Extraction & exports → Scan recognition** offers detailed Qari, faster PaddleOCR, or explicit legacy Tesseract.
- Everything runs on this computer. Model loading uses local files only. Original PDFs remain unchanged.
- Page records store engine, model revision and processing time. Vision models do not receive a made-up confidence percentage. Tesseract confidence is labeled as an engine score, not accuracy.
- Reprocess one page or all untouched scan pages. Reviewed pages and saved manual corrections are protected. Previous OCR versions remain in history. Failed, timed-out or repetitive generation keeps earlier text.
- Two bounded document workers allow a digital/English import to progress while one long Arabic GPU book runs. PDFium calls and GPU model calls remain separately serialized.
- Pause is checked during generation. Resume preserves the engine choice, skips completed pages from that model and upgrades remaining older OCR pages. Current-page progress remains visible during upgrades.
- Qari and VoiceTut share a model lock and evict the idle model before loading the other. Cached speech can replay without evicting OCR. Real OCR → VoiceTut → OCR handoff is exercised by the integration tool.
- Qari defaults to NF4 storage/inference on constrained memory. When sufficient GPU memory is available, the service dequantizes the same pinned weights and merges the adapter for faster computation. This does not restore information lost in quantization.
- Short recognition on decorated pages triggers a two-region retry, split near a horizontal gap. The model never receives the previous text as a prompt. A very short replacement for a previously substantial extraction is flagged and keeps the earlier text. This is a coverage safeguard, not an accuracy score.
- Generation is bounded to 4,096 new tokens and approximately 180 seconds, with repetition detection. Physical input pixel bounds protect against oversized PDF renders. Dense/complex pages can still need retry or manual transcription.

## Setup and provenance

On this already-configured Windows workspace, the models are installed. Elsewhere, first install the local PyTorch/VoiceTut environment, then run:

```powershell
powershell -ExecutionPolicy Bypass -File tools/setup-ocr.ps1
# Optional faster vision model:
powershell -ExecutionPolicy Bypass -File tools/setup-ocr.ps1 -Model paddle
```

Qari adds approximately 2.6 GB of model downloads. The downloader resumes ranges and verifies LFS SHA-256 hashes. Model cards/licenses are retained locally. Tested hardware: RTX 3060 Laptop, 6 GB; Windows/Python 3.12. Qari's CUDA execution is tested; CPU-only users can choose PaddleOCR or Tesseract.

Pinned revisions:

- Qari adapter: `6a3fe1f00c3d358674b74d07f9d54764f84ac8f2`
- Quantized Qwen2-VL base: `2995340fa3f9bdad892c9dcead519b1165acdb14`
- PaddleOCR-VL: `c5630abae1d940eafe0697512a0325494b02ab42`
- Experimental OpenITI models: `60a41701309eef77696a719ae73c1f8625a64a80`

Transformers 5 renamed the Qwen2-VL modules. Both quantization exclusions and adapter keys are mapped to those names; otherwise some layers fail to load correctly. Runtime options: `MIDAD_OCR_PROVIDER=paddle` changes the default vision model; `MIDAD_OCR_COMPUTE=nf4` or `merged` overrides Qari's automatic memory choice.

[Open the self-contained before/after report](artifacts/ocr-comparison-0.7.html). It includes the source crop, actual model output and all measured candidates.

## Reproduce and review

`tools/prepare_ocr_benchmark.py` renders the unchanged bundled PDF and evaluation crop. `tools/evaluate_ocr.py` runs actual model inference; `tools/score_ocr.py` writes normalized edit distances to `artifacts/ocr-comparison-0.7.json`. The reference in `tests/ocr_reference.json` is evaluation-only. Kraken/OpenITI evaluation requires its separate environment and published models; it is not a production dependency.

The next quality milestone is a larger independently checked Arabic evaluation set, including faint print, marginalia and unfamiliar books, followed by better recognition or domain adaptation, word coordinates and side-by-side correction.
