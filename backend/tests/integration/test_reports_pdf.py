"""pdf-export.spec.md — AC-PDF-01…05 y AC-PDF-07…09; visual-identity.spec.md — AC-VIS-11."""

import io
import math
import re
from collections.abc import Callable
from datetime import datetime

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfReader
from pypdf.generic import ContentStream
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.units import mm

from tests.helpers import API, BOGOTA, at, create_company, create_entry, create_task, error_code

KINDS = ["billing", "hours"]


def get_pdf(
    client: TestClient,
    company_id: str,
    start: str = "2026-03-01",
    end: str = "2026-03-31",
    number: str | int | None = None,
    **extra: str,
):  # type: ignore[no-untyped-def]
    params = {"company_id": company_id, "from": start, "to": end, **extra}
    if number is not None:
        params["number"] = str(number)
    return client.get(f"{API}/reports/pdf", params=params)


def pdf_text(content: bytes) -> tuple[list[str], str]:
    reader = PdfReader(io.BytesIO(content))
    pages = [page.extract_text() for page in reader.pages]
    return pages, "\n".join(pages)


def seed_march_entry(client: TestClient) -> str:
    """3 h 30 min a $ 85.000 el 5 de marzo, de 22:00 a 01:30 (E1 de F1-21)."""
    client.patch(f"{API}/me", json={"document_id": "1.020.304.050"})
    company = create_company(
        client, "Agencia Nébula", tax_id="900.123.456-7", default_hourly_rate="85000"
    )
    task = create_task(
        client,
        company["id"],
        "Edición de video promocional",
        description="Corte y color del comercial",
    )
    create_entry(
        client,
        task["id"],
        at("2026-03-05", "22:00"),
        at("2026-03-06", "01:30"),
        notes="Nota privada del registro",
    )
    return str(company["id"])


def seed_tasks(client: TestClient, company_id: str, start: int, stop: int) -> None:
    """Una actividad «Proyecto NNN» con un registro de 7 minutos por cada i."""
    for i in range(start, stop):
        day = 1 + i // 12
        hh, mm = divmod(8 * 60 + (i % 12) * 10, 60)
        eh, em = divmod(8 * 60 + (i % 12) * 10 + 7, 60)
        task = create_task(client, company_id, f"Proyecto {i + 1:03d}")
        create_entry(
            client,
            task["id"],
            at(f"2026-03-{day:02d}", f"{hh:02d}:{mm:02d}"),
            at(f"2026-03-{day:02d}", f"{eh:02d}:{em:02d}"),
        )


def test_pdf_download_and_content(
    user_client: TestClient, freeze_now: Callable[[datetime], None]
) -> None:  # AC-PDF-01/02/03
    freeze_now(datetime(2026, 4, 10, 9, 0, tzinfo=BOGOTA))  # «Generado» no imita un registro
    company_id = seed_march_entry(user_client)
    res = get_pdf(user_client, company_id)
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/pdf"
    assert res.headers["content-disposition"] == (
        'attachment; filename="horbit-cuenta-de-cobro-agencia-nebula-2026-03-01_2026-03-31.pdf"'
    )
    _, text = pdf_text(res.content)
    for expected in [
        "Cuenta de cobro — Soporte de actividades",
        "Laura Gómez",
        "1.020.304.050",
        "Agencia Nébula",
        "900.123.456-7",
        "01/03/2026 – 31/03/2026",
        "Resumen por actividad",
        "Edición de video promocional",
        "3:30:00",
        "$ 85.000",
        "Total a cobrar",
        "No es una factura electrónica",
        "Página 1 de 1",
    ]:
        assert expected in text, expected
    for detail in ["05/03/2026", "22:00", "01:30", "Corte y color", "Nota privada"]:
        assert detail not in text, detail
    report = user_client.get(
        f"{API}/reports",
        params={"company_id": company_id, "from": "2026-03-01", "to": "2026-03-31"},
    ).json()
    assert report["totals"]["amount"] == "297500"  # 3,5 h × 85.000
    assert "$ 297.500" in text


