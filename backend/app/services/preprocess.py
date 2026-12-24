"""İngilizce sosyal medya yorumları için metin ön işleme.

Arayüzdeki `frontend/src/lib/preprocess.ts` ile aynı kuralları izler. Tek fark emojiler:
arayüz hepsini <emoji> yapar, burada duygusu bilinenler <smile> ya da <sad> olur.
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
# Tweet'lerde ve telefon klavyelerinde kesme işareti yerine kullanılan karakterler: can`t, can’t
APOSTROPHE_RE = re.compile(r"[`´‘’]")
URL_RE = re.compile(r"\bhttps?://\S+|\bwww\.\S+", re.IGNORECASE)
MENTION_RE = re.compile(r"(^|[^\w])@(\w{1,15})")
HASHTAG_RE = re.compile(r"(^|[^\w&])#(\w+)")
EMOTICON_RE = re.compile(r"(^|\s)(<3|[:;=][-']?[)(DPp/|\]\[])(?=\s|$|[.,!?])")
ELONGATED_RE = re.compile(r"([a-z])\1{2,}", re.IGNORECASE)

POSITIVE_EMOTICONS: frozenset[str] = frozenset(
    {":)", ":-)", ":D", ":-D", ";)", ";-)", ":P", ":p", ":-P", "<3", ":]", "=)", "=D"}
)

# Eğitim verisinde emoji yok ama :) ve benzerleri var. Emojiler onlarla aynı işarete
# çevrilir ki model, öğrendiği işaretlerin etkisini emojilere de uygulayabilsin.
POSITIVE_EMOJI: frozenset[str] = frozenset("😀😃😄😁😊😍🥰😘👍💕🎉🙌👏😂🤩😎💯✨🥳❤")
NEGATIVE_EMOJI: frozenset[str] = frozenset("😡😠😢😭😞😩😤👎💔🤬😒😔😫🙄")
_EMOJI_TOKENS = str.maketrans(
    dict.fromkeys(POSITIVE_EMOJI, " <smile> ") | dict.fromkeys(NEGATIVE_EMOJI, " <sad> ")
)

# Olumsuzluk en fazla bu kadar sonraki kelimeyi etkiler ve noktalamayı aşmaz.
NEGATION_WINDOW = 3
_NEGATOR_RE = re.compile(
    r"not|no|never|cannot|without|nothing"
    r"|(?:do|does|did|is|are|was|were|has|have|had|ca|wo|could|would|should|ai)n'?t"
)
_NEGATION_TOKEN_RE = re.compile(r"<\w+>|[a-z0-9_]+(?:'[a-z]+)*|!+|\?+|[.,;:]+")


def decode_entities(text: str) -> str:
    """HTML karakter varlıklarını (&amp;, &quot; vb.) çözer."""
    return ENTITY_RE.sub(lambda m: _ENTITIES.get(m.group(0), m.group(0)), text)


def squeeze(word: str, keep: int = 2) -> str:
    """Ardışık 3+ tekrarlanan harfleri kısaltır (ör. 'soooo' -> 'soo')."""
    return ELONGATED_RE.sub(lambda m: m.group(1) * keep, word)


def normalize(raw: str) -> str:
    """Metni duygu analizi modeli için normalleştirilmiş biçime çevirir."""
    text = APOSTROPHE_RE.sub("'", decode_entities(raw))
    text = URL_RE.sub(" <url> ", text)
    text = MENTION_RE.sub(r"\1 <user> ", text)
    text = HASHTAG_RE.sub(r"\1\2", text)
    text = EMOTICON_RE.sub(
        lambda m: f"{m.group(1)} {'<smile>' if m.group(2) in POSITIVE_EMOTICONS else '<sad>'} ",
        text,
    )
    text = text.translate(_EMOJI_TOKENS)
    text = squeeze(text)
    return re.sub(r"\s+", " ", text).lower().strip()


def mark_negation(normalized: str) -> str:
    """Olumsuzluk bildiren kelimeden sonrakileri işaretler: "don't love it" -> "don't not_love not_it".

    Böylece model "love" ile "don't love" ifadelerini iki ayrı kelime olarak öğrenir.
    """
    marked: list[str] = []
    remaining = 0
    for token in _NEGATION_TOKEN_RE.findall(normalized):
        if token[0] in ".,;:!?":
            remaining = 0
        elif _NEGATOR_RE.fullmatch(token):
            remaining = NEGATION_WINDOW
        elif remaining > 0 and not token.startswith("<"):
            remaining -= 1
            token = f"not_{token}"
        marked.append(token)
    return " ".join(marked)
