"""Ortak sütun tipleri."""

import enum

from sqlalchemy import Enum as SAEnum


def str_enum(enum_cls: type[enum.Enum], name: str, *, constraint: bool = True) -> SAEnum:
    """Python Enum'unu VARCHAR + CHECK kısıtı olarak saklar.

    PostgreSQL'in kendi ENUM tipi yerine bu yol seçildi: yeni bir değer eklemek
    (ör. ileride "neutral") yalnızca CHECK kısıtını değiştiren basit bir migration olur.
    Veritabanında enum'un adı değil değeri ("positive") saklanır.
    """
    return SAEnum(
        enum_cls,
        name=name,
        native_enum=False,
        create_constraint=constraint,
        length=20,
        values_callable=lambda members: [m.value for m in members],
        validate_strings=True,
    )