def test_pdf_hours_report_content(
    user_client: TestClient, freeze_now: Callable[[datetime], None]
) -> None:  # AC-PDF-08
    freeze_now(datetime(2026, 4, 10, 9, 0, tzinfo=BOGOTA))
    company_id = seed_march_entry(user_client)
    res = get_pdf(user_client, company_id, kind="hours")
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/pdf"
    assert res.headers["content-disposition"] == (
        'attachment; filename="horbit-reporte-de-horas-agencia-nebula-2026-03-01_2026-03-31.pdf"'
    )
    _, text = pdf_text(res.content)
    for expected in [
        "Reporte de horas — Para aprobación",
        "Laura Gómez",
        "Agencia Nébula",
        "01/03/2026 – 31/03/2026",
        "05/03/2026",
        "Edición de video promocional",
        "Corte y color del comercial",
        "22:00",
        "01:30 (+1 d)",
        "3:30:00",
        "$ 85.000",
        "Resumen por actividad",
        "Valor de las horas",
        "No es una factura electrónica",
    ]:
        assert expected in text, expected
    for forbidden in ["Cuenta de cobro", "Total a cobrar", "Nota privada"]:
        assert forbidden.lower() not in text.lower(), forbidden
    title = PdfReader(io.BytesIO(res.content)).metadata.title
    assert title.startswith("Reporte de horas"), title
    report = user_client.get(
        f"{API}/reports",
        params={"company_id": company_id, "from": "2026-03-01", "to": "2026-03-31"},
    ).json()
    assert report["totals"]["amount"] == "297500"
    assert "$ 297.500" in text


def test_pdf_hours_report_has_the_same_hours_as_the_billing(user_client: TestClient) -> None:
    # AC-PDF-08 (E3): la actividad pendiente entra; las horas no facturables, no.
    company = create_company(user_client, default_hourly_rate="60000")
    pending = create_task(user_client, company["id"], "Guion pendiente", status="pending")
    free = create_task(user_client, company["id"], "Cortesía sin cobro")
    create_entry(user_client, pending["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00"))
    create_entry(
        user_client,
        free["id"],
        at("2026-03-05", "11:00"),
        at("2026-03-05", "12:00"),
        billable=False,
    )
    _, text = pdf_text(get_pdf(user_client, company["id"], kind="hours").content)
    assert "Valor de las horas" in text and "$ 60.000" in text
    assert "Guion pendiente" in text and "Cortesía sin cobro" not in text


def test_pdf_kind_defaults_to_billing(user_client: TestClient) -> None:  # AC-PDF-08
    company = create_company(user_client)
    for extra in ({}, {"kind": "billing"}):
        res = get_pdf(user_client, company["id"], **extra)
        assert res.status_code == 200
        assert "horbit-cuenta-de-cobro-" in res.headers["content-disposition"]
        assert "Cuenta de cobro" in pdf_text(res.content)[1]


@pytest.mark.parametrize("extra", [{"kind": "otro"}, {"signatures": "quizas"}])
def test_pdf_rejects_unknown_parameters(
    user_client: TestClient, extra: dict[str, str]
) -> None:  # AC-PDF-08/09 (E5)
    company = create_company(user_client)
    res = get_pdf(user_client, company["id"], **extra)
    assert res.status_code == 422
    assert error_code(res) == "validation_error"


@pytest.mark.parametrize("kind", KINDS)
def test_pdf_signatures_only_when_asked(user_client: TestClient, kind: str) -> None:  # AC-PDF-09
    company_id = seed_march_entry(user_client)
    for extra in ({}, {"signatures": "false"}):
        _, plain = pdf_text(get_pdf(user_client, company_id, kind=kind, **extra).content)
        assert "aprobado por" not in plain.lower() and "firma" not in plain.lower()
    _, signed = pdf_text(get_pdf(user_client, company_id, kind=kind, signatures="true").content)
    lower = signed.lower()
    for expected in ["aprobado por", "nombre", "firma", "fecha"]:
        assert expected in lower, expected
    # Además del bloque «Prestador» de los datos de las partes, el de la firma.
    assert lower.count("prestador") == plain.lower().count("prestador") + 1


