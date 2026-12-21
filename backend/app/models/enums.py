"""Veritabanında saklanan sabit değer kümeleri."""
import enum


class AnalysisType(str, enum.Enum):
    SINGLE = "single"  # tekli analiz: tek yorum
    BATCH = "batch"    # toplu analiz: dosya ya da yapıştırılan yorumlar


class AnalysisSource(str, enum.Enum):
    TEXT = "text"    # tekli analiz ekranına yazılan yorum
    PASTE = "paste"  # toplu analize alt alta yapıştırılan yorumlar
    FILE = "file"    # yüklenen CSV / TSV / TXT dosyası


class SentimentLabel(str, enum.Enum):
    POSITIVE = "positive"
    NEGATIVE = "negative"
