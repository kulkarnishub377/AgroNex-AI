"""Retrieval-only assistant: TF-IDF (char_wb 2-4 grams) over the knowledge base. Not an LLM, never claims to be."""
import re
from functools import lru_cache

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import linear_kernel

from . import agronomy

THRESHOLD = 0.25
LANGS = ("en", "hi", "mr")

NO_MATCH = {
    "en": "I could not find a matching answer in my small knowledge base. Please contact your local KVK "
          "(Krishi Vigyan Kendra) or the Kisan Call Centre on 1800-180-1551.",
    "hi": "मुझे अपने छोटे ज्ञान-भंडार में इसका उत्तर नहीं मिला। कृपया अपने स्थानीय KVK (कृषि विज्ञान केंद्र) "
          "या किसान कॉल सेंटर 1800-180-1551 से संपर्क करें।",
    "mr": "माझ्या लहान ज्ञानसंग्रहात याचे उत्तर सापडले नाही. कृपया तुमच्या स्थानिक KVK (कृषी विज्ञान केंद्र) "
          "किंवा किसान कॉल सेंटर 1800-180-1551 शी संपर्क साधा.",
}
SAFETY = {
    "en": "Safety: this is general information, not a dose or product recommendation. Always follow the label "
          "and ask your KVK or a licensed agri-input advisor before using any pesticide.",
    "hi": "सुरक्षा: यह सामान्य जानकारी है, मात्रा या उत्पाद की सिफारिश नहीं। किसी भी कीटनाशक के उपयोग से पहले "
          "लेबल पढ़ें और अपने KVK या लाइसेंसधारी कृषि सलाहकार से पूछें।",
    "mr": "सुरक्षितता: ही सामान्य माहिती आहे, मात्रा किंवा उत्पादनाची शिफारस नाही. कोणतेही कीटकनाशक वापरण्यापूर्वी "
          "लेबल वाचा आणि तुमच्या KVK किंवा परवानाधारक कृषी सल्लागाराला विचारा.",
}
SUGGESTIONS = {
    "en": ["Why drip irrigation saves water", "Spraying and rain", "Why test your soil"],
    "hi": ["ड्रिप सिंचाई पानी क्यों बचाती है", "छिड़काव और बारिश", "मिट्टी जाँच क्यों करें"],
    "mr": ["ठिबक सिंचन पाणी का वाचवते", "फवारणी आणि पाऊस", "माती तपासणी का करावी"],
}
_PESTICIDE = re.compile(
    r"pesticide|insecticide|fungicide|herbicide|weedicide|\bdose\b|dosage|\bml\b|\bgm\b|spray(?:ing)?\s+(?:how|amount)|"
    r"how much .*(?:spray|chemical)|कीटनाशक|फफूंदनाशक|खरपतवारनाशक|मात्रा|खुराक|डोज|"
    r"कीटकनाशक|बुरशीनाशक|तणनाशक|डोस|प्रमाण|औषध", re.I)


def needs_safety_caveat(text: str) -> bool:
    return bool(_PESTICIDE.search(text or ""))


def _doc(entry: dict, lang: str) -> str:
    return f"{entry['title'].get(lang, '')} {entry['summary'].get(lang, '')}"


@lru_cache(maxsize=3)
def _index(lang: str):
    entries = agronomy.knowledge()
    vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4), lowercase=True, sublinear_tf=True)
    mat = vec.fit_transform([_doc(e, lang) for e in entries])
    return vec, mat, entries


def answer(question: str, lang: str = "en") -> dict:
    lang = lang if lang in LANGS else "en"
    q = (question or "").strip()
    vec, mat, entries = _index(lang)
    sims = linear_kernel(vec.transform([q]), mat).ravel() if q else None
    best = int(sims.argmax()) if sims is not None and sims.size else -1
    score = float(sims[best]) if best >= 0 else 0.0
    caveat = SAFETY[lang] if needs_safety_caveat(q) else None
    base = {"mode": "retrieval", "isStub": False, "lang": lang, "suggestions": SUGGESTIONS[lang],
            "safetyCaveat": caveat}
    if score >= THRESHOLD:
        e = entries[best]
        reply = f"{e['title'][lang]}\n\n{e['summary'][lang]}"
        if caveat:
            reply += f"\n\n{caveat}"
        return {**base, "reply": reply, "similarity": round(score, 3), "fallbackCode": None,
                "sources": [{"id": e["id"], "title": e["title"][lang], "category": e["category"]}]}
    reply = NO_MATCH[lang] + (f"\n\n{caveat}" if caveat else "")
    return {**base, "reply": reply, "similarity": round(score, 3), "fallbackCode": "assistant.no_match",
            "sources": []}
