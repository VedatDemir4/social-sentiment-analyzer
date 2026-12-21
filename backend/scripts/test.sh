#! /usr/bin/env bash
# Testleri kapsam (coverage) ölçümüyle çalıştırır.
set -e
set -x

coverage run -m pytest "$@"
coverage report
