"""Veritabanında saklanan sabit değer kümeleri."""

import enum


class AnalysisType(enum.StrEnum):
    SINGLE = "single"  # tekli analiz: tek yorum
    BATCH = "batch"  # toplu analiz: dosya ya da yapıştırılan yorumlar


class AnalysisSource(enum.StrEnum):
    TEXT = "text"  # tekli analiz ekranına yazılan yorum
    PASTE = "paste"  # toplu analize alt alta yapıştırılan yorumlar
    FILE = "file"  # yüklenen CSV / TSV / TXT dosyası


class SentimentLabel(enum.StrEnum):
    POSITIVE = "positive"
    NEGATIVE = "negative"