@pytest.mark.parametrize("kind", KINDS)
def test_pdf_signature_block_is_never_split(
    user_client: TestClient, kind: str
) -> None:  # AC-PDF-09 (E4)
    company = create_company(user_client)
    pushed_to_a_new_page = False
    # Fila a fila el final del contenido recorre toda la página, incluido su borde inferior.
    for rows in range(1, 41):
        seed_tasks(user_client, company["id"], rows - 1, rows)
        plain, _ = pdf_text(get_pdf(user_client, company["id"], kind=kind).content)
        pages, _ = pdf_text(
            get_pdf(user_client, company["id"], kind=kind, signatures="true").content
        )
        last = pages[-1].lower()
        for expected in ["prestador", "aprobado por", "nombre", "firma", "fecha"]:
            assert expected in last, (rows, expected)
        for page in pages[:-1]:
            assert "aprobado por" not in page.lower() and "firma" not in page.lower(), rows
        pushed_to_a_new_page = pushed_to_a_new_page or len(pages) > len(plain)
    assert pushed_to_a_new_page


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
    res = get_pdf(user_client, company["id"], kind="hours")
    pages, text = pdf_text(res.content)
    total = len(pages)
    assert total >= 5
    for number, page in enumerate(pages, start=1):
        assert f"Página {number} de {total}" in page
        assert "No es una factura electrónica" in page
        assert "Reporte de horas" in page
    # Encabezado de la tabla repetido en las páginas de detalle
    assert sum("Tarifa/h" in p for p in pages) >= total - 1
    # 300 × (7 min × 40.000 = 4.666,67 → 4.667) = 1.400.100
    assert "$ 1.400.100" in pages[-1]
    numbered = re.findall(r"^(\d+) \d{2}/03/2026", text, flags=re.MULTILINE)
    assert len(numbered) == 300 and numbered[-1] == "300"


def test_pdf_billing_with_many_activities_paginates(user_client: TestClient) -> None:  # AC-PDF-04
    company = create_company(user_client, default_hourly_rate="40000")
    seed_tasks(user_client, company["id"], 0, 60)
    pages, text = pdf_text(get_pdf(user_client, company["id"]).content)
    total = len(pages)
    assert total >= 2
    for number, page in enumerate(pages, start=1):
        assert f"Página {number} de {total}" in page
        if "Proyecto " in page:
            assert "Tarifa(s)/h" in page  # encabezado del resumen repetido
    # Cada actividad sale una sola vez (resumen, sin detalle) y no se pierde ninguna.
    assert sorted(re.findall(r"Proyecto \d{3}", text)) == [
        f"Proyecto {i:03d}" for i in range(1, 61)
    ]
    # 60 × 4.667 = 280.020
    assert "$ 280.020" in pages[-1]


@pytest.mark.parametrize(
    "kind,title", [("billing", "Cuenta de cobro"), ("hours", "Reporte de horas")]
)
def test_pdf_empty_period(user_client: TestClient, kind: str, title: str) -> None:  # AC-PDF-05/08
    company = create_company(user_client)
    res = get_pdf(user_client, company["id"], kind=kind)
    _, text = pdf_text(res.content)
    assert title in text
    assert "Sin actividades en el período" in text and "$ 0" in text


def test_pdf_escapes_markup_in_user_text(user_client: TestClient) -> None:  # AC-PDF-02/08
    company = create_company(user_client, "<b>Empresa</b> & Cía")
    task = create_task(
        user_client, company["id"], "<script>alert(1)</script>", description="a < b & c > d"
    )
    create_entry(user_client, task["id"], at("2026-03-05", "09:00"), at("2026-03-05", "10:00"))
    for kind in KINDS:
        res = get_pdf(user_client, company["id"], kind=kind)
        assert res.status_code == 200
        _, text = pdf_text(res.content)
        assert "<b>Empresa</b> & Cía" in text and "<script>alert(1)</script>" in text, kind
        # La descripción solo va en el detalle del reporte de horas.
        assert ("a < b & c > d" in text) is (kind == "hours"), kind


def test_pdf_report_number_on_every_page(user_client: TestClient) -> None:  # AC-PDF-07
    company = create_company(user_client, default_hourly_rate="40000")
    seed_tasks(user_client, company["id"], 0, 60)
    pages, _ = pdf_text(get_pdf(user_client, company["id"], number=4).content)
    assert len(pages) >= 2
    for page in pages:
        assert "N4°" in page
    assert "Cada hora cuenta." in pages[0]
    # Sin número no aparece ninguna marca.
    _, plain = pdf_text(get_pdf(user_client, company["id"]).content)
    assert not re.search(r"N\d+°", plain)
    # En el reporte de horas no aparece nunca, aunque se pida.
    hours_pages, hours = pdf_text(
        get_pdf(user_client, company["id"], number=4, kind="hours").content
    )
    assert len(hours_pages) >= 2
    assert not re.search(r"N\d+°", hours)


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


# ── AC-VIS-11: logo de la cabecera ──

LOGO_SIZE = 20
LOGO_X, LOGO_Y = 18 * mm, LETTER[1] - 19 * mm  # esquina inferior izquierda de la caja del logo
RING, PLANET, OUTLINE = "#7A2406", "#FF5A1F", "#8A2A06"
FILLS = {b"f", b"F", b"f*", b"B", b"B*", b"b", b"b*"}
STROKES = {b"S", b"s", b"B", b"B*", b"b", b"b*"}


