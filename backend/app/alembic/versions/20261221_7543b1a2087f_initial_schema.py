"""İlk şema: İzlek veritabanının tüm tabloları.

Tablolar: datasets, ml_models, analyses, comments, predictions, feedback,
tags, analysis_tags. Bu dosya ORM modellerinden `alembic revision --autogenerate`
ile üretildi.

Revision ID: 7543b1a2087f
Revises: 
Create Date: 2026-12-21 12:50:23.005011

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '7543b1a2087f'
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Tabloları oluşturur."""
    op.create_table('analyses',
    sa.Column('id', sa.Uuid(), server_default=sa.text('gen_random_uuid()'), nullable=False),
    sa.Column('type', sa.Enum('single', 'batch', name='analysis_type', native_enum=False, create_constraint=True, length=20), nullable=False),
    sa.Column('source', sa.Enum('text', 'paste', 'file', name='analysis_source', native_enum=False, create_constraint=True, length=20), nullable=False),
    sa.Column('title', sa.String(length=300), nullable=False),
    sa.Column('source_filename', sa.String(length=255), nullable=True),
    sa.Column('column_mapping', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("(source = 'file') = (source_filename IS NOT NULL)", name=op.f('ck_analyses_filename_only_for_file')),
    sa.CheckConstraint("type = 'single' AND source = 'text' OR type = 'batch' AND source != 'text'", name=op.f('ck_analyses_type_matches_source')),
    sa.CheckConstraint('char_length(title) > 0', name=op.f('ck_analyses_title_not_empty')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_analyses'))
    )
    op.create_index('ix_analyses_type_created_at', 'analyses', ['type', sa.literal_column('created_at DESC')], unique=False)
    op.create_table('datasets',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('name', sa.String(length=200), nullable=False),
    sa.Column('source_url', sa.String(length=500), nullable=True),
    sa.Column('description', sa.Text(), nullable=True),
    sa.Column('row_count', sa.Integer(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint('row_count >= 0', name=op.f('ck_datasets_row_count_non_negative')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_datasets')),
    sa.UniqueConstraint('name', name=op.f('uq_datasets_name'))
    )
    op.create_table('tags',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('name', sa.String(length=40), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint('char_length(name) BETWEEN 1 AND 40', name=op.f('ck_tags_name_length')),
    sa.CheckConstraint('name = lower(name)', name=op.f('ck_tags_name_lowercase')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_tags')),
    sa.UniqueConstraint('name', name=op.f('uq_tags_name'))
    )
    op.create_table('analysis_tags',
    sa.Column('analysis_id', sa.Uuid(), nullable=False),
    sa.Column('tag_id', sa.BigInteger(), nullable=False),
    sa.ForeignKeyConstraint(['analysis_id'], ['analyses.id'], name=op.f('fk_analysis_tags_analysis_id_analyses'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['tag_id'], ['tags.id'], name=op.f('fk_analysis_tags_tag_id_tags'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('analysis_id', 'tag_id', name=op.f('pk_analysis_tags'))
    )
    op.create_index('ix_analysis_tags_tag_id', 'analysis_tags', ['tag_id'], unique=False)
    op.create_table('comments',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('analysis_id', sa.Uuid(), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.Column('text', sa.Text(), nullable=False),
    sa.Column('platform', sa.String(length=50), nullable=True),
    sa.Column('posted_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('posted_at_raw', sa.String(length=100), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint('char_length(text) > 0', name=op.f('ck_comments_text_not_empty')),
    sa.CheckConstraint('position >= 0', name=op.f('ck_comments_position_non_negative')),
    sa.ForeignKeyConstraint(['analysis_id'], ['analyses.id'], name=op.f('fk_comments_analysis_id_analyses'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_comments')),
    sa.UniqueConstraint('analysis_id', 'position', name=op.f('uq_comments_analysis_id_position'))
    )
    op.create_table('ml_models',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('dataset_id', sa.BigInteger(), nullable=True),
    sa.Column('name', sa.String(length=100), nullable=False),
    sa.Column('version', sa.String(length=50), nullable=False),
    sa.Column('algorithm', sa.String(length=100), nullable=True),
    sa.Column('accuracy', sa.Double(), nullable=True),
    sa.Column('f1_score', sa.Double(), nullable=True),
    sa.Column('metrics', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    sa.Column('artifact_path', sa.String(length=500), nullable=True),
    sa.Column('is_active', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('trained_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint('accuracy BETWEEN 0 AND 1', name=op.f('ck_ml_models_accuracy_range')),
    sa.CheckConstraint('f1_score BETWEEN 0 AND 1', name=op.f('ck_ml_models_f1_score_range')),
    sa.ForeignKeyConstraint(['dataset_id'], ['datasets.id'], name=op.f('fk_ml_models_dataset_id_datasets'), ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_ml_models')),
    sa.UniqueConstraint('name', 'version', name=op.f('uq_ml_models_name_version'))
    )
    op.create_index(op.f('ix_ml_models_dataset_id'), 'ml_models', ['dataset_id'], unique=False)
    op.create_index('uq_ml_models_one_active', 'ml_models', ['is_active'], unique=True, postgresql_where=sa.text('is_active'))
    op.create_table('predictions',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('comment_id', sa.BigInteger(), nullable=False),
    sa.Column('model_id', sa.BigInteger(), nullable=False),
    sa.Column('prob_positive', sa.Double(), nullable=False),
    sa.Column('label', sa.Enum('positive', 'negative', name='sentiment_label', native_enum=False, length=20), sa.Computed("CASE WHEN (prob_positive >= 0.5) THEN 'positive' ELSE 'negative' END", persisted=True), nullable=False),
    sa.Column('highlights', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    sa.Column('latency_ms', sa.Integer(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint('latency_ms >= 0', name=op.f('ck_predictions_latency_non_negative')),
    sa.CheckConstraint('prob_positive BETWEEN 0 AND 1', name=op.f('ck_predictions_prob_positive_range')),
    sa.ForeignKeyConstraint(['comment_id'], ['comments.id'], name=op.f('fk_predictions_comment_id_comments'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['model_id'], ['ml_models.id'], name=op.f('fk_predictions_model_id_ml_models'), ondelete='RESTRICT'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_predictions')),
    sa.UniqueConstraint('comment_id', 'model_id', name=op.f('uq_predictions_comment_id_model_id'))
    )
    op.create_index(op.f('ix_predictions_model_id'), 'predictions', ['model_id'], unique=False)
    op.create_table('feedback',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('prediction_id', sa.BigInteger(), nullable=False),
    sa.Column('corrected_label', sa.Enum('positive', 'negative', name='corrected_label', native_enum=False, create_constraint=True, length=20), nullable=False),
    sa.Column('note', sa.Text(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['prediction_id'], ['predictions.id'], name=op.f('fk_feedback_prediction_id_predictions'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_feedback')),
    sa.UniqueConstraint('prediction_id', name=op.f('uq_feedback_prediction_id'))
    )


def downgrade() -> None:
    """Tabloları siler (tüm veri kaybolur)."""
    op.drop_table('feedback')
    op.drop_index(op.f('ix_predictions_model_id'), table_name='predictions')
    op.drop_table('predictions')
    op.drop_index('uq_ml_models_one_active', table_name='ml_models', postgresql_where=sa.text('is_active'))
    op.drop_index(op.f('ix_ml_models_dataset_id'), table_name='ml_models')
    op.drop_table('ml_models')
    op.drop_table('comments')
    op.drop_index('ix_analysis_tags_tag_id', table_name='analysis_tags')
    op.drop_table('analysis_tags')
    op.drop_table('tags')
    op.drop_table('datasets')
    op.drop_index('ix_analyses_type_created_at', table_name='analyses')
    op.drop_table('analyses')
