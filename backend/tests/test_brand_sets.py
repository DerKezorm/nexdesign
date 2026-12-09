"""Brand sets: the server's half (contents, rights, uploaded fonts, the trash, designs that keep what they
took)."""

from __future__ import annotations

import io
import json
import zipfile
from datetime import timedelta

from fastapi.testclient import TestClient
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from PIL import Image

from app.db import SessionLocal
from app.models import Account, utcnow
from app.models_brands import BrandSet
from app.services import brands
from tests.conftest import PASSWORD, make_account, new_client


def font_file(family: str = "VereinSans", style: str = "Regular", weight: int = 400, italic: bool = False, *,
              cff: bool = False, flavor: str | None = None) -> bytes:
    """A tiny real font with one letter."""
    builder = FontBuilder(1000, isTTF=not cff)
    builder.setupGlyphOrder([".notdef", "A"])
    builder.setupCharacterMap({65: "A"})
    if cff:
        pen = T2CharStringPen(600, None)
        pen.moveTo((0, 0)), pen.lineTo((500, 0)), pen.lineTo((250, 700)), pen.closePath()
        glyph = pen.getCharString()
        builder.setupCFF(f"{family}-{style}", {"FullName": f"{family} {style}"}, {".notdef": glyph, "A": glyph}, {})
    else:
        pen = TTGlyphPen(None)
        pen.moveTo((0, 0)), pen.lineTo((500, 0)), pen.lineTo((250, 700)), pen.closePath()
        glyph = pen.glyph()
        builder.setupGlyf({".notdef": glyph, "A": glyph})
    builder.setupHorizontalMetrics({".notdef": (600, 0), "A": (600, 0)})
    builder.setupHorizontalHeader(ascent=800, descent=-200)
    builder.setupNameTable({"familyName": family, "styleName": style})
    builder.setupOS2(usWeightClass=weight, fsSelection=(1 if italic else 0) | (0x20 if weight >= 700 else 0)
                     | (0x40 if weight < 700 and not italic else 0))
    builder.setupPost()
    if flavor:
        builder.font.flavor = flavor
    out = io.BytesIO()
    builder.save(out)
    return out.getvalue()


def _png() -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (40, 30), (200, 30, 30)).save(out, "PNG")
    return out.getvalue()


def _set(client: TestClient, name: str = "Verein") -> dict:
    made = client.post("/api/brands", json={"name": name})
    assert made.status_code == 201, made.text
    return made.json()


def _add(client: TestClient, brand: str, kind: str, value: str) -> dict:
    answer = client.post(f"/api/brands/{brand}/items", json={"kind": kind, "value": value})
    assert answer.status_code == 200, answer.text
    return answer.json()


def _font(client: TestClient, brand: str, data: bytes, name: str):
    return client.post(f"/api/brands/{brand}/fonts", content=data, headers={"X-File-Name": name})


def _share(client: TestClient, brand: str, person: Account, level: str) -> None:
    answer = client.put(f"/api/sharing/brand/{brand}/people/{person.id}", json={"level": level})
    assert answer.status_code == 200, answer.text


def _design_with(client: TestClient, family: str, color: str, image: str) -> str:
    made = client.post("/api/designs", json={"name": "Plakat", "format_key": "flyer-a5"}).json()
    doc = client.get(f"/api/designs/{made['id']}").json()["document"]
    doc["pages"][0]["elements"] = [
        {"id": "t1", "type": "text", "x": 10, "y": 10, "width": 200, "height": 40, "rotation": 0,
         "text": "Sommerfest", "font": family, "size": 24, "color": color},
        {"id": "i1", "type": "image", "x": 10, "y": 80, "width": 100, "height": 80, "rotation": 0, "image": image},
    ]
    saved = client.put(f"/api/designs/{made['id']}/document", json={"document": doc})
    assert saved.status_code == 200, saved.text
    return made["id"]


