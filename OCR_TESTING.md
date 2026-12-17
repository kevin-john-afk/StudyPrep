# Picture text-reading test (OCR)

**Run date:** 2026-11-26  
**In plain language:** StudyPrep can try to read words from a picture on your device. A small test found it often misread handwriting: it got about 22% of the words right. Treat the result as a rough starting point, check it against the picture, and correct mistakes. Typing the words yourself is recommended for handwriting. The original picture is not sent to Gemini.

**Purpose:** measure the browser's picture-reading feature on real handwritten note photos and choose a safe default for image imports. OCR is the technical name for reading text from an image.

## Setup and privacy

- Browser OCR engine: Tesseract.js `7.0.0`, English `4.0.0_best_int` model, LSTM engine (OEM 1), default page segmentation.
- During the OCR smoke test, the exported app loaded its worker, a WASM core, and the compressed English model from its own origin. The selected image was processed in Chromium; no OCR/model request went to a third-party origin.
- Image fixtures were downloaded temporarily for testing and are not included in this repository.

## Real handwritten samples

The three photos below are from the GNHK English handwriting test split, CC BY 4.0, by Alex W. C. Lee, Jonathan Chung, and Marco Lee (ICDAR 2021). The IDs and references were taken from the public [ScanPilot handwriting benchmark manifest](https://github.com/ScanPilot/handwriting-ocr-benchmark/blob/main/data/manifest.jsonl); the underlying dataset is [GoodNotes GNHK](https://github.com/GoodNotes/GNHK-dataset).

| Sample           | Reference excerpt                                           | Tesseract output excerpt                              | Result                           |
| ---------------- | ----------------------------------------------------------- | ----------------------------------------------------- | -------------------------------- |
| `eng_AF_010.jpg` | “Did I tell you that you are awesome just the way you are…” | “f Pd tell {ou that Fut a an y / Just ‘ha AN NA ave…” | Mostly unreadable; confidence 38 |
| `eng_AF_011.jpg` | “Life without Liberty is / Like a Body without spirit…”     | “os without Ciberss (WS / & ke On bo…”                | Mostly unreadable; confidence 35 |
| `eng_AF_016.jpg` | “The hardship of living in the Nigeria…”                    | “The heuwd ship ol hing n —{he Nig…”                  | Mostly unreadable; confidence 46 |

A simple case-insensitive alphanumeric token-overlap check matched **13 of 57 reference words** across these samples (60 output tokens; approximately 22% token F1). This is a small exploratory sample, not a statistically representative benchmark, but it is not good enough to present browser Tesseract as reliable handwriting transcription.

An independent benchmark on 172 GNHK handwritten pages reports 13.1% word F1 for Tesseract 5.5.1, also indicating that general-purpose Tesseract is poorly suited to handwritten notes. See the [benchmark results and methodology](https://www.scanpilot.ai/research/handwriting-ocr-benchmark/) and its [open data/code](https://github.com/ScanPilot/handwriting-ocr-benchmark). The benchmark is published by a company whose product was one of the systems tested, so consider that disclosure when interpreting the comparison.

## Other model experiments (not shipped)

- A local TrOCR pilot (`Xenova/trocr-small-handwritten`) was run on six line crops from `eng_AF_010.jpg`. It returned unrelated or gibberish text, so the dependency was removed and the model was not integrated.
- PaddleOCR.js `0.4.2` was tried in Chromium with its PP-OCRv5 models and ONNX Runtime Web assets served locally. The browser tab crashed during initialization/inference before producing a result. The SDK, models, and dependencies were not retained. This one container smoke test is not a general performance benchmark, but it did not establish a safe, reliable replacement.
- No generative AI or cloud OCR provider was added.

## Current behavior and verification

- Web picture imports show the image and an empty text box so the user can type first. This avoids showing weak handwriting reading as if it were correct. The optional button is **Try automatic text reading**; the result stays editable and is marked as a first try. If the user has typed text, they must clear it before trying again, so it is not silently replaced.
- The web import check verifies that pictures are not read automatically, optional reading files load from the app itself, and corrected text carries through to previews and saved notes. It also checks that the app prevents edits while reading/saving, ignores old results after leaving the screen, and saves a study pack on the first press. No third-party picture-reading request is expected.
- After the user changes the text, they can update the preview. Saving always uses the latest text.
- A synthetic printed-text PNG was recognized exactly in a prior smoke test (95% Tesseract confidence). This verifies only a basic printed-text OCR path, not handwriting quality.
- Browser PDF import extracted text from a generated one-page fixture after PDF.js's web bundle was made parseable by Expo's classic script bundle.
- Android and Apple Expo autolinking and Expo prebuild succeeded with the native OCR module. Native compilation, device runtime, and native handwriting accuracy were **not** tested in this environment.

## Conclusion

Automatic picture reading happens on the device and can be edited, but handwriting is still difficult to read correctly. On the web, users type first and can optionally choose **Try automatic text reading**. On iOS and Android, picture reading is enabled, but handwriting accuracy has not been checked. Test with representative pictures before describing handwriting reading as reliable.
