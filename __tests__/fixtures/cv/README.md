# CV fixtures

Synthetic files for the CV import tests (T22.14). No real person's data. Every file with readable text carries the canary `CANARY-7f3c`, so the leak tests can prove that no CV text reaches a log or the disk.

All files are written by `generate_fixtures.py` with the Python 3 standard library and the macOS/Info-ZIP `zip` command (used only for the password ZIP). Regenerate them with:

```sh
cd __tests__/fixtures/cv
python3 -I generate_fixtures.py
```

The output is byte-for-byte reproducible except `encrypted-cv.docx`, because `zip -P` uses a random encryption header.

| File                  | What it is                                                                                                      | How it is made                                                              |
| --------------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `text-cv.pdf`         | One-page PDF 1.4 with a Helvetica text layer, about 380 non-whitespace characters                               | Hand-written PDF objects and xref table, uncompressed content stream        |
| `encrypted-cv.pdf`    | The same page behind a user password (`fixture-password`)                                                       | PDF Standard security handler V1 R2 (40-bit RC4), computed in the script    |
| `scanned-cv.pdf`      | One page with a 16 x 16 grey image and no text layer                                                            | Image XObject drawn with `Do`, no `BT`/`ET` text                            |
| `eleven-pages-cv.pdf` | Eleven text pages (one more than `MAX_PDF_PAGES`)                                                               | Same writer, eleven page objects                                            |
| `long-text-cv.pdf`    | Five dense text pages, about 27,000 characters (over `MAX_CV_TEXT_CHARS`)                                       | Same writer, 8 pt text                                                      |
| `text-cv.docx`        | Minimal WordprocessingML package with the CV text, a paragraph with runs of spaces and several empty paragraphs | Python `zipfile`: `[Content_Types].xml`, `_rels/.rels`, `word/document.xml` |
| `empty-cv.docx`       | The same package with an empty body                                                                             | Python `zipfile`                                                            |
| `corrupt-cv.docx`     | A package whose `word/document.xml` is truncated XML                                                            | Python `zipfile`                                                            |
| `encrypted-cv.docx`   | The CV package as a password ZIP (general purpose flag bit 0 set)                                               | `zip -X -P fixture-password`                                                |
| `zip-bomb.docx`       | A DOCX-shaped ZIP whose `word/document.xml` declares 25 MiB uncompressed (about 26 KB on disk)                  | Python `zipfile` with 25 MiB of spaces at deflate level 9                   |
| `lying-zip-bomb.docx` | A DOCX-shaped ZIP whose `word/document.xml` inflates to 300 MiB but whose central directory declares 1000 bytes | Python `zipfile`, then the central-directory size patched with `struct`     |
| `pdf-bomb.pdf`        | One page whose FlateDecode content stream inflates to 64 MiB of `Tj` text (about 200 KB on disk)                | Hand-written PDF objects with a `zlib`-compressed content stream            |
| `encrypted-word.docx` | The shape of a password-protected Word file: an OLE compound file with `EncryptionInfo` and `EncryptedPackage`  | Compound-file header and UTF-16 directory entries written with `struct`     |
| `legacy-cv.doc`       | An OLE compound file with a `WordDocument` stream and no encryption streams (a legacy .doc)                     | The same writer                                                             |
| `not-a-docx.zip`      | A ZIP holding only `notes.txt`                                                                                  | Python `zipfile`                                                            |
| `image-named.pdf`     | A 1 x 1 PNG with a `.pdf` name                                                                                  | PNG chunks written with `struct` and `zlib`                                 |

The oversized upload and other byte-level cases are generated inside the tests. The PDFs were checked with macOS PDFKit (page count, text, and that `encrypted-cv.pdf` is locked and opens with its password) and `text-cv.docx` with `textutil`.

A real Word password-protected document is an OLE compound file rather than a ZIP. `encrypted-word.docx` has that shape (signature and directory entry names only, no real encrypted payload); `encrypted-cv.docx` covers the encrypted-ZIP case.
