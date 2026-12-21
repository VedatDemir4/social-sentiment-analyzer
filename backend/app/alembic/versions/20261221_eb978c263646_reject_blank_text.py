"""Boş metin kısıtlarını sıkılaştırır: yalnızca boşluktan oluşan yorum, başlık ve
etiketler de reddedilir.

Önceki kısıtlar yalnızca uzunluğun 0'dan büyük olmasını istiyordu; "   " geçiyordu.
Yeni kısıtlar en az bir boşluk-dışı karakter ister (PostgreSQL: `~ '\\S'`).
Alembic CHECK değişikliklerini otomatik algılamadığı için bu dosya elle yazıldı.

Revision ID: eb978c263646
Revises: 7543b1a2087f
Create Date: 2026-12-21 13:45:06.105413

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "eb978c263646"
down_revision: str | Sequence[str] | None = "7543b1a2087f"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _not_blank(column: str) -> sa.ColumnElement[bool]:
    return sa.column(column, sa.Text).regexp_match(r"\S")


def _not_empty(column: str) -> sa.ColumnElement[bool]:
    return sa.func.char_length(sa.column(column, sa.Text)) > 0


def upgrade() -> None:
    """Boşluk denetimli kısıtları ekler."""
    op.drop_constraint(op.f("ck_comments_text_not_empty"), "comments", type_="check")
    op.create_check_constraint(op.f("ck_comments_text_not_blank"), "comments", _not_blank("text"))

    op.drop_constraint(op.f("ck_analyses_title_not_empty"), "analyses", type_="check")
    op.create_check_constraint(op.f("ck_analyses_title_not_blank"), "analyses", _not_blank("title"))

    op.create_check_constraint(op.f("ck_tags_name_not_blank"), "tags", _not_blank("name"))


def downgrade() -> None:
    """Eski, yalnızca uzunluğa bakan kısıtlara döner."""
    op.drop_constraint(op.f("ck_tags_name_not_blank"), "tags", type_="check")

    op.drop_constraint(op.f("ck_analyses_title_not_blank"), "analyses", type_="check")
    op.create_check_constraint(op.f("ck_analyses_title_not_empty"), "analyses", _not_empty("title"))

    op.drop_constraint(op.f("ck_comments_text_not_blank"), "comments", type_="check")
    op.create_check_constraint(op.f("ck_comments_text_not_empty"), "comments", _not_empty("text"))
