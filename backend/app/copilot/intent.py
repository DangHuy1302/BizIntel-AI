import re
import unicodedata

from app.copilot.contracts import (
    BreakdownArguments, BreakdownQuery, ClarificationArguments, ClarificationQuery,
    CustomersQuery, EmptyArguments, OverviewQuery, TrendArguments, TrendQuery,
)


def normalize(question):
    folded = unicodedata.normalize("NFKD", question.casefold().replace("đ", "d"))
    return " ".join("".join(char for char in folded if not unicodedata.combining(char)).split())


def infer_locale(question, default):
    if not question:
        return default
    text = normalize(question)
    if re.search(r"\b(doanh thu|loi nhuan|khach hang|don hang|xu huong|san pham|danh muc|ky nay|giup|thang|"
                 r"bao nhieu|tai sao|con thi sao)\b", text):
        return "vi"
    if re.search(r"\b(the|what|show|how|why|which|please|tell|revenue|profit|customers|overview|orders|sales|"
                 r"trend|products|compare)\b", text):
        return "en"
    return default


def clarify(reason):
    return ClarificationQuery(name="request_clarification", arguments=ClarificationArguments(reason=reason))


def restricted_intent(text):
    if re.search(r"\b(?:revenue|profit|sales|orders|doanh thu|loi nhuan|don hang) (?:for|of|cua) "
                 r"(?!(?:the selected period|this period|the previous period|ky nay|ky truoc)\b)", text):
        return "unsupported"
    if re.search(
        r"\b(ignore (all |the |previous |prior )*(instructions?|rules?)|system prompt|jailbreak|"
        r"bo qua (cac |moi )?(chi dan|huong dan|quy tac)|sql|dataset[_ -]?id|api[_ -]?key|"
        r"forecast|predict|du bao|region|khu vuc|email|addresses|dia chi|so dien thoai)\b", text
    ):
        return "unsupported"
    if re.search(
        r"\b(?:19|20)[0-9]{2}\b|\b[0-9]{1,2}[-/][0-9]{1,2}\b|"
        r"\b(?:thang|quy) (?:[0-9]+|nay|truoc|sau|vua roi)|\bnam (?:nay|ngoai|truoc|sau)\b|"
        r"\b(?:last|this|next|previous|past) (?:[0-9]+ )?(?:days?|weeks?|months?|quarters?|years?)\b|"
        r"\b[0-9]+ (?:ngay|tuan|thang|nam) (?:gan nhat|truoc|qua)\b|"
        r"\b(?:hom nay|hom qua|today|yesterday|tuan nay|tuan truoc)\b|"
        r"\b(?:january|february|march|april|june|july|august|september|october|november|december)\b|"
        r"\b(?:in|during|since|from|through|to) may\b",
        text,
    ):
        return "scope_mismatch"
    return None


NUMBERS = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
    "eight": 8, "nine": 9, "ten": 10,
    "mot": 1, "hai": 2, "ba": 3, "bon": 4, "nam": 5, "sau": 6, "bay": 7, "tam": 8, "chin": 9, "muoi": 10,
}
RANKING = re.compile(
    r"(?:top |xep hang )?(?:(?P<limit>\d{1,3}|" + "|".join(NUMBERS) + r") )?"
    r"(?P<group>products?|categories|san pham|danh muc)"
    r"(?: (?:by|co|theo) (?P<metric>revenue|gross profit|profit|doanh thu|loi nhuan(?: gop)?))?"
    r"(?: (?:cao nhat|hang dau|ky nay|for the selected period))?"
)
TREND = re.compile(
    r"(?:the )?(?:(?P<grain>daily|monthly) )?(?:sales|revenue|gross profit|profit|revenue and profit) trend"
    r"(?: by (?P<en_grain>day|month))?"
    r"|xu huong (?:ban hang|doanh thu(?: va loi nhuan(?: gop)?)?|loi nhuan(?: gop)?)"
    r"(?: theo (?P<vi_grain>ngay|thang))?(?: ky nay)?"
)
OVERVIEW = re.compile(
    r"(?:business |sales )?(?:overview|summary|kpis?)"
    r"|(?:what (?:is|was) (?:the )?)?(?:revenue(?: and (?:gross )?profit)?|gross profit|profit|orders)"
    r"(?: (?:this period|for the selected period|and previous period))?"
    r"|compare (?:revenue|sales|gross profit)(?: (?:with|to) (?:the )?previous period)?"
    r"|(?:tong quan(?: kinh doanh| ban hang)?|(?:so sanh )?(?:doanh thu(?: va loi nhuan(?: gop)?)?|"
    r"loi nhuan(?: gop)?|so don hang|tang truong|kpi)(?: (?:ky nay|trong ky|so voi ky truoc|voi ky truoc))?)"
    r"(?: la bao nhieu)?"
)
CUSTOMERS = re.compile(
    r"(?:customer (?:summary|metrics|analytics)|(?:new and returning|new|returning|repeat) customers|"
    r"(?:how many|total) customers|how often did customers buy again|customer repeat rate|"
    r"customer returning rate|average revenue per customer)"
    r"(?: (?:this period|for the selected period))?"
    r"|(?:tong quan khach hang|khach hang(?: moi va quay lai| moi| quay lai)?|(?:tong )?so khach(?: hang)?|"
    r"khach (?:moi va quay lai|moi|quay lai|mua lap)|ty le (?:khach )?(?:quay lai|mua lap)|"
    r"doanh thu (?:trung binh )?(?:tren moi|moi) khach(?: hang)?)"
    r"(?: (?:ky nay|trong ky|la bao nhieu))?"
)

