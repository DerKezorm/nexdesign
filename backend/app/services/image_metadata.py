"""An image file without what its camera or program wrote into it: place, time, device, author.

The pixels, the colour profile and everything a browser needs to draw them stay byte for byte; nothing is encoded
again. A guest behind a link gets images this way: a photo says where it was taken.
"""

from __future__ import annotations

import re
import struct

#: The next marker in the pixel data of a JPEG: ``FF 00`` is a pixel byte, ``FF D0`` to ``FF D7`` restart points.
_JPEG_MARKER = re.compile(rb"\xff[^\x00\xd0-\xd7\xff]")
#: JPEG segments that stay besides those for decoding: JFIF, the colour profile and Adobe's kind of colours.
_JPEG_KEPT = {0xE0: b"JFIF\0", 0xE2: b"ICC_PROFILE\0", 0xEE: b"Adobe"}
_PNG_DROPPED = {b"eXIf", b"tEXt", b"zTXt", b"iTXt", b"tIME"}
_WEBP_DROPPED = {b"EXIF", b"XMP "}
_WEBP_FLAGS = 0x08 | 0x04  # "has EXIF" and "has XMP" in VP8X


def without(data: bytes) -> bytes:
    """``data`` without its metadata; raises ``ValueError`` when the file is not built as its kind says."""
    try:
        if data.startswith(b"\xff\xd8"):
            return _jpeg(data)
        if data.startswith(b"\x89PNG\r\n\x1a\n"):
            return _png(data)
        if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
            return _webp(data)
    except (IndexError, struct.error) as exc:
        raise ValueError("The file ends too early.") from exc
    raise ValueError("Not a JPEG, PNG or WebP.")


def jpeg_frame(data: bytes) -> int | None:
    """The marker that says how a JPEG is compressed (``0xC0`` to ``0xCF``), or ``None`` when there is none."""
    at = 2
    while at + 4 <= len(data) and data[at] == 0xFF:
        marker = data[at + 1]
        if marker == 0xFF:
            at += 1
            continue
        if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
            return marker
        if marker in (0xD9, 0xDA):
            return None
        at += 2 + struct.unpack_from(">H", data, at + 2)[0]
    return None


def _jpeg(data: bytes) -> bytes:
    out = [data[:2]]
    at = 2
    while True:
        if data[at] != 0xFF:
            raise ValueError("No JPEG marker where one belongs.")
        marker = data[at + 1]
        if marker == 0xFF:
            at += 1
            continue
        if marker == 0xD9:
            # Phones put more images behind the end, each with metadata of its own.
            return b"".join((*out, b"\xff\xd9"))
        end = at + 2 + struct.unpack_from(">H", data, at + 2)[0]
        if marker == 0xDA:
            found = _JPEG_MARKER.search(data, end)
            end = found.start() if found else len(data)
        if 0xE0 <= marker <= 0xEF:
            keep = marker in _JPEG_KEPT and data.startswith(_JPEG_KEPT[marker], at + 4)
        else:
            keep = marker != 0xFE
        if keep:
            out.append(data[at:end])
        at = end


def _png(data: bytes) -> bytes:
    out = [data[:8]]
    at = 8
    while True:
        length = struct.unpack_from(">I", data, at)[0]
        kind = data[at + 4:at + 8]
        end = at + 12 + length
        if kind not in _PNG_DROPPED:
            out.append(data[at:end])
        if kind == b"IEND":
            return b"".join(out)
        at = end


def _webp(data: bytes) -> bytes:
    out = []
    at = 12
    end_of_file = min(len(data), 8 + struct.unpack_from("<I", data, 4)[0])
    while at + 8 <= end_of_file:
        kind = data[at:at + 4]
        length = struct.unpack_from("<I", data, at + 4)[0]
        end = at + 8 + length + length % 2
        if kind == b"VP8X":
            out.append(data[at:at + 8] + bytes((data[at + 8] & ~_WEBP_FLAGS,)) + data[at + 9:end])
        elif kind not in _WEBP_DROPPED:
            out.append(data[at:end])
        at = end
    body = b"".join(out)
    return b"RIFF" + struct.pack("<I", 4 + len(body)) + b"WEBP" + body