def mult(m: tuple[float, ...], n: tuple[float, ...]) -> tuple[float, ...]:
    """Producto de dos matrices PDF (a, b, c, d, e, f): primero m, después n."""
    a, b, c, d, e, f = m
    g, h, i, j, k, l = n  # noqa: E741
    return (
        a * g + b * i,
        a * h + b * j,
        c * g + d * i,
        c * h + d * j,
        e * g + f * i + k,
        e * h + f * j + l,
    )


def logo_paints(reader: PdfReader, page) -> list[dict]:  # type: ignore[no-untyped-def]
    """Trazados pintados dentro de la caja del logo, en orden: operador, colores, grosor y puntos."""
    state = {"ctm": (1.0, 0.0, 0.0, 1.0, 0.0, 0.0), "fill": "#000000", "stroke": "#000000"}
    state["width"] = 1.0
    stack: list[dict] = []
    points: list[tuple[float, float]] = []
    painted = []
    subpaths = 0
    for operands, op in ContentStream(page.get_contents(), reader).operations:
        if op == b"q":
            stack.append(dict(state))
        elif op == b"Q":
            state = stack.pop()
        elif op == b"cm":
            state["ctm"] = mult(tuple(float(v) for v in operands), state["ctm"])
        elif op in (b"rg", b"RG"):
            color = "#" + "".join(f"{round(float(v) * 255):02X}" for v in operands)
            state["fill" if op == b"rg" else "stroke"] = color
        elif op == b"w":
            state["width"] = float(operands[0])
        elif op in (b"m", b"l", b"c", b"v", b"y", b"re"):
            subpaths += op == b"m"
            values = [float(v) for v in operands]
            if op == b"re":
                x, y, w, h = values
                values = [x, y, x + w, y, x + w, y + h, x, y + h]
            a, b, c, d, e, f = state["ctm"]
            for x, y in zip(values[::2], values[1::2], strict=True):
                points.append((a * x + c * y + e, b * x + d * y + f))
        elif op in FILLS | STROKES | {b"n"}:
            if points:
                xs, ys = [p[0] for p in points], [p[1] for p in points]
                box = (min(xs), min(ys), max(xs), max(ys))
                cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
                inside = (
                    LOGO_X - 1 <= cx <= LOGO_X + LOGO_SIZE + 1
                    and LOGO_Y - 1 <= cy <= LOGO_Y + LOGO_SIZE + 1
                )
                if inside and op != b"n":
                    painted.append(
                        {
                            "op": op,
                            "subpaths": subpaths,
                            "points": points,
                            "fill": state["fill"] if op in FILLS else None,
                            "stroke": state["stroke"] if op in STROKES else None,
                            "width": state["width"],
                            "box": box,
                        }
                    )
            points, subpaths = [], 0
    return painted


def ring_points(rx: float, ry: float, lift: float, quadrants: range) -> list[tuple[float, float]]:
    """Puntos de control de los cuartos de elipse del anillo, según el diseño, ya girados 36°.

    Cada cuarto es una curva de Bézier con controles a 0,5523 del radio (la caja de un trazado PDF
    los incluye). `lift` sube el centro antes de girar; el giro antihorario es el de un PDF (y arriba).
    """
    k = 4 / 3 * math.tan(math.pi / 8)
    cos, sin = math.cos(math.radians(36)), math.sin(math.radians(36))
    cx, cy = LOGO_X + LOGO_SIZE / 2, LOGO_Y + LOGO_SIZE / 2
    found = []
    for q in quadrants:
        turn = [(1, 0), (0, 1), (-1, 0), (0, -1)]
        (ax, ay), (bx, by) = turn[q % 4], turn[(q + 1) % 4]
        for u, v in ((ax, ay), (ax + k * bx, ay + k * by), (bx + k * ax, by + k * ay), (bx, by)):
            x, y = u * rx, v * ry + lift
            found.append((cx + x * cos - y * sin, cy + x * sin + y * cos))
    return found


def bbox(points: list[tuple[float, float]]) -> tuple[float, float, float, float]:
    xs, ys = [p[0] for p in points], [p[1] for p in points]
    return (min(xs), min(ys), max(xs), max(ys))


def contrast_on_white(color: str, *, gray: bool) -> float:
    channels = [int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    if gray:  # lo que imprime una impresora en blanco y negro (luma Rec. 601)
        channels = [0.299 * channels[0] + 0.587 * channels[1] + 0.114 * channels[2]] * 3
    r, g, b = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in channels]
    return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05)


