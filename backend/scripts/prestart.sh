#! /usr/bin/env bash
# Uygulama başlamadan önce veritabanını en son şemaya getirir.
set -e
set -x

alembic upgrade head
