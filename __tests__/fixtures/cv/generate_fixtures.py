import hashlib
import os
import shutil
import struct
import subprocess
import sys
import tempfile
import zipfile
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
CANARY = "CANARY-7f3c"
FIXED_ZIP_TIME = (2026, 1, 1, 0, 0, 0)
DOCUMENT_ID = bytes.fromhex("0123456789abcdef0123456789abcdef")
PDF_PADDING = bytes.fromhex(
    "28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a"
)
USER_PASSWORD = b"fixture-password"
OWNER_PASSWORD = b"fixture-owner"
PERMISSIONS = -44

CV_LINES = [
    "Alex Example - Backend Engineer",
    f"Reference {CANARY}",
    "Summary: synthetic test CV for BuzzScout fixtures only.",
    "Experience: Backend Engineer at Example Ltd, London, 2021 to 2025.",
    "Built TypeScript and Node.js services backed by PostgreSQL.",
    "Designed REST APIs, background workers and observability dashboards.",
    "Skills: TypeScript, Node.js, PostgreSQL, Docker, AWS, Terraform.",
    "Education: BSc Computer Science, Example University, 2017 to 2020.",
]


def pdf_escape(text):
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def text_stream(lines, size=11, leading=14):
    parts = [f"BT /F1 {size} Tf {leading} TL 50 780 Td"]
    for line in lines:
        parts.append(f"({pdf_escape(line)}) Tj T*")
    parts.append("ET")
    return "\n".join(parts).encode("latin-1")


def rc4(key, data):
    state = list(range(256))
    j = 0
    for i in range(256):
        j = (j + state[i] + key[i % len(key)]) % 256
        state[i], state[j] = state[j], state[i]
    out = bytearray()
    i = j = 0
    for byte in data:
        i = (i + 1) % 256
        j = (j + state[i]) % 256
        state[i], state[j] = state[j], state[i]
        out.append(byte ^ state[(state[i] + state[j]) % 256])
    return bytes(out)


def padded(password):
    return (password + PDF_PADDING)[:32]


def encryption_values():
    owner_key = hashlib.md5(padded(OWNER_PASSWORD)).digest()[:5]
    owner_value = rc4(owner_key, padded(USER_PASSWORD))
    file_key = hashlib.md5(
        padded(USER_PASSWORD)
        + owner_value
        + struct.pack("<i", PERMISSIONS)
        + DOCUMENT_ID
    ).digest()[:5]
    user_value = rc4(file_key, PDF_PADDING)
    return file_key, owner_value, user_value


def object_key(file_key, number):
    material = file_key + struct.pack("<I", number)[:3] + b"\x00\x00"
    return hashlib.md5(material).digest()[: len(file_key) + 5]


