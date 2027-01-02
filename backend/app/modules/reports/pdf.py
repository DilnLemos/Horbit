"""PDF de cuenta de cobro y de reporte de horas (pdf-export.spec.md, ADR-011).

Se genera a partir del mismo `ReportOut` que ve el usuario en pantalla: los totales impresos
son exactamente los del reporte.
"""

from io import BytesIO
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape
from zoneinfo import ZoneInfo

from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.pdfgen.canvas import FILL_EVEN_ODD
from reportlab.platypus import (
    KeepTogether,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.domain import periods
from app.modules.reports import formatting as fmt
from app.modules.reports.schemas import ReportKind, ReportOut

# Paleta de impresión del sistema de diseño «Spatial Brutalism» (docs/design/redesign-2026):
# tinta sobre papel, Solar como único acento.
INK = colors.HexColor("#0D0D12")
MUTED = colors.HexColor("#636574")
SOLAR = colors.HexColor("#FF5A1F")
ACCENT = colors.HexColor("#C23E0D")  # Solar para texto: contraste AA sobre blanco
ACCENT_SOFT = colors.HexColor("#FFE6DA")
# Logo: 10:1 y 8,7:1 sobre blanco, también legibles en escala de grises.
LOGO_RING = colors.HexColor("#7A2406")
LOGO_OUTLINE = colors.HexColor("#8A2A06")
RULE = colors.HexColor("#D0D3DC")
ZEBRA = colors.HexColor("#F1F2F6")
TAGLINE = "Cada hora cuenta."

# Geist (la fuente de la interfaz, SIL OFL; licencia en fonts/OFL.txt) incrustada como TTF
# estático. A diferencia de Helvetica (WinAnsi), cubre latín extendido, €, →, etc. Un carácter
# que Geist no tenga (p. ej. un emoji) se dibuja como el glifo «sin definir» (.notdef): el PDF
# se genera igual, solo que ese carácter no es legible.
FONTS_DIR = Path(__file__).resolve().parent / "fonts"
FONT = "Geist"
FONT_BOLD = "Geist-Bold"
pdfmetrics.registerFont(TTFont(FONT, str(FONTS_DIR / "Geist-Regular.ttf")))
pdfmetrics.registerFont(TTFont(FONT_BOLD, str(FONTS_DIR / "Geist-Bold.ttf")))
# Hace que <b>…</b> en los Paragraph use la variante Bold.
pdfmetrics.registerFontFamily(FONT, normal=FONT, bold=FONT_BOLD, italic=FONT, boldItalic=FONT_BOLD)

PAGE_W, PAGE_H = LETTER
MARGIN_X = 18 * mm
TOP = 30 * mm
BOTTOM = 26 * mm
CONTENT_W = PAGE_W - 2 * MARGIN_X
FRAME_PADDING = 6

DISCLAIMER = (
    "Este documento es un soporte de actividades. No es una factura electrónica "
    "ni un documento tributario oficial."
)

# Lo que cambia entre los dos documentos; el detalle solo va en el reporte de horas.
TEXTS: dict[ReportKind, dict[str, str]] = {
    "billing": {
        "title": "Cuenta de cobro — Soporte de actividades",
        "name": "Cuenta de cobro",
        "total": "Total a cobrar",
    },
    "hours": {
        "title": "Reporte de horas — Para aprobación",
        "name": "Reporte de horas",
        "total": "Valor de las horas",
    },
}

_styles = {
    "title": ParagraphStyle("title", fontName=FONT_BOLD, fontSize=17, leading=21, textColor=INK),
    "meta": ParagraphStyle("meta", fontName=FONT, fontSize=9, leading=13, textColor=MUTED),
    "h2": ParagraphStyle(
        "h2", fontName=FONT_BOLD, fontSize=11, leading=14, textColor=INK, spaceAfter=6
    ),
    "label": ParagraphStyle(
        "label", fontName=FONT_BOLD, fontSize=7.5, leading=10, textColor=ACCENT
    ),
    "body": ParagraphStyle("body", fontName=FONT, fontSize=9, leading=12, textColor=INK),
    "cell": ParagraphStyle("cell", fontName=FONT, fontSize=8, leading=10, textColor=INK),
    "cell_small": ParagraphStyle(
        "cell_small", fontName=FONT, fontSize=7, leading=9, textColor=MUTED
    ),
    "cell_right": ParagraphStyle(
        "cell_right",
        fontName=FONT,
        fontSize=8,
        leading=10,
        textColor=INK,
        alignment=TA_RIGHT,
    ),
    "note": ParagraphStyle("note", fontName=FONT, fontSize=7.5, leading=10, textColor=MUTED),
    "total_label": ParagraphStyle(
        "total_label", fontName=FONT, fontSize=9, leading=12, textColor=MUTED
    ),
    "total_value": ParagraphStyle(
        "total_value", fontName=FONT_BOLD, fontSize=9, leading=12, alignment=TA_RIGHT
    ),
    "grand_value": ParagraphStyle(
        "grand_value",
        fontName=FONT_BOLD,
        fontSize=16,
        leading=20,
        alignment=TA_RIGHT,
        textColor=INK,
    ),
}


def _p(text: str, style: str) -> Paragraph:
    return Paragraph(text, _styles[style])


def draw_logo(c: canvas.Canvas, x: float, y: float, size: float = 22) -> None:
    """Logo de Horbit simplificado (AC-VIS-11): anillo de detrás, planeta y mitad delantera."""
    rx, ry = size * 0.585, size * 0.158  # anillo exterior
    # Hueco al 68 %, subido: por la perspectiva, el frente queda más ancho que el fondo.
    hx, hy, lift = rx * 0.68, ry * 0.68, size * 0.32 * 0.0474
    c.saveState()
    c.translate(x + size / 2, y + size / 2)
    c.setLineWidth(size * 0.045)
    c.setStrokeColor(LOGO_OUTLINE)

    c.saveState()
    c.rotate(36)
    c.setFillColor(LOGO_RING)
    ring = c.beginPath()
    ring.ellipse(-rx, -ry, 2 * rx, 2 * ry)
    ring.ellipse(-hx, lift - hy, 2 * hx, 2 * hy)
    c.drawPath(ring, stroke=0, fill=1, fillMode=FILL_EVEN_ODD)
    c.restoreState()

    c.setFillColor(SOLAR)
    c.circle(0, 0, size * 0.3, stroke=1, fill=1)

    c.rotate(36)
    c.setFillColor(LOGO_RING)
    front = c.beginPath()
    front.arc(-rx, -ry, rx, ry, 180, 180)
    front.arcTo(-hx, lift - hy, hx, lift + hy, 360, -180)
    front.close()
    c.drawPath(front, stroke=0, fill=1)
    c.restoreState()
    c.setFillColor(INK)
    c.setFont(FONT_BOLD, size * 0.72)
    c.drawString(x + size + 6, y + size * 0.26, "HORBIT")


def _canvas_class(footer_left: str) -> type[canvas.Canvas]:
    class NumberedCanvas(canvas.Canvas):  # type: ignore[misc]
        """Dibuja el pie con "Página X de Y" cuando ya se conoce el total de páginas."""

        def __init__(self, *args: Any, **kwargs: Any) -> None:
            kwargs.setdefault("initialFontName", FONT)  # sin Helvetica residual en el PDF
            super().__init__(*args, **kwargs)
            self._pages: list[dict[str, Any]] = []

        def showPage(self) -> None:  # noqa: N802 (API de ReportLab)
            self._pages.append(dict(self.__dict__))
            self._startPage()

        def save(self) -> None:
            total = len(self._pages)
            for state in self._pages:
                self.__dict__.update(state)
                self._footer(total)
                super().showPage()
            super().save()

        def _footer(self, total: int) -> None:
            self.saveState()
            self.setStrokeColor(INK)
            self.setLineWidth(0.8)
            self.line(MARGIN_X, 17 * mm, PAGE_W - MARGIN_X, 17 * mm)
            self.setFont(FONT, 7)
            self.setFillColor(MUTED)
            self.drawString(MARGIN_X, 12.5 * mm, DISCLAIMER)
            self.drawString(MARGIN_X, 8.5 * mm, footer_left)
            self.drawRightString(
                PAGE_W - MARGIN_X, 8.5 * mm, f"Página {self.getPageNumber()} de {total}"
            )
            self.restoreState()

    return NumberedCanvas


def _fit(text: str, font: str, size: float, max_width: float) -> str:
    """Recorta el texto con «…» para que quepa en el ancho dado."""
    if stringWidth(text, font, size) <= max_width:
        return text
    while text and stringWidth(text + "…", font, size) > max_width:
        text = text[:-1]
    return text.rstrip() + "…"


def _header(c: canvas.Canvas, _doc: Any, subtitle: str, number: int | None = None) -> None:
    c.saveState()
    draw_logo(c, MARGIN_X, PAGE_H - 19 * mm, size=20)
    right = PAGE_W - MARGIN_X
    sub_width = 110 * mm
    if number is not None:
        # Marca «N{n}°» arriba a la derecha; el texto de la cabecera se desplaza a su izquierda.
        mark = f"N{number}°"
        c.setFont(FONT_BOLD, 14)
        c.setFillColor(INK)
        c.drawRightString(right, PAGE_H - 17 * mm, mark)
        right -= stringWidth(mark, FONT_BOLD, 14) + 10
        sub_width = min(sub_width, right - (MARGIN_X + 60 * mm))
    c.setFont(FONT, 8)
    c.setFillColor(MUTED)
    c.drawRightString(right, PAGE_H - 13 * mm, TAGLINE)
    c.drawRightString(right, PAGE_H - 17 * mm, _fit(subtitle, FONT, 8, sub_width))
    c.setStrokeColor(INK)
    c.setLineWidth(1)
    c.line(MARGIN_X, PAGE_H - 23 * mm, PAGE_W - MARGIN_X, PAGE_H - 23 * mm)
    c.restoreState()


def _table_style(numeric_from: int, rows: int, header_rows: int = 1) -> TableStyle:
    commands: list[tuple[Any, ...]] = [
        ("BACKGROUND", (0, 0), (-1, header_rows - 1), ACCENT_SOFT),
        ("FONTNAME", (0, 0), (-1, header_rows - 1), FONT_BOLD),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("TEXTCOLOR", (0, 0), (-1, -1), INK),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("ALIGN", (numeric_from, 0), (-1, -1), "RIGHT"),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("LINEBELOW", (0, header_rows), (-1, -1), 0.4, RULE),
        ("LINEBELOW", (0, header_rows - 1), (-1, header_rows - 1), 0.8, INK),
    ]
    for row in range(header_rows, rows):
        if (row - header_rows) % 2 == 1:
            commands.append(("BACKGROUND", (0, row), (-1, row), ZEBRA))
    return TableStyle(commands)


def _info_block(label: str, lines: list[str]) -> list[Paragraph]:
    return [_p(label.upper(), "label"), *(_p(escape(line), "body") for line in lines if line)]


def _detail(report: ReportOut, zone: ZoneInfo) -> Table:
    currency = report.currency
    tf = report.time_format
    header = ["#", "Fecha", "Actividad", "Inicio", "Fin", "Duración", "Tarifa/h", "Importe"]
    data: list[list[Any]] = [header]
    for i, e in enumerate(report.entries, start=1):
        description = (e.task_description or "").strip()
        if len(description) > 160:
            description = description[:157].rstrip() + "…"
        activity = [_p(f"<b>{escape(e.task_title)}</b>", "cell")]
        if description:
            activity.append(_p(escape(description), "cell_small"))
        end_text = fmt.clock_time(e.ended_at, zone, tf)
        extra_days = (e.ended_at.astimezone(zone).date() - e.date).days
        if extra_days > 0:
            end_text += f" (+{extra_days} d)"
        data.append(
            [
                str(i),
                fmt.day(e.date),
                activity,
                fmt.clock_time(e.started_at, zone, tf),
                end_text,
                fmt.duration(e.duration_seconds),
                fmt.rate(e.hourly_rate, currency),
                fmt.money(e.amount, currency),
            ]
        )
    widths = [18, 52, 168, 46, 54, 46, 60, 66]
    scale = CONTENT_W / sum(widths)
    detail = Table(data, colWidths=[w * scale for w in widths], repeatRows=1, splitByRow=True)
    detail.setStyle(_table_style(numeric_from=5, rows=len(data)))
    return detail


def _signatures() -> KeepTogether:
    """Espacio para firmar a mano; va entero en una página."""
    captions = ["Firma", "Nombre", "Fecha"]
    data: list[list[Any]] = [[_p("PRESTADOR", "label"), "", _p("APROBADO POR", "label")]]
    for caption in captions:
        data += [["", "", ""], [_p(caption, "note"), "", _p(caption, "note")]]
    gap = 14 * mm
    column = (CONTENT_W - gap) / 2
    table = Table(
        data, colWidths=[column, gap, column], rowHeights=[None, 37, None, 18, None, 18, None]
    )
    lines = [("LINEABOVE", (c, r), (c, r), 0.8, INK) for c in (0, 2) for r in (2, 4, 6)]
    table.setStyle(
        TableStyle(
            [
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                *lines,
            ]
        )
    )
    return KeepTogether([_p("Firmas", "h2"), table])


def render_report_pdf(
    report: ReportOut,
    number: int | None = None,
    *,
    kind: ReportKind = "billing",
    signatures: bool = False,
) -> bytes:
    texts = TEXTS[kind]
    if kind == "hours":
        number = None  # el número de reporte es solo de la cuenta de cobro
    zone = periods.get_zone(report.timezone)
    currency = report.currency
    tf = report.time_format
    period_text = f"{fmt.day(report.period.from_)} – {fmt.day(report.period.to)}"
    generated = report.generated_at.astimezone(zone)
    generated_text = f"{fmt.day(generated.date())} {fmt.clock_time(report.generated_at, zone, tf)}"

    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=LETTER,
        # El marco de ReportLab añade 6 pt de relleno: así el contenido arranca en MARGIN_X.
        leftMargin=MARGIN_X - FRAME_PADDING,
        rightMargin=MARGIN_X - FRAME_PADDING,
        topMargin=TOP,
        bottomMargin=BOTTOM,
        title=f"{texts['name']} — {report.company.name}",
        author=report.professional.full_name,
        subject=f"Soporte de actividades {period_text}",
        creator="Horbit",
    )

    story: list[Any] = [
        _p(texts["title"], "title"),
        Spacer(1, 3),
        _p(f"Generado: {generated_text} &nbsp;·&nbsp; Moneda: {currency}", "meta"),
        Spacer(1, 12),
    ]

    pro = report.professional
    company = report.company
    info = Table(
        [
            [
                _info_block(
                    "Prestador",
                    [
                        pro.full_name,
                        f"Documento: {pro.document_id}" if pro.document_id else "",
                        pro.email,
                    ],
                ),
                _info_block(
                    "Cliente",
                    [
                        company.name,
                        f"NIT / Identificación: {company.tax_id}" if company.tax_id else "",
                        company.email or "",
                    ],
                ),
                _info_block("Período", [period_text]),
            ]
        ],
        colWidths=[CONTENT_W * 0.36, CONTENT_W * 0.36, CONTENT_W * 0.28],
    )
    info.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LINEABOVE", (0, 0), (-1, 0), 1, INK),
                ("LEFTPADDING", (0, 0), (0, 0), 0),
                ("LEFTPADDING", (1, 0), (-1, 0), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(info)

    if kind == "hours" and report.entries:
        story += [Spacer(1, 14), _p("Detalle de actividades", "h2"), _detail(report, zone)]

    if not report.tasks:
        story += [Spacer(1, 14), _p("Sin actividades en el período seleccionado.", "body")]
    else:
        story += [Spacer(1, 16), _p("Resumen por actividad", "h2")]
        summary: list[list[Any]] = [
            ["Actividad", "Registros", "Duración", "Tarifa(s)/h", "Importe"]
        ]
        for t in report.tasks:
            rates = ", ".join(fmt.rate(r, currency) for r in t.rates)
            summary.append(
                [
                    _p(escape(t.title), "cell"),
                    str(t.entries_count),
                    fmt.duration(t.duration_seconds),
                    _p(rates, "cell_right"),
                    fmt.money(t.amount, currency),
                ]
            )
        widths = [220, 54, 60, 110, 66]
        scale = CONTENT_W / sum(widths)
        table = Table(summary, colWidths=[w * scale for w in widths], repeatRows=1)
        table.setStyle(_table_style(numeric_from=1, rows=len(summary)))
        story.append(table)

    totals = report.totals
    totals_table = Table(
        [
            [_p("Total de actividades", "total_label"), _p(str(totals.tasks_count), "total_value")],
            [_p("Total de registros", "total_label"), _p(str(totals.entries_count), "total_value")],
            [
                _p("Total de horas", "total_label"),
                _p(
                    f"{fmt.duration(totals.duration_seconds)} "
                    f"({fmt.hours_decimal(totals.duration_seconds)})",
                    "total_value",
                ),
            ],
            [
                _p(f"<b>{texts['total']} ({currency})</b>", "body"),
                _p(fmt.money(totals.amount, currency), "grand_value"),
            ],
        ],
        colWidths=[CONTENT_W * 0.28, CONTENT_W * 0.27],
        hAlign="RIGHT",
    )
    totals_table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LINEABOVE", (0, 3), (-1, 3), 1.2, INK),
                ("TOPPADDING", (0, 3), (-1, 3), 9),
                ("BACKGROUND", (0, 3), (-1, 3), ACCENT_SOFT),
                ("BOTTOMPADDING", (0, 3), (-1, 3), 9),
                ("LEFTPADDING", (0, 3), (-1, 3), 8),
                ("RIGHTPADDING", (0, 3), (-1, 3), 8),
            ]
        )
    )
    story += [
        Spacer(1, 16),
        KeepTogether(
            [
                totals_table,
                Spacer(1, 10),
                _p(
                    "Importe de cada registro = tarifa por hora × tiempo trabajado, redondeado a "
                    "la unidad de la moneda. El total es la suma de los importes de cada registro. "
                    "Solo se incluyen registros reales y facturables de actividades no canceladas.",
                    "note",
                ),
            ]
        ),
    ]

    if signatures:
        story += [Spacer(1, 20), _signatures()]

    # El reporte de horas lleva el título completo en la cabecera de cada página.
    heading = texts["title" if kind == "hours" else "name"]
    subtitle = f"{heading} · {company.name}"
    doc.build(
        story,
        onFirstPage=lambda c, d: _header(c, d, subtitle, number),
        onLaterPages=lambda c, d: _header(c, d, subtitle, number),
        canvasmaker=_canvas_class(f"Generado con Horbit · {generated_text}"),
    )
    return buffer.getvalue()
