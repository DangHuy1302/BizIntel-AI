from datetime import timedelta
from decimal import Decimal

from app.copilot.contracts import (
    BreakdownQuery, CustomersQuery, MetricEvidence, OverviewQuery, Presentation, RankedEvidence, Section, TimeEvidence,
)
from app.copilot.tools import CUSTOMER_METRICS, OVERVIEW_METRICS

METRIC_LABELS = {
    "revenue": ("Doanh thu", "Revenue"),
    "gross_profit": ("Lợi nhuận gộp", "Gross profit"),
    "orders": ("Số đơn hàng", "Orders"),
    "customers": ("Số khách hàng", "Customers"),
    "gross_margin_pct": ("Biên lợi nhuận gộp", "Gross margin"),
    "revenue_growth_pct": ("Tăng trưởng doanh thu", "Revenue growth"),
    "new_customers": ("Khách mới", "New customers"),
    "returning_customers": ("Khách quay lại", "Returning customers"),
    "repeat_customers": ("Khách mua lặp", "Repeat customers"),
    "returning_rate_pct": ("Tỷ lệ quay lại", "Returning customer rate"),
    "repeat_rate_pct": ("Tỷ lệ mua lặp", "Repeat purchase rate"),
    "average_customer_revenue": ("Doanh thu bình quân mỗi khách", "Average revenue per customer"),
}
CLARIFICATIONS = {
    "scope_mismatch": (
        "Hãy chọn khoảng ngày cần phân tích ở bộ lọc rồi gửi lại câu hỏi.",
        "Select the requested dates with the date filter, then ask again.",
    ),
    "ambiguous": (
        "Bạn muốn xem KPI, xu hướng, xếp hạng hay hành vi khách hàng? Hãy chọn một câu hỏi mẫu hoặc nêu rõ chỉ số.",
        "Which would you like to see: KPIs, trends, rankings, or customer activity? Try a sample or specify a metric.",
    ),
    "unsupported": (
        "Câu hỏi nằm ngoài phạm vi phân tích. Hãy hỏi về KPI, xu hướng ngày/tháng, xếp hạng sản phẩm/danh mục hoặc hành vi khách hàng.",
        "This question is outside the supported analysis. Ask about KPIs, daily/monthly trends, product/category rankings, or customer activity.",
    ),
}

TEMPLATES = {
    OverviewQuery.__name__: {"overview", "comparison"},
    CustomersQuery.__name__: {"customers"},
    BreakdownQuery.__name__: {"ranking"},
}


def translated(value, locale):
    return value[0 if locale == "vi" else 1]


def date_label(day, locale):
    return day.strftime("%d/%m/%Y") if locale == "vi" else day.isoformat()


def period_label(start, end, locale):
    return f"{date_label(start, locale)} – {date_label(end - timedelta(days=1), locale)}"


def amount(value, locale):
    formatted = f"{int(value):,}"
    return formatted.replace(",", ".") if locale == "vi" else formatted


def format_metric(item, locale):
    if item.value is None:
        return translated(("chưa xác định", "unavailable"), locale)
    if item.unit == "percent":
        value = str(item.value)
        return (value.replace(".", ",") if locale == "vi" else value) + "%"
    return amount(item.value, locale) + (" VND" if item.unit == "VND" else "")


def default_presentation(bundle):
    if isinstance(bundle.query, OverviewQuery):
        current = [item.id for item in bundle.items if item.period == "current" and item.metric in OVERVIEW_METRICS]
        comparison = [item.id for item in bundle.items if item.metric in {"revenue", "revenue_growth_pct"}]
        return Presentation(sections=[
            Section(template_id="overview", evidence_ids=current),
            Section(template_id="comparison", evidence_ids=comparison),
        ])
    template = {"get_sales_trend": "trend", "get_sales_breakdown": "ranking",
                "get_customer_summary": "customers"}[bundle.query.name]
    return Presentation(sections=[Section(template_id=template, evidence_ids=[item.id for item in bundle.items])])


def select_sections(bundle, presentation):
    allowed = TEMPLATES.get(type(bundle.query).__name__, {"trend"})
    sections = []
    used = set()
    for section in presentation.sections:
        template = section.template_id
        ids = set(section.evidence_ids)
        selected = [item for item in bundle.items if item.id in ids]
        if template not in allowed or template in used or len(selected) != len(section.evidence_ids):
            raise ValueError("Unexpected template or evidence reference.")
        used.add(template)
        if template in {"overview", "customers"}:
            key_metrics = ({"revenue", "gross_profit"} if template == "overview" else {"customers"})
            allowed_metrics = set(OVERVIEW_METRICS if template == "overview" else CUSTOMER_METRICS)
            if (any(not isinstance(item, MetricEvidence) or item.period != "current" or item.metric not in allowed_metrics
                    for item in selected) or not key_metrics <= {item.metric for item in selected}):
                raise ValueError("Current-period metrics required.")
        elif template == "comparison":
            required = {("current", "revenue"), ("comparison", "revenue"), ("current", "revenue_growth_pct")}
            if (any(not isinstance(item, MetricEvidence) for item in selected)
                    or {(item.period, item.metric) for item in selected} != required):
                raise ValueError("Comparison requires the current and previous revenue and growth.")
        elif template in {"ranking", "trend"} and ids != {item.id for item in bundle.items}:
            raise ValueError("Ranking and trend require the complete ordered evidence.")
        sections.append((template, selected))
    return sections