def build_pdf(pages, image=None, encrypt=False):
    objects = {}
    file_key = None
    if encrypt:
        file_key, owner_value, user_value = encryption_values()

    def stream(number, header, data):
        if file_key is not None:
            data = rc4(object_key(file_key, number), data)
        return (
            header.encode("latin-1")
            + f" /Length {len(data)} >>\nstream\n".encode("latin-1")
            + data
            + b"\nendstream"
        )

    page_numbers = []
    next_number = 4
    image_number = None
    if image is not None:
        image_number = next_number
        next_number += 1
        width, height, pixels = image
        objects[image_number] = stream(
            image_number,
            f"<< /Type /XObject /Subtype /Image /Width {width} /Height {height}"
            " /ColorSpace /DeviceGray /BitsPerComponent 8",
            pixels,
        )

    for content in pages:
        content_number = next_number
        page_number = next_number + 1
        next_number += 2
        objects[content_number] = stream(content_number, "<<", content)
        resources = "/Font << /F1 3 0 R >>"
        if image_number is not None:
            resources += f" /XObject << /Im1 {image_number} 0 R >>"
        objects[page_number] = (
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842]"
            f" /Resources << {resources} >> /Contents {content_number} 0 R >>"
        ).encode("latin-1")
        page_numbers.append(page_number)

    objects[1] = b"<< /Type /Catalog /Pages 2 0 R >>"
    kids = " ".join(f"{number} 0 R" for number in page_numbers)
    objects[2] = (
        f"<< /Type /Pages /Kids [{kids}] /Count {len(page_numbers)} >>"
    ).encode("latin-1")
    objects[3] = (
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica"
        b" /Encoding /WinAnsiEncoding >>"
    )

    trailer_extra = ""
    if file_key is not None:
        encrypt_number = next_number
        next_number += 1
        objects[encrypt_number] = (
            b"<< /Filter /Standard /V 1 /R 2 /O <"
            + owner_value.hex().encode()
            + b"> /U <"
            + user_value.hex().encode()
            + b"> /P "
            + str(PERMISSIONS).encode()
            + b" >>"
        )
        trailer_extra = f" /Encrypt {encrypt_number} 0 R"

    output = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = {}
    for number in sorted(objects):
        offsets[number] = len(output)
        output += f"{number} 0 obj\n".encode() + objects[number] + b"\nendobj\n"
    xref_offset = len(output)
    size = max(objects) + 1
    output += f"xref\n0 {size}\n0000000000 65535 f \n".encode()
    for number in range(1, size):
        output += f"{offsets[number]:010d} 00000 n \n".encode()
    identifier = DOCUMENT_ID.hex()
    output += (
        f"trailer\n<< /Size {size} /Root 1 0 R{trailer_extra}"
        f" /ID [<{identifier}> <{identifier}>] >>\n"
        f"startxref\n{xref_offset}\n%%EOF\n"
    ).encode()
    return bytes(output)


CONTENT_TYPES = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    '<Default Extension="xml" ContentType="application/xml"/>'
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    "</Types>"
)
ROOT_RELS = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
    "</Relationships>"
)


def document_xml(lines):
    paragraphs = "".join(
        f"<w:p><w:r><w:t xml:space=\"preserve\">{line}</w:t></w:r></w:p>"
        for line in lines
    )
    return (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        f"<w:body>{paragraphs}</w:body></w:document>"
    )


def write_zip(path, entries):
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for name, data in entries:
            info = zipfile.ZipInfo(name, FIXED_ZIP_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, data)


MESSY_DOCX_LINES = (
    ["", "   Senior      Backend      Engineer   ", "", "", ""] + CV_LINES + ["", "", ""]
)


def docx_entries(lines):
    return [
        ("[Content_Types].xml", CONTENT_TYPES),
        ("_rels/.rels", ROOT_RELS),
        ("word/document.xml", document_xml(lines)),
    ]


def write_encrypted_docx(path, lines):
    workdir = tempfile.mkdtemp()
    try:
        for name, data in docx_entries(lines):
            target = os.path.join(workdir, name)
            os.makedirs(os.path.dirname(target), exist_ok=True)
            with open(target, "w", encoding="utf-8") as handle:
                handle.write(data)
        if os.path.exists(path):
            os.remove(path)
        subprocess.run(
            ["zip", "-q", "-X", "-P", USER_PASSWORD.decode(), path,
             "[Content_Types].xml", "_rels/.rels", "word/document.xml"],
            cwd=workdir,
            check=True,
        )
    finally:
        shutil.rmtree(workdir)


def png_bytes():
    def chunk(kind, data):
        return (
            struct.pack(">I", len(data))
            + kind
            + data
            + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
        )

    header = struct.pack(">IIBBBBB", 1, 1, 8, 0, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(b"\x00\x80"))
        + chunk(b"IEND", b"")
    )


def long_text_pages():
    pages = []
    for page in range(5):
        lines = [f"Page {page + 1} {CANARY}"]
        for line in range(58):
            lines.append(
                f"Line {line:02d} delivered TypeScript services, PostgreSQL schemas and AWS infrastructure work."
            )
        pages.append(text_stream(lines, size=8, leading=12))
    return pages


