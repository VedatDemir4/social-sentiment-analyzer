"""İngilizce sosyal medya yorumları için metin ön işleme.

Arayüzdeki `frontend/src/lib/preprocess.ts` ile aynı kuralları izler.
"""

import re

_ENTITIES: dict[str, str] = {
    "&amp;": "&",
    "&lt;": "<",
    "&gt;": ">",
    "&quot;": '"',
    "&#39;": "'",
    "&apos;": "'",
}
ENTITY_RE = re.compile(r"&(amp|lt|gt|quot|apos|#39);")
URL_RE = re.compile(r"\bhttps?://\S+|\bwww\.\S+", re.IGNORECASE)
MENTION_RE = re.compile(r"(^|[^\w])@(\w{1,15})")
HASHTAG_RE = re.compile(r"(^|[^\w&])#(\w+)")
EMOTICON_RE = re.compile(r"(^|\s)(<3|[:;=][-']?[)(DPp/|\]\[])(?=\s|$|[.,!?])")
ELONGATED_RE = re.compile(r"([a-z])\1{2,}", re.IGNORECASE)

POSITIVE_EMOTICONS: frozenset[str] = frozenset(
    {":)", ":-)", ":D", ":-D", ";)", ";-)", ":P", ":p", ":-P", "<3", ":]", "=)", "=D"}
)


def decode_entities(text: str) -> str:
    """HTML karakter varlıklarını (&amp;, &quot; vb.) çözer."""
    return ENTITY_RE.sub(lambda m: _ENTITIES.get(m.group(0), m.group(0)), text)


def squeeze(word: str, keep: int = 2) -> str:
    """Ardışık 3+ tekrarlanan harfleri kısaltır (ör. 'soooo' -> 'soo')."""
    return ELONGATED_RE.sub(lambda m: m.group(1) * keep, word)


def normalize(raw: str) -> str:
    """Metni duygu analizi modeli için normalleştirilmiş biçime çevirir."""
    text = decode_entities(raw)
    text = URL_RE.sub(" <url> ", text)
    text = MENTION_RE.sub(r"\1 <user> ", text)
    text = HASHTAG_RE.sub(r"\1\2", text)
    text = EMOTICON_RE.sub(
        lambda m: f"{m.group(1)} {'<smile>' if m.group(2) in POSITIVE_EMOTICONS else '<sad>'} ",
        text,
    )
    text = squeeze(text)
    return re.sub(r"\s+", " ", text).lower().strip()
