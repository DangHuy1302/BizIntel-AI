from fastapi.concurrency import run_in_threadpool

from app.copilot.contracts import ClarificationQuery
from app.copilot.intent import business_signals, infer_locale, local_intent, normalize, restricted_intent
from app.copilot.service import answer_for, clarification, no_data, run_local
from app.copilot.tools import fetch_evidence
from app.integrations.gemini import GeminiAdapter, GeminiConfig, GeminiFailure


async def run_gemini(engine, data, dataset, scope, default_locale, *, config=None, adapter_factory=GeminiAdapter):
    config = config or GeminiConfig.from_environment()
    if not config.enabled or not (config.api_key and config.model):
        reason = "gemini_disabled" if not config.enabled else "gemini_unconfigured"
        return await run_in_threadpool(run_local, engine, data, dataset, scope, default_locale, reason)

    text = normalize(data.question)
    locale = data.locale or infer_locale(data.question, default_locale)
    restricted = restricted_intent(text)
    if restricted:
        return clarification(scope, locale, restricted, "local")
    signals = business_signals(text)
    known = local_intent(text)
    if not signals:
        return await run_in_threadpool(run_local, engine, data, dataset, scope, default_locale)
    if not scope["has_data"]:
        return no_data(scope, locale, "local")

    adapter = adapter_factory(config)
    try:
        query = await adapter.plan(signals, known, scope, locale)
        # A recognized explicit request keeps its tool and arguments, even when the model disagrees.
        if not isinstance(known, ClarificationQuery) and query != known:
            raise GeminiFailure("invalid_tool_call")
    except GeminiFailure as failure:
        return await run_in_threadpool(run_local, engine, data, dataset, scope, default_locale, failure.reason)
    if isinstance(query, ClarificationQuery):
        return clarification(scope, locale, query.arguments.reason, "gemini")

    bundle = await run_in_threadpool(fetch_evidence, engine, dataset, scope["from"], scope["to"], query)
    try:
        presentation = await adapter.present(bundle, scope, locale)
        return answer_for(bundle, scope, locale, "gemini", presentation=presentation)
    except GeminiFailure as failure:
        reason = failure.reason
    except ValueError:
        reason = "invalid_structured_output"
    return answer_for(bundle, scope, locale, "local", reason)
