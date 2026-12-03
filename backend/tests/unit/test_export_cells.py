"""Celdas de la exportación CSV (settings.spec.md, AC-SET-09): guarda contra inyección de fórmulas."""

import pytest

from app.modules.users.export import _text


@pytest.mark.parametrize("value", ["=SUM(A1)", "+57 300", "-5 horas", "@cmd", "\tTab", "\rCR"])
def test_formula_prefixes_get_a_leading_apostrophe(value: str) -> None:
    assert _text(value) == f"'{value}"


@pytest.mark.parametrize("value", ["Estudio Órbita", "a=b", "50 + 3", " =no", "'ya citado"])
def test_plain_text_is_untouched(value: str) -> None:
    assert _text(value) == value


@pytest.mark.parametrize("value", [None, ""])
def test_empty_values_are_blank(value: str | None) -> None:
    assert _text(value) == ""