def test_contents_change_at_once_and_stand_once(client: TestClient, operator: Account) -> None:
    made = _set(client, "  <b>Verein</b> 🎉  ")
    assert made["name"] == "<b>Verein</b> 🎉" and made["own"] and made["level"] == "owner"
    assert client.post("/api/brands", json={"name": "   "}).json()["detail"]["code"] == "name_empty"
    _set(client, "<b>Verein</b> 🎉")  # two sets may have the same name
    brand = made["id"]
    logo = client.post("/api/images", content=_png(), headers={"X-File-Name": "logo.png"}).json()["id"]
    _add(client, brand, "logo", logo)
    _add(client, brand, "color", "#7C2D12")
    _add(client, brand, "color", "#7c2d12")  # the same colour again
    _add(client, brand, "font", "Fraunces")
    seen = _add(client, brand, "font", "Fraunces")
    assert [color["value"] for color in seen["colors"]] == ["#7c2d12"]
    assert [font["family"] for font in seen["fonts"]] == ["Fraunces"] and seen["fonts"][0]["source"] == "google"
    assert [entry["image"] for entry in seen["logos"]] == [logo]
    bad = client.post(f"/api/brands/{brand}/items", json={"kind": "color", "value": "rot"})
    assert bad.status_code == 422
    # A role per font.
    role = client.put(f"/api/brands/{brand}/items/{seen['fonts'][0]['id']}/role", json={"role": "heading"})
    assert role.json()["fonts"][0]["role"] == "heading"
    assert client.put(f"/api/brands/{brand}/items/{seen['fonts'][0]['id']}/role",
                      json={"role": "title"}).status_code == 422
    renamed = client.put(f"/api/brands/{brand}/name", json={"name": "Sportverein"}).json()
    assert renamed["name"] == "Sportverein"
    gone = client.delete(f"/api/brands/{brand}/items/{seen['colors'][0]['id']}").json()
    assert gone["colors"] == []
    # Removing what is already gone is no error.
    assert client.delete(f"/api/brands/{brand}/items/{seen['colors'][0]['id']}").status_code == 200
    assert client.get(f"/api/brands/{brand}").json()["name"] == "Sportverein"
    assert client.get("/api/folders").json()["brands"] == 2


def test_fonts_join_their_family_and_odd_files_are_refused(
        client: TestClient, operator: Account) -> None:
    brand = _set(client)["id"]
    regular = _font(client, brand, font_file(cff=True), "VereinSans.otf")
    assert regular.status_code == 200, regular.text
    bold = _font(client, brand, font_file(style="Bold", weight=700), "VereinSans-Bold.ttf")
    italic = _font(client, brand, font_file(style="Italic", italic=True, flavor="woff2"), "VereinSans-Italic.woff2")
    assert bold.status_code == 200 and italic.status_code == 200, italic.text
    again = _font(client, brand, font_file(cff=True), "kopie.otf").json()  # the same font again
    assert len(again["fonts"]) == 1
    font = again["fonts"][0]
    assert font["source"] == "upload" and font["name"] == "VereinSans" and font["cuts"] == 3
    assert font["file_name"] == "VereinSans.otf" and font["family"].startswith("nd-")
    renamed = client.put(f"/api/brands/{brand}/items/{font['id']}/name", json={"name": " Vereinsschrift "}).json()
    assert renamed["fonts"][0]["name"] == "Vereinsschrift"
    faces = client.get("/api/fonts/faces", params={"family": font["family"]}).json()["faces"]
    assert sorted((face["weight"], face["style"]) for face in faces) == [(400, "italic"), (400, "normal"),
                                                                       (700, "normal")]
    file = client.get(faces[0]["url"])
    assert file.status_code == 200 and file.headers["content-type"] in ("font/otf", "font/ttf", "font/woff2")
    assert client.get("/api/fonts").json()["uploaded"] == [
        {"family": font["family"], "name": "Vereinsschrift", "file_name": "VereinSans.otf"}]
    # A picture called .otf, a TTC, a WOFF (1) and a file over 20 MB stay out; the set is unchanged.
    collection = b"ttcf" + font_file()[4:]
    for data, name in ((_png(), "bild.otf"), (collection, "familie.ttc"), (font_file(flavor="woff"), "alt.woff"),
                       (b"\x00\x01\x00\x00" + b"0" * (20 * 1024 * 1024), "riesig.ttf")):
        refused = _font(client, brand, data, name)
        assert refused.status_code in (413, 422), name
        if refused.status_code == 422:
            assert refused.json()["detail"] == {**refused.json()["detail"], "code": "font_refused", "name": name}
    assert len(client.get(f"/api/brands/{brand}").json()["fonts"]) == 1
    # 20 MB go (a real font padded with a table nobody reads).
    big = font_file(family="Gross")
    padded = big + b"\0" * (20 * 1024 * 1024 - len(big))
    assert len(padded) == 20 * 1024 * 1024
    assert _font(client, brand, padded, "gross.ttf").status_code == 200
    assert _font(client, brand, padded + b"\0", "zu-gross.ttf").json()["detail"]["code"] == "font_refused"


