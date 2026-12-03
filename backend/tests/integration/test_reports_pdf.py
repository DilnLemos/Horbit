"""pdf-export.spec.md — AC-PDF-01…05 y AC-PDF-07."""

import io
import re

from fastapi.testclient import TestClient
from pypdf import PdfReader

from tests.helpers import API, at, create_company, create_entry, create_task


def get_pdf(
    client: TestClient,
    company_id: str,
    start: str = "2026-03-01",
    end: str = "2026-03-31",
    number: str | int | None = None,
):  # type: ignore[no-untyped-def]
    params = {"company_id": company_id, "from": start, "to": end}
    if number is not None:
        params["number"] = str(number)
    return client.get(f"{API}/reports/pdf", params=params)


def pdf_text(content: bytes) -> tuple[list[str], str]:
    reader = PdfReader(io.BytesIO(content))
    pages = [page.extract_text() for page in reader.pages]
    return pages, "\n".join(pages)


def test_pdf_download_and_content(user_client: TestClient) -> None:  # AC-PDF-01/02/03
    user_client.patch(f"{API}/me", json={"document_id": "1.020.304.050"})
    company = create_company(
        user_client, "Agencia Nébula", tax_id="900.123.456-7", default_hourly_rate="85000"
    )
    task = create_task(user_client, company["id"], "Edición de video promocional")
    create_entry(user_client, task["id"], at("2026-03-05", "22:00"), at("2026-03-06", "01:30"))
    res = get_pdf(user_client, company["id"])
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/pdf"
    assert res.headers["content-disposition"] == (
        'attachment; filename="horbit-cuenta-de-cobro-agencia-nebula-2026-03-01_2026-03-31.pdf"'
    )
    _, text = pdf_text(res.content)
    for expected in [
        "Cuenta de cobro",
        "Laura Gómez",
        "1.020.304.050",
        "Agencia Nébula",
        "900.123.456-7",
        "01/03/2026 – 31/03/2026",
        "Edición de video promocional",
        "22:00",
        "01:30 (+1 d)",
        "3:30:00",
        "$ 85.000",
        "No es una factura electrónica",
        "Página 1 de 1",
    ]:
        assert expected in text, expected
    report = user_client.get(
        f"{API}/reports",
        params={"company_id": company["id"], "from": "2026-03-01", "to": "2026-03-31"},
    ).json()
    assert report["totals"]["amount"] == "297500"  # 3,5 h × 85.000
    assert "$ 297.500" in text


def test_pdf_with_many_entries_paginates(user_client: TestClient) -> None:  # AC-PDF-04
    company = create_company(user_client, default_hourly_rate="40000")
    task = create_task(
        user_client, company["id"], "Soporte", description="Atención de incidencias " * 6
    )
    # 300 registros de 7 minutos repartidos en marzo, sin solaparse.
    for i in range(300):
        day = 1 + i // 12
        start_minute = (i % 12) * 10
        hh, mm = divmod(8 * 60 + start_minute, 60)
        eh, em = divmod(8 * 60 + start_minute + 7, 60)
        create_entry(
            user_client,
            task["id"],
            at(f"2026-03-{day:02d}", f"{hh:02d}:{mm:02d}"),
            at(f"2026-03-{day:02d}", f"{eh:02d}:{em:02d}"),
        )
    res = get_pdf(user_client, company["id"])
    pages, text = pdf_text(res.content)
    total = len(pages)
    assert total >= 5
    for number, page in enumerate(pages, start=1):
        assert f"Página {number} de {total}" in page
        assert "No es una factura electrónica" in page
    # Encabezado de la tabla repetido en las páginas de detalle
    assert sum("Tarifa/h" in p for p in pages) >= total - 1
    # 300 × (7 min × 40.000 = 4.666,67 → 4.667) = 1.400.100
    assert "$ 1.400.100" in pages[-1]
    numbered = re.findall(r"^(\d+) \d{2}/03/2026", text, flags=re.MULTILINE)
    assert len(numbered) == 300 and numbered[-1] == "300"


def test_pdf_empty_period(user_client: TestClient) -> None:  # AC-PDF-05
    company = create_company(user_client)
    res = get_pdf(user_client, company["id"])
    _, text = pdf_text(res.content)
    assert "Sin actividades en el período" in text and "$ 0" in text