def render_answer(bundle, sections, scope, locale):
    lines = [provenance(scope, locale)]
    for template, evidence in sections:
        if template in {"overview", "customers"}:
            lines.append("\n".join(
                f"{translated(METRIC_LABELS[item.metric], locale)}: {format_metric(item, locale)}."
                for item in evidence
            ))
            if template == "customers":
                lines.append(translated((
                    "Khách quay lại từng mua trước kỳ. Khách mua lặp có ít nhất hai đơn trong kỳ.",
                    "Returning customers bought before the period. Repeat customers placed at least two orders within it.",
                ), locale))
        elif template == "comparison":
            previous = next(item for item in evidence if item.period == "comparison")
            current = next(item for item in evidence if item.period == "current" and item.metric == "revenue")
            growth = next(item for item in evidence if item.metric == "revenue_growth_pct")
            previous_period = period_label(*bundle.comparison, locale)
            difference = int(current.value) - int(previous.value)
            change = format_metric(growth, locale)
            if growth.value is None:
                growth_line = translated(("Tăng trưởng chưa xác định vì doanh thu kỳ trước bằng 0.",
                                          "Growth is unavailable because previous-period revenue was zero."), locale)
            elif difference == 0:
                growth_line = translated(("Doanh thu bằng kỳ trước.", "Revenue matched the previous period."), locale)
            else:
                positive = difference > 0
                direction = translated(("tăng", "rose") if positive else ("giảm", "fell"), locale)
                change = (translated(("dưới 0,01%", "by less than 0.01%"), locale)
                          if Decimal(growth.value) == 0 else change.lstrip("-"))
                growth_line = translated((f"Doanh thu {direction} {change} so với kỳ trước.",
                                          f"Revenue {direction} {change} versus the previous period."), locale)
            if not any(name == "overview" for name, _ in sections):
                lines.append(translated((f"Doanh thu kỳ này: {format_metric(current, locale)}.",
                                         f"Current-period revenue: {format_metric(current, locale)}."), locale))
            lines.append(translated((
                f"Doanh thu kỳ trước ({previous_period}): {format_metric(previous, locale)}. {growth_line}",
                f"Previous-period revenue ({previous_period}): {format_metric(previous, locale)}. {growth_line}",
            ), locale))
        elif template == "trend":
            start, end = evidence[0], evidence[-1]
            assert isinstance(start, TimeEvidence) and isinstance(end, TimeEvidence)
            if len(evidence) == 1:
                label = start.group_key[:7] if start.group_by == "month" else start.group_key
                revenue, profit = amount(start.revenue, locale), amount(start.gross_profit, locale)
                lines.append(translated((f"{label}: Doanh thu {revenue} VND, lợi nhuận gộp {profit} VND.",
                                         f"{label}: Revenue {revenue} VND, gross profit {profit} VND."), locale))
                continue
            peak = max(evidence, key=lambda item: int(item.revenue))
            if bundle.truncated:
                lines.append(translated((
                    f"Minh họa {len(evidence)} mốc gần nhất trong kỳ đã chọn.",
                    f"Showing the last {len(evidence)} buckets within the selected period.",
                ), locale))
            lines.append(translated((
                f"Doanh thu từ {amount(start.revenue, locale)} VND ({start.group_key}) đến "
                f"{amount(end.revenue, locale)} VND ({end.group_key}). "
                f"Trong các mốc hiển thị, doanh thu cao nhất là {amount(peak.revenue, locale)} VND ({peak.group_key}).",
                f"Revenue went from {amount(start.revenue, locale)} VND ({start.group_key}) to "
                f"{amount(end.revenue, locale)} VND ({end.group_key}). "
                f"The highest revenue shown was {amount(peak.revenue, locale)} VND ({peak.group_key}).",
            ), locale))
        else:
            title = translated(METRIC_LABELS[bundle.query.arguments.metric], locale)
            head = translated((f"Xếp hạng theo {title.lower()}.", f"Ranking by {title.lower()}."), locale)
            rows = []
            for item in evidence:
                assert isinstance(item, RankedEvidence)
                label = item.label or translated(("Chưa phân loại", "Uncategorized"), locale)
                selected = getattr(item, bundle.query.arguments.metric)
                rows.append(f"{item.rank}. {label}: {amount(selected, locale)} VND")
            lines.append(head + "\n" + "\n".join(rows))
    return "\n\n".join(lines)


def provenance(scope, locale):
    period = period_label(scope["from"], scope["to"], locale)
    return translated((f"Nguồn: {scope['source_name']} · Kỳ: {period}.",
                       f"Source: {scope['source_name']} · Period: {period}."), locale)