def test_read_uses_edit_changes_only_the_owner_shares_and_deletes(
        client: TestClient, operator: Account) -> None:
    anna, ben = make_account("anna"), make_account("ben")
    brand = _set(client)["id"]
    _add(client, brand, "color", "#112233")
    _share(client, brand, anna, "read")
    _share(client, brand, ben, "edit")
    assert client.get(f"/api/brands/{brand}").json()["shared_with"] == [
        {"name": "Anna", "level": "read"}, {"name": "Ben", "level": "edit"}]
    refused = client.put(f"/api/sharing/brand/{brand}/people/{anna.id}", json={"level": "manage"})
    assert refused.status_code == 422
    with new_client(anna) as reader:
        listed = reader.get("/api/brands").json()["sets"]
        assert [(entry["id"], entry["level"], entry["owner"]) for entry in listed] == [(brand, "read", "Tester")]
        assert reader.post(f"/api/brands/{brand}/items",
                           json={"kind": "color", "value": "#000000"}).json()["detail"]["code"] == "not_allowed"
        assert _font(reader, brand, font_file(), "a.ttf").status_code == 403
        assert reader.post(f"/api/brands/{brand}/use").status_code == 204
        assert reader.get("/api/brands").json()["sets"][0]["used_at"] is not None
        # Leaving.
        assert reader.delete(f"/api/sharing/brand/{brand}/people/{anna.id}").status_code in (200, 204)
        assert reader.get("/api/brands").json()["sets"] == []
    with new_client(ben) as editor:
        assert _add(editor, brand, "color", "#445566")["colors"][-1]["value"] == "#445566"
        assert _font(editor, brand, font_file(), "VereinSans.ttf").status_code == 200
        assert editor.put(f"/api/brands/{brand}/name", json={"name": "Neu"}).status_code == 200
        assert editor.post(f"/api/brands/{brand}/trash").json()["detail"]["code"] == "only_owner"
        assert editor.put(f"/api/sharing/brand/{brand}/people/{anna.id}", json={"level": "read"}).status_code == 403
        # The uploaded font stands in his font picker too.
        assert len(editor.get("/api/fonts").json()["uploaded"]) == 1


def test_the_trash_takes_the_set_from_all_and_designs_keep_everything(
        client: TestClient, operator: Account) -> None:
    anna, ben = make_account("anna"), make_account("ben")
    made = _set(client)
    brand = made["id"]
    logo = client.post("/api/images", content=_png(), headers={"X-File-Name": "logo.png"}).json()["id"]
    _add(client, brand, "logo", logo)
    _add(client, brand, "color", "#7c2d12")
    family = _font(client, brand, font_file(), "VereinSans.ttf").json()["fonts"][0]["family"]
    _share(client, brand, anna, "read")
    _share(client, brand, ben, "edit")
    with new_client(anna) as other:
        design = _design_with(other, family, "#7c2d12", logo)
    # The font leaves the set; the design still draws with it.
    font_item = client.get(f"/api/brands/{brand}").json()["fonts"][0]["id"]
    client.delete(f"/api/brands/{brand}/items/{font_item}")
    assert client.get("/api/fonts").json()["uploaded"] == []
    assert trashed_entry(client, brand) is None
    assert client.post(f"/api/brands/{brand}/trash").json() == {"id": brand, "name": "Verein"}
    entry = trashed_entry(client, brand)
    assert entry is not None and entry["colors"] == ["#7c2d12"] and entry["days_left"] == 29
    for person in (anna, ben):
        with new_client(person) as other:
            assert other.get("/api/brands").json()["sets"] == []
            assert other.get(f"/api/brands/{brand}").status_code == 404
    assert client.get("/api/folders").json()["brands"] == 0
    # Back with both shares and their levels.
    assert client.post(f"/api/trash/brand/{brand}/restore").json()["id"] == brand
    for person, level in ((anna, "read"), (ben, "edit")):
        with new_client(person) as other:
            assert [entry["level"] for entry in other.get("/api/brands").json()["sets"]] == [level]
    # After the period it goes for good; the design keeps colour, logo and font, also for a guest.
    client.post(f"/api/brands/{brand}/trash")
    with SessionLocal() as db:
        db.get(BrandSet, brand).trashed_at = utcnow() - timedelta(days=31)
        db.commit()
        assert brands.expire_now(db) == 1
    with new_client(anna) as other:
        doc = other.get(f"/api/designs/{design}").json()["document"]
        text, image = doc["pages"][0]["elements"]
        assert (text["font"], text["color"], image["image"]) == (family, "#7c2d12", logo)
        faces = other.get("/api/fonts/faces", params={"family": family}).json()["faces"]
        assert len(faces) == 1 and other.get(faces[0]["url"]).status_code == 200
        link = other.put(f"/api/sharing/design/{design}/guest-link", json={"expires_on": None}).json()
        token = link["guest"]["link"]["url"].rsplit("/", 1)[-1]
    from app.main import app

    with TestClient(app) as guest:
        assert guest.get(f"/api/guest/{token}/fonts/faces", params={"family": family}).status_code == 200
        other_font = "nd-" + "0" * 32
        assert guest.get(f"/api/guest/{token}/fonts/faces", params={"family": other_font}).status_code == 404


