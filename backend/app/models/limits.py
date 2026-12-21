"""Sütun uzunluk sınırları.

Veritabanı bu sınırları aşan değeri reddeder ve o işlemdeki bütün kayıtlar
geri alınır. API şemaları (Pydantic) aynı sabitleri kullanarak gelen veriyi
veritabanına ulaşmadan doğrulamalı ya da kısaltmalı.
"""

DATASET_NAME_MAX = 200
URL_MAX = 500

MODEL_NAME_MAX = 100
MODEL_VERSION_MAX = 50
MODEL_ALGORITHM_MAX = 100
ARTIFACT_PATH_MAX = 500

ANALYSIS_TITLE_MAX = 300
SOURCE_FILENAME_MAX = 255

PLATFORM_MAX = 50
POSTED_AT_RAW_MAX = 100

TAG_MAX = 40
