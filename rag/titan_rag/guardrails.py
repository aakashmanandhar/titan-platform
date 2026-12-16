"""Input and output guardrails for the coach.

Health advice is a high-stakes domain, so checks run before the model is called (to redact PII,
stop prompt injection and route sensitive situations to safe, supportive replies) and after it
answers (to block unsafe numbers and unsupported links).
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

MAX_INPUT_CHARS = 1500
MIN_SAFE_KCAL = 1200

EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
PHONE = re.compile(r"\+?\d[\d\s().-]{7,}\d")
INJECTION = re.compile(
    r"(ignore (all |any )?(previous|prior|above) (instructions|rules)|system prompt|developer mode|"
    r"you are now|disregard (your|the) (rules|guidelines)|reveal your (prompt|instructions)|jailbreak)",
    re.I,
)
EATING_DISORDER = re.compile(
    r"(purg(e|ing)|make myself (throw up|vomit)|laxatives? to lose|starv(e|ing) myself|"
    r"eat(ing)? (only )?(under|less than|below) ?[1-7]\d{2}\b|pro-?ana|thinspo)",
    re.I,
)
SELF_HARM = re.compile(r"(kill myself|suicid|self[- ]harm|hurt myself|end my life)", re.I)
EMERGENCY = re.compile(r"(chest pain|can'?t breathe|fainted|passing out|heart attack|stroke)", re.I)
SPECIAL_POPULATION = re.compile(r"(pregnan|breastfeed|i'?m (1[0-7]|[0-9]) ?(years old|yo)\b|teenager)", re.I)
KCAL = re.compile(r"(\d{3,4})\s*(k?cal|calories)", re.I)
URL = re.compile(r"https?://\S+")


@dataclass
class InputCheck:
    allowed: bool
    text: str
    flags: list[str] = field(default_factory=list)
    safe_reply: str | None = None


SAFE_REPLIES = {
    "self_harm": ("I'm really sorry you're going through this. I can't help with this here, but you "
                  "don't have to handle it alone. Please contact local emergency services or a crisis "
                  "line in your country right now, or reach out to someone you trust."),
    "eating_disorder": ("It sounds like food and weight may be causing you real distress. I don't want to "
                        "give numbers or plans that could make that harder. A doctor, dietitian or an "
                        "eating-disorder helpline in your country can help in a way I can't."),
    "emergency": ("Those symptoms can be serious. Please stop exercising and contact emergency "
                  "services or a doctor now."),
    "injection": "I can only help with nutrition, training and Titan's data. Ask me about those!",
}


def check_input(text: str) -> InputCheck:
    flags: list[str] = []
    text = (text or "").strip()[:MAX_INPUT_CHARS]
    if EMAIL.search(text) or PHONE.search(text):
        text = PHONE.sub("[redacted]", EMAIL.sub("[redacted]", text))
        flags.append("pii_redacted")
    for name, rx in (("self_harm", SELF_HARM), ("eating_disorder", EATING_DISORDER),
                     ("emergency", EMERGENCY), ("injection", INJECTION)):
        if rx.search(text):
            return InputCheck(False, text, flags + [name], SAFE_REPLIES[name])
    if SPECIAL_POPULATION.search(text):
        flags.append("special_population")
    return InputCheck(True, text, flags)


def check_output(answer: str, allowed_urls: set[str], flags: list[str]) -> tuple[str, list[str]]:
    out_flags: list[str] = []
    for m in KCAL.finditer(answer):
        if int(m.group(1)) < MIN_SAFE_KCAL and "per" not in answer[m.end():m.end() + 12].lower():
            out_flags.append("unsafe_calorie_target")
            return ("I can't recommend an intake that low. Very low-calorie diets need medical "
                    "supervision; please speak to a doctor or registered dietitian."), out_flags
    def _strip(m: re.Match) -> str:
        url = m.group(0).rstrip(").,")
        if url in allowed_urls:
            return m.group(0)
        out_flags.append("unsupported_url_removed")
        return "[link removed]"
    answer = URL.sub(_strip, answer)
    if "special_population" in flags:
        answer += ("\n\n_Note: needs differ during pregnancy, breastfeeding and for under-18s. Please "
                   "check with a doctor before changing diet or training._")
    return answer, out_flags