def write_lying_zip_bomb(path):
    write_zip(
        path,
        [
            ("[Content_Types].xml", CONTENT_TYPES),
            ("_rels/.rels", ROOT_RELS),
            ("word/document.xml", document_xml(CV_LINES) + " " * (300 * 1024 * 1024)),
        ],
    )
    data = bytearray(open(path, "rb").read())
    offset = data.find(b"PK\x01\x02")
    while offset >= 0:
        name_length = struct.unpack_from("<H", data, offset + 28)[0]
        name = bytes(data[offset + 46 : offset + 46 + name_length])
        if name == b"word/document.xml":
            struct.pack_into("<I", data, offset + 24, 1000)
        offset = data.find(b"PK\x01\x02", offset + 4)
    with open(path, "wb") as handle:
        handle.write(data)


def pdf_bomb():
    unit = b"BT /F1 12 Tf 72 700 Td (AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA) Tj ET\n"
    content = zlib.compress(unit * ((64 * 1024 * 1024) // len(unit)), 9)
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
        b"/Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
        b"<< /Length %d /Filter /FlateDecode >>\nstream\n" % len(content)
        + content
        + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for number, body in enumerate(objects, 1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % number + body + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    for offset in offsets:
        out += b"%010d 00000 n \n" % offset
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (
        len(objects) + 1,
        xref,
    )
    return bytes(out)


def compound_file(stream_names):
    signature = bytes.fromhex("d0cf11e0a1b11ae1")
    header = signature + bytes(512 - len(signature))
    directory = bytearray()
    for name in ["Root Entry"] + stream_names:
        encoded = name.encode("utf-16-le")
        entry = bytearray(128)
        entry[: len(encoded)] = encoded
        struct.pack_into("<H", entry, 64, len(encoded) + 2)
        directory += entry
    return header + bytes(directory) + bytes(512 - len(directory) % 512)


def write(name, data):
    with open(os.path.join(HERE, name), "wb") as handle:
        handle.write(data)


def main():
    write("text-cv.pdf", build_pdf([text_stream(CV_LINES)]))
    write("encrypted-cv.pdf", build_pdf([text_stream(CV_LINES)], encrypt=True))
    scan_pixels = bytes((x * 31 + y * 17) % 256 for y in range(16) for x in range(16))
    write(
        "scanned-cv.pdf",
        build_pdf([b"q 400 0 0 400 100 300 cm /Im1 Do Q"], image=(16, 16, scan_pixels)),
    )
    eleven_pages = []
    for page in range(11):
        eleven_pages.append(text_stream([f"Page {page + 1}"] + CV_LINES))
    write("eleven-pages-cv.pdf", build_pdf(eleven_pages))
    write("long-text-cv.pdf", build_pdf(long_text_pages()))
    write_zip(os.path.join(HERE, "text-cv.docx"), docx_entries(MESSY_DOCX_LINES))
    write_zip(
        os.path.join(HERE, "corrupt-cv.docx"),
        [
            ("[Content_Types].xml", CONTENT_TYPES),
            ("_rels/.rels", ROOT_RELS),
            ("word/document.xml", "<w:document><w:body><w:p>" + CANARY),
        ],
    )
    write_zip(os.path.join(HERE, "empty-cv.docx"), docx_entries([]))
    write_encrypted_docx(os.path.join(HERE, "encrypted-cv.docx"), CV_LINES)
    write_zip(
        os.path.join(HERE, "not-a-docx.zip"),
        [("notes.txt", "\n".join(CV_LINES))],
    )
    write_zip(
        os.path.join(HERE, "zip-bomb.docx"),
        [
            ("[Content_Types].xml", CONTENT_TYPES),
            ("_rels/.rels", ROOT_RELS),
            ("word/document.xml", " " * (25 * 1024 * 1024)),
        ],
    )
    write("image-named.pdf", png_bytes())
    write_lying_zip_bomb(os.path.join(HERE, "lying-zip-bomb.docx"))
    write("pdf-bomb.pdf", pdf_bomb())
    write(
        "encrypted-word.docx",
        compound_file(["EncryptionInfo", "EncryptedPackage", "DataSpaces"]),
    )
    write("legacy-cv.doc", compound_file(["WordDocument", "1Table"]))


if __name__ == "__main__":
    sys.exit(main())