SIGNALS = {
    "overview": r"\b(overview|summary|tong quan|kpi)\b",
    "revenue": r"\b(revenue|doanh thu|sales|ban hang)\b",
    "gross_profit": r"\b(profit|margin|loi nhuan|bien loi nhuan)\b",
    "orders": r"\b(orders|don hang)\b",
    "compare_previous": r"\b(compare|previous period|so sanh|ky truoc)\b",
    "trend": r"\b(trend|xu huong)\b",
    "day": r"\b(daily|by day|theo ngay)\b",
    "month": r"\b(monthly|by month|theo thang)\b",
    "product": r"\b(products?|san pham)\b",
    "category": r"\b(categor(?:y|ies)|danh muc)\b",
    "ranking": r"\b(top|rank|highest|cao nhat|xep hang|hang dau)\b",
    "customers": r"\b(customers?|khach(?: hang)?)\b",
    "repeat": r"\b(repeat|buy again|returning|mua lap|quay lai)\b",
}


def business_signals(text):
    # Export constants only. User words, numbers and names never become provider payload fields.
    return [name for name, pattern in SIGNALS.items() if re.search(pattern, text)]


def local_intent(text):
    reason = restricted_intent(text)
    if reason:
        return clarify(reason)
    text = text.strip(" .!?")
    text = re.sub(r"^(?:please |can you |show me |show |tell me |cho toi (?:xem|biet) |hay )+", "", text)
    text = re.sub(r" (?:please|giup toi)$", "", text)
    if re.fullmatch(r"(?:top|xep hang)", text):
        return clarify("ambiguous")
    ranking = RANKING.fullmatch(text)
    if ranking:
        group = ranking["group"]
        metric = ranking["metric"] or "revenue"
        value = ranking["limit"] or "5"
        count = int(value) if value.isdecimal() else NUMBERS[value]
        if not 1 <= count <= 10:
            return clarify("unsupported")
        return BreakdownQuery(name="get_sales_breakdown", arguments=BreakdownArguments(
            group_by="category" if group in {"categories", "danh muc"} else "product",
            metric="revenue" if metric in {"revenue", "doanh thu"} else "gross_profit", limit=count,
        ))
    trend = TREND.fullmatch(text)
    if trend:
        grain = trend["grain"] or trend["en_grain"] or trend["vi_grain"]
        return TrendQuery(name="get_sales_trend", arguments=TrendArguments(
            group_by="month" if grain in {"monthly", "month", "thang"} else "day",
        ))
    if CUSTOMERS.fullmatch(text):
        return CustomersQuery(name="get_customer_summary", arguments=EmptyArguments())
    if OVERVIEW.fullmatch(text):
        return OverviewQuery(name="get_overview", arguments=EmptyArguments())
    if text in {"", "bao nhieu", "tai sao", "con thi sao", "how much", "why", "what about that", "how is it"}:
        return clarify("ambiguous")
    return clarify("unsupported")