def header_documents(client: TestClient) -> list[tuple[str, int | None, bytes]]:
    """Los dos documentos, con y sin número, de 60 actividades (varias páginas)."""
    company = create_company(client, default_hourly_rate="40000")
    seed_tasks(client, company["id"], 0, 60)
    return [
        (kind, number, get_pdf(client, company["id"], kind=kind, number=number).content)
        for kind in KINDS
        for number in (None, 4)
    ]


def test_pdf_header_has_the_vector_logo_on_every_page(user_client: TestClient) -> None:
    # AC-VIS-11
    for kind, number, content in header_documents(user_client):
        reader = PdfReader(io.BytesIO(content))
        assert len(reader.pages) >= 2
        for index, page in enumerate(reader.pages, start=1):
            where = (kind, number, index)
            assert not page["/Resources"].get("/XObject"), where  # vectorial: sin imágenes
            operations = ContentStream(page.get_contents(), reader).operations
            assert all(op != b"INLINE IMAGE" for _, op in operations), where
            paints = logo_paints(reader, page)
            filled = [p for p in paints if p["fill"]]
            assert [p["fill"] for p in filled] == [RING, PLANET, RING], where
            back, planet, front = filled

            cx, cy = LOGO_X + LOGO_SIZE / 2, LOGO_Y + LOGO_SIZE / 2
            assert planet["box"] == pytest.approx((cx - 6, cy - 6, cx + 6, cy + 6), abs=0.05), where
            # Anillo: semiejes 0,585 y 0,158 × caja; hueco al 68 %, subido 0,32 × 0,0474 × caja.
            rx, ry = 0.585 * LOGO_SIZE, 0.158 * LOGO_SIZE
            hx, hy, lift = 0.68 * rx, 0.68 * ry, 0.32 * 0.0474 * LOGO_SIZE
            # Detrás, completo y con hueco: sin el relleno par-impar saldría macizo.
            assert (back["op"], back["subpaths"]) == (b"f*", 2), where
            whole = ring_points(rx, ry, 0, range(4)) + ring_points(hx, hy, lift, range(4))
            assert back["box"] == pytest.approx(bbox(whole), abs=0.05), where
            # Su caja es simétrica: el sentido del giro se ve en que sube hacia la derecha.
            assert sum((x - cx) * (y - cy) for x, y in back["points"]) > 0, where
            # Delante, solo la mitad de abajo (de 180° a 360° antes de girar).
            half = ring_points(rx, ry, 0, range(2, 4)) + ring_points(hx, hy, lift, range(2, 4))
            assert front["box"] == pytest.approx(bbox(half), abs=0.05), where

            outline = [p for p in paints if p["stroke"]]
            assert [(p["stroke"], round(p["width"], 2)) for p in outline] == [(OUTLINE, 0.9)], where
            for color in (back["fill"], front["fill"], outline[0]["stroke"]):
                assert contrast_on_white(color, gray=False) >= 3
                assert contrast_on_white(color, gray=True) >= 3


def text_positions(page) -> dict[str, tuple[float, float, float]]:  # type: ignore[no-untyped-def]
    """Texto → (x, y, cuerpo) de cada fragmento de la página."""
    found: dict[str, tuple[float, float, float]] = {}

    def visit(text, cm, tm, _font, size):  # type: ignore[no-untyped-def]
        if text.strip():
            x, y = mult(tuple(tm), tuple(cm))[4:]
            found[text.strip()] = (round(x, 2), round(y, 2), round(size, 2))

    page.extract_text(visitor_text=visit)
    return found


def test_pdf_header_text_and_page_count_do_not_move(user_client: TestClient) -> None:
    # AC-VIS-11: protege lo que el logo no debe mover; pasa desde antes del cambio.
    pages_by_kind = {"billing": 3, "hours": 5}
    for kind, number, content in header_documents(user_client):
        pages = PdfReader(io.BytesIO(content)).pages
        assert len(pages) == pages_by_kind[kind], (kind, number)
        for page in pages:
            positions = text_positions(page)
            assert positions["HORBIT"] == pytest.approx((77.02, 743.34, 14.4), abs=0.01)
            marked = kind == "billing" and number is not None
            assert ("N4°" in positions) is marked, (kind, number)
            if marked:
                assert positions["N4°"] == pytest.approx((535.30, 743.81, 14), abs=0.01)
            # La bajada queda a 13 mm del borde superior, alineada a la derecha.
            assert positions["Cada hora cuenta."][1:] == pytest.approx((755.15, 8), abs=0.01)
