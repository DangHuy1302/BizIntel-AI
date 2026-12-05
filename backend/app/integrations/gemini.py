import asyncio
import json
import logging
import os
from dataclasses import dataclass, field
from time import monotonic

from google import genai
from google.genai import errors, types
from httpx2 import TimeoutException, TransportError
from pydantic import ValidationError

from app.copilot.contracts import (
    PLANNER_QUERY, TOOL_ARGUMENTS, BreakdownQuery, ClarificationArguments, MetricEvidence, Presentation,
)

CALL_SECONDS = 6
TURN_SECONDS = 12
MAX_PROVIDER_BYTES = 4096
MAX_OUTPUT_TOKENS = 512
ENDPOINT = "https://generativelanguage.googleapis.com"
logging.getLogger("google.genai").setLevel(logging.CRITICAL + 1)


@dataclass(frozen=True, slots=True)
class GeminiConfig:
    enabled: bool
    model: str
    api_key: str = field(repr=False)

    @classmethod
    def from_environment(cls):
        return cls(os.getenv("GEMINI_ENABLED", "").strip().lower() == "true",
                   os.getenv("GEMINI_MODEL", "").strip(), os.getenv("GEMINI_API_KEY", "").strip())


class GeminiFailure(Exception):
    def __init__(self, reason):
        super().__init__(reason)
        self.reason = reason


DESCRIPTIONS = {
    "get_overview": "Summarize or compare revenue, gross profit, orders and customers for the fixed period.",
    "get_sales_trend": "Report daily or monthly revenue and gross-profit trend for the fixed period.",
    "get_sales_breakdown": "Rank products or categories by revenue or gross profit. Default top five.",
    "get_customer_summary": "Report new, returning and repeat customers and revenue per customer.",
    "request_clarification": "Ask for clarification when the business intent is ambiguous or unsupported.",
}

PLAN_INSTRUCTION = (
    "Choose exactly one declared function using only the supplied business signals. "
    "Use the fixed period. It is selected by the application and is not a tool argument. "
    "Use the optional typed hint when present. If signals do not identify a supported analysis, "
    "call request_clarification. Never return prose."
)
PRESENT_INSTRUCTION = (
    "Select presentation sections using only existing evidence IDs. "
    "For overview, select current-period overview metrics including revenue and gross_profit. "
    "For comparison, select exactly current revenue, comparison revenue and current revenue_growth_pct. "
    "For trend and ranking select every supplied ID. For customers select current-period metrics including customers. "
    "Use each template at most once. Output JSON matching the supplied schema. Never add facts, labels, or free text."
)


def payload_json(payload, invalid_reason):
    content = json.dumps(payload, separators=(",", ":"), ensure_ascii=True)
    if len(content.encode("utf-8")) > MAX_PROVIDER_BYTES:
        raise GeminiFailure(invalid_reason)
    return content


def provider_evidence(bundle):
    projected = []
    for item in bundle.items:
        if isinstance(item, MetricEvidence):
            projected.append({"id": item.id, "kind": item.kind, "metric": item.metric,
                              "period": item.period, "value": item.value, "unit": item.unit})
        else:
            projected.append({"id": item.id, "kind": item.kind, "group_by": item.group_by,
                              "revenue": item.revenue, "gross_profit": item.gross_profit})
    return projected


class GeminiAdapter:
    def __init__(self, config, *, client_factory=genai.Client):
        self.config = config
        self.client_factory = client_factory
        self.deadline = monotonic() + TURN_SECONDS
        self.calls = 0

    async def generate(self, content, config):
        seconds = min(CALL_SECONDS, self.deadline - monotonic())
        if seconds <= 0 or self.calls >= 2:
            raise GeminiFailure("gemini_timeout")
        self.calls += 1
        try:
            async with asyncio.timeout(seconds):
                client = self.client_factory(
                    api_key=self.config.api_key, enterprise=False, vertexai=False,
                    http_options=types.HttpOptions(
                        base_url=ENDPOINT, timeout=max(1, int(seconds * 1000)),
                        retry_options=types.HttpRetryOptions(attempts=1),
                    ),
                )
                async with client.aio as aio:
                    return await aio.models.generate_content(model=self.config.model, contents=content, config=config)
        except (TimeoutError, TimeoutException):
            raise GeminiFailure("gemini_timeout") from None
        except errors.APIError as error:
            if error.code == 429 or error.status == "RESOURCE_EXHAUSTED":
                raise GeminiFailure("gemini_quota") from None
            if error.code in {408, 504} or error.status == "DEADLINE_EXCEEDED":
                raise GeminiFailure("gemini_timeout") from None
            raise GeminiFailure("gemini_unavailable") from None
        except (TransportError, OSError):
            raise GeminiFailure("gemini_unavailable") from None

    async def plan(self, signals, known, scope, locale):
        payload = {"signals": signals, "locale": locale,
                   "period": {"from": scope["from"].isoformat(), "to_exclusive": scope["to"].isoformat()}}
        if isinstance(known, BreakdownQuery):
            payload["typed_hint"] = known.arguments.model_dump()
        declarations = [
            types.FunctionDeclaration(name=name, description=DESCRIPTIONS[name], parameters_json_schema=schema.model_json_schema())
            for name, schema in {**TOOL_ARGUMENTS, "request_clarification": ClarificationArguments}.items()
        ]
        try:
            response = await self.generate(payload_json(payload, "invalid_tool_call"), types.GenerateContentConfig(
                system_instruction=PLAN_INSTRUCTION,
                tools=[types.Tool(function_declarations=declarations)],
                tool_config=types.ToolConfig(function_calling_config=types.FunctionCallingConfig(mode="ANY")),
                automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
                automatic_continuation=False, candidate_count=1, temperature=0,
                thinking_config=types.ThinkingConfig(thinking_level="MINIMAL"), max_output_tokens=MAX_OUTPUT_TOKENS,
            ))
            calls = response.function_calls or []
            if len(response.candidates or []) != 1 or len(calls) != 1:
                raise GeminiFailure("invalid_tool_call")
            call = calls[0]
            return PLANNER_QUERY.validate_python({"name": call.name, "arguments": call.args if call.args is not None else {}})
        except (ValidationError, ValueError, TypeError):
            raise GeminiFailure("invalid_tool_call") from None

    async def present(self, bundle, scope, locale):
        payload = {"tool": bundle.query.name, "locale": locale, "evidence": provider_evidence(bundle),
                   "period": {"from": scope["from"].isoformat(), "to_exclusive": scope["to"].isoformat()}}
        try:
            response = await self.generate(payload_json(payload, "invalid_structured_output"), types.GenerateContentConfig(
                system_instruction=PRESENT_INSTRUCTION,
                response_mime_type="application/json", response_json_schema=Presentation.model_json_schema(),
                automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
                automatic_continuation=False, candidate_count=1, temperature=0,
                thinking_config=types.ThinkingConfig(thinking_level="MINIMAL"), max_output_tokens=MAX_OUTPUT_TOKENS,
            ))
            if len(response.candidates or []) != 1 or response.function_calls:
                raise GeminiFailure("invalid_structured_output")
            payload = response.text or ""
            if not payload or len(payload.encode("utf-8")) > MAX_PROVIDER_BYTES:
                raise GeminiFailure("invalid_structured_output")
            return Presentation.model_validate_json(payload)
        except (ValidationError, ValueError, TypeError):
            raise GeminiFailure("invalid_structured_output") from None