def test_pdf_escapes_markup_in_user_text(user_client: TestClient) -> None:
    company = create_company(user_client, "<b>Empresa</b> & Cía")
    task = create_task(
        user_client, company["id"], "<script>alert(1)</script>", description="a < b & c > d"
    )
    create_entry(user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00"))
    res = get_pdf(user_client, company["id"])
    assert res.status_code == 200
    _, text = pdf_text(res.content)
    assert "<script>alert(1)</script>" in text and "a < b & c > d" in text


def test_pdf_report_number_on_every_page(user_client: TestClient) -> None:  # AC-PDF-07
    company = create_company(user_client, default_hourly_rate="40000")
    task = create_task(user_client, company["id"], "Soporte", description="Atención " * 20)
    for i in range(120):
        day = 1 + i // 12
        hh, mm = divmod(8 * 60 + (i % 12) * 10, 60)
        eh, em = divmod(8 * 60 + (i % 12) * 10 + 7, 60)
        create_entry(
            user_client,
            task["id"],
            at(f"2026-03-{day:02d}", f"{hh:02d}:{mm:02d}"),
            at(f"2026-03-{day:02d}", f"{eh:02d}:{em:02d}"),
        )
    pages, _ = pdf_text(get_pdf(user_client, company["id"], number=4).content)
    assert len(pages) >= 2
    for page in pages:
        assert "N4°" in page
    assert "Cada hora cuenta." in pages[0]
    # Sin número no aparece ninguna marca.
    _, plain = pdf_text(get_pdf(user_client, company["id"]).content)
    assert not re.search(r"N\d+°", plain)


def test_pdf_report_number_bounds(user_client: TestClient) -> None:  # AC-PDF-07
    company = create_company(user_client)
    for ok in (1, 9999):
        res = get_pdf(user_client, company["id"], number=ok)
        assert res.status_code == 200
        assert f"N{ok}°" in pdf_text(res.content)[1]
    for bad in ("0", "-1", "10000", "abc"):
        assert get_pdf(user_client, company["id"], number=bad).status_code == 422, bad


def test_pdf_embeds_geist_and_renders_non_winansi_chars(user_client: TestClient) -> None:
    # «ñ» está en WinAnsi; «€» y «→» solo se dibujan gracias a la fuente TTF incrustada.
    company = create_company(user_client, "Compañía → Señor €")
    task = create_task(user_client, company["id"], "Diseño ñandú → €uro")
    create_entry(user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00"))
    res = get_pdf(user_client, company["id"])
    assert res.status_code == 200
    _, text = pdf_text(res.content)
    assert "Compañía → Señor €" in text
    assert "Diseño ñandú → €uro" in text
    reader = PdfReader(io.BytesIO(res.content))
    fonts: set[str] = set()
    for page in reader.pages:
        for ref in page["/Resources"]["/Font"].values():
            font = ref.get_object()
            fonts.add(str(font["/BaseFont"]))
    assert any(name.endswith("+Geist-Regular") or name.endswith("+Geist") for name in fonts), fonts
    assert any("Geist-Bold" in name for name in fonts), fonts


def test_pdf_long_name_is_truncated_with_the_embedded_font(user_client: TestClient) -> None:
    company = create_company(user_client, "Empresa → " + "Muy larga " * 10)
    res = get_pdf(user_client, company["id"])
    assert res.status_code == 200
    assert "…" in pdf_text(res.content)[0][0]


def test_pdf_emoji_does_not_break_generation(user_client: TestClient) -> None:
    # Comportamiento documentado: Geist no incluye emoji; el carácter se dibuja como glifo
    # «sin definir» (.notdef) y el resto del texto sigue siendo legible.
    company = create_company(user_client, "Estudio 🚀 Solar")
    task = create_task(user_client, company["id"], "Lanzamiento 🎉 final")
    create_entry(user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00"))
    res = get_pdf(user_client, company["id"])
    assert res.status_code == 200
    assert res.content.startswith(b"%PDF")
    _, text = pdf_text(res.content)
    assert "Estudio" in text and "Solar" in text and "Lanzamiento" in text
