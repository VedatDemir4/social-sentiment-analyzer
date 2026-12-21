#!/bin/sh
# PostgreSQL konteyneri ilk kez açılırken testler için ayrı bir veritabanı oluşturur.
set -e
createdb --username "$POSTGRES_USER" --owner "$POSTGRES_USER" "${POSTGRES_DB}_test"
