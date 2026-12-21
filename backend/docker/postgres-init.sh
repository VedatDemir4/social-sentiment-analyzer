#!/bin/sh
# İlk açılışta testler için ayrı bir veritabanı oluşturur.
set -e
createdb --username "$POSTGRES_USER" --owner "$POSTGRES_USER" izlek_test
