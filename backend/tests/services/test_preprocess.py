import pytest

from app.services.preprocess import mark_negation, normalize


@pytest.mark.parametrize("text", ["I can't wait", "I can`t wait", "I can’t wait"])
def test_apostrophe_variants_are_unified(text: str) -> None:
    assert normalize(text) == "i can't wait"


def test_known_emoji_become_sentiment_tokens() -> None:
    assert normalize("done 😡") == "done <sad>"
    assert normalize("nice❤️").startswith("nice <smile>")


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("i don't love it", "i don't not_love not_it"),
        ("not one two three four", "not not_one not_two not_three four"),
        ("not bad, great", "not not_bad , great"),
        ("no <url> here", "no <url> not_here"),
        ("i love it", "i love it"),
    ],
)
def test_mark_negation(text: str, expected: str) -> None:
    assert mark_negation(text) == expected