def trashed_entry(client: TestClient, brand: str) -> dict | None:
    return next((entry for entry in client.get("/api/trash").json()["entries"]
                 if entry["kind"] == "brand" and entry["id"] == brand), None)


def test_a_deleted_owner_takes_the_set_with_it(client: TestClient, operator: Account) -> None:
    anna = make_account("anna")
    with new_client(anna) as owner:
        brand = _set(owner, "Familie")["id"]
        _add(owner, brand, "color", "#abcdef")
        _share(owner, brand, operator, "read")
    assert [entry["id"] for entry in client.get("/api/brands").json()["sets"]] == [brand]
    impact = client.get(f"/api/accounts/{anna.id}/impact").json()
    assert impact["brand_sets"] == 1
    deleted = client.request("DELETE", f"/api/accounts/{anna.id}", json={"current_password": PASSWORD})
    assert deleted.status_code == 204, deleted.text
    assert client.get("/api/brands").json()["sets"] == []


def test_many_sets_with_many_colours(client: TestClient, operator: Account) -> None:
    for number in range(30):
        brand = _set(client, f"Set {number}")["id"]
        for color in range(40):
            _add(client, brand, "color", f"#{number:02x}{color:02x}00")
    listed = client.get("/api/brands").json()["sets"]
    assert len(listed) == 30 and all(len(entry["colors"]) == 40 for entry in listed)


def test_an_uploaded_font_travels_in_a_file_but_joins_no_picker(
        client: TestClient, operator: Account) -> None:
    brand = _set(client)["id"]
    family = _font(client, brand, font_file(), "VereinSans.ttf").json()["fonts"][0]["family"]
    logo = client.post("/api/images", content=_png(), headers={"X-File-Name": "logo.png"}).json()["id"]
    design = _design_with(client, family, "#000000", logo)
    facts = client.get(f"/api/designs/{design}/offer").json()
    assert facts["brand_fonts"] == 1
    data = client.get(f"/api/designs/{design}/file").content
    archive = zipfile.ZipFile(io.BytesIO(data))
    info = json.loads(archive.read("info.json"))
    assert info["uploaded_fonts"][0]["family"] == family and "fonts/f1" in archive.namelist()
    # Another server knows nothing of the font: opening the file brings it, under the same family.
    with SessionLocal() as db:
        from app.models_brands import BrandFont, BrandFontFile

        db.query(BrandFontFile).delete()
        db.query(BrandFont).delete()
        db.commit()
    carla = make_account("carla")
    with new_client(carla) as other:
        opened = other.post("/api/files/open", content=data, headers={"X-File-Name": "plakat.nexdesign"})
        assert opened.status_code == 201, opened.text
        doc = other.get(f"/api/designs/{opened.json()['design']['id']}").json()["document"]
        assert doc["pages"][0]["elements"][0]["font"] == family
        faces = other.get("/api/fonts/faces", params={"family": family}).json()["faces"]
        assert len(faces) == 1 and other.get(faces[0]["url"]).status_code == 200
        assert other.get("/api/fonts").json()["uploaded"] == []


def test_read_font_names_the_family_weight_and_style() -> None:
    found = brands.read_font(font_file(style="Bold Italic", weight=700, italic=True, flavor="woff2"), "x.woff2")
    assert (found.format, found.family, found.weight, found.style) == ("woff2", "VereinSans", 700, "italic")
    assert brands.read_font(font_file(cff=True), "x.otf").format == "otf"
