from app.copilot.contracts import ClarificationQuery
from app.copilot.intent import infer_locale, local_intent, normalize
from app.copilot.render import (
    CLARIFICATIONS, default_presentation, provenance, render_answer, select_sections, translated,
)
from app.copilot.tools import fetch_evidence


def run_local(engine, data, dataset, scope, default_locale, fallback_reason=None, *, bundle=None):
    locale = data.locale or infer_locale(data.question, default_locale)
    if bundle is not None:
        return answer_for(bundle, scope, locale, "local", fallback_reason)
    intent = data.query or local_intent(normalize(data.question))
    if isinstance(intent, ClarificationQuery):
        return clarification(scope, locale, intent.arguments.reason, "local", fallback_reason)
    if not scope["has_data"]:
        return no_data(scope, locale, "local", fallback_reason)

    bundle = fetch_evidence(engine, dataset, scope["from"], scope["to"], intent)
    return answer_for(bundle, scope, locale, "local", fallback_reason)


def result(scope, locale, status, mode, answer, fallback_reason=None, evidence=()):
    return {"scope": scope, "locale": locale, "status": status, "mode": mode, "answer": answer,
            "fallback_reason": fallback_reason, "evidence": list(evidence)}


def clarification(scope, locale, reason, mode, fallback_reason=None):
    return result(scope, locale, "clarification", mode,
                  provenance(scope, locale) + "\n\n" + translated(CLARIFICATIONS[reason], locale), fallback_reason)


def no_data(scope, locale, mode, fallback_reason=None):
    message = translated(("Không có giao dịch trong khoảng ngày đã chọn. Hãy thử một kỳ khác.",
                          "There are no transactions in the selected period. Try a different date range."), locale)
    return result(scope, locale, "no_data", mode, provenance(scope, locale) + "\n\n" + message, fallback_reason)


def answer_for(bundle, scope, locale, mode, fallback_reason=None, presentation=None):
    sections = select_sections(bundle, presentation or default_presentation(bundle))
    return result(scope, locale, "answered", mode, render_answer(bundle, sections, scope, locale),
                  fallback_reason, bundle.items)
