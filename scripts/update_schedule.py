import io
import json
import os
import re
from datetime import datetime, timedelta, timezone
from urllib.parse import urljoin

import pdfplumber
import requests
import urllib3
from bs4 import BeautifulSoup

PAGE_URL = "https://katip39.ru/otdelenie-3/"
GROUP_NAME = "2ЗУ25"
# Учитывает точное написание и частые искажения символов при извлечении из PDF
GROUP_PATTERN = re.compile(r"2\s*[Зз3]\s*[УуYy/9]\s*25", re.IGNORECASE)
OUTPUT_FILE = "schedule.json"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
}


def fetch_url(url: str) -> requests.Response:
    try:
        resp = requests.get(url, headers=HEADERS, timeout=30)
        resp.raise_for_status()
        return resp
    except requests.exceptions.SSLError:
        urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)
        resp = requests.get(url, headers=HEADERS, timeout=30, verify=False)
        resp.raise_for_status()
        return resp


def find_schedule_pdf(html: str) -> tuple[str, str]:
    soup = BeautifulSoup(html, "html.parser")
    candidates = []

    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        text = " ".join(a.get_text(" ", strip=True).split())
        low_text = text.lower()
        low_href = href.lower()

        if not low_href.endswith(".pdf"):
            continue
        if any(bad in low_text for bad in ("аттестац", "звонк", "кружк", "гиа", "график учебного")):
            continue

        score = 0
        if "расписание учебных занятий" in low_text:
            score += 10
        elif "расписание" in low_text:
            score += 5
        if re.search(r"\d{2}\.\d{2}", text) or re.search(r"\d{2}\.\d{2}", href):
            score += 3

        candidates.append((score, urljoin(PAGE_URL, href), text))

    if not candidates:
        raise RuntimeError("На странице не найдена ссылка на PDF с расписанием.")

    candidates.sort(key=lambda item: item[0], reverse=True)
    _, pdf_url, link_text = candidates[0]
    return pdf_url, link_text


def parse_week_start(link_text: str, pdf_url: str) -> datetime:
    # 1. Пробуем ДД.ММ.ГГГГ или ДД.ММ.ГГ в тексте ссылки или в имени файла
    for source in (link_text, os.path.basename(pdf_url)):
        m_full = re.search(r"(\d{2})\.(\d{2})\.(\d{2,4})", source)
        if m_full:
            day, month, year = int(m_full.group(1)), int(m_full.group(2)), int(m_full.group(3))
            if year < 100:
                year += 2000
            return datetime(year, month, day)

    # 2. Пробуем ДД.ММ (год берём из URL /uploads/YYYY/MM/ или текущий)
    year_match = re.search(r"/uploads/(\d{4})/", pdf_url)
    fallback_year = int(year_match.group(1)) if year_match else datetime.now().year

    for source in (link_text, os.path.basename(pdf_url)):
        m_short = re.search(r"(\d{2})\.(\d{2})", source)
        if m_short:
            day, month = int(m_short.group(1)), int(m_short.group(2))
            return datetime(fallback_year, month, day)

    # 3. Запасной вариант — понедельник текущей недели
    today = datetime.now()
    return today - timedelta(days=today.weekday())


def clean_cell(text: str | None) -> str:
    if not text:
        return ""
    cleaned = re.sub(r"\s+", " ", text).strip()
    return cleaned


def split_subject_and_room(raw: str) -> tuple[str, str]:
    m = re.search(r"\(([^()]{1,12})\)\s*$", raw)
    if m:
        room = m.group(1).strip()
        subject = raw[: m.start()].strip(" ,.-")
        return subject, room
    return raw, ""


def extract_group_days(pdf_bytes: bytes) -> list[list[str]]:
    """
    Извлекает ячейки столбца группы 2ЗУ25 и разбивает их на блоки дней недели
    (в расписании колледжа заголовок группы повторяется перед каждым днём).
    """
    day_blocks: list[list[str]] = []
    current_col: int | None = None

    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        for page in pdf.pages:
            tables = page.extract_tables() or []
            page_found_group = False

            for table in tables:
                for row in table:
                    if not row:
                        continue

                    # Проверяем, есть ли в строке заголовок нашей группы
                    matched_col = None
                    for idx, cell in enumerate(row):
                        if cell and GROUP_PATTERN.search(clean_cell(cell)):
                            matched_col = idx
                            break

                    if matched_col is not None:
                        page_found_group = True
                        current_col = matched_col
                        day_blocks.append([])
                        continue

                    # Если мы уже нашли столбец группы на этой или предыдущей странице (продолжение среды)
                    if current_col is not None and current_col < len(row):
                        # Останавливаемся, если началась таблица других групп без нашей
                        row_text = " ".join(clean_cell(c) for c in row if c)
                        if re.search(r"\b[1-4][А-ЯA-Z]{2,4}2\d\b", row_text) and not GROUP_PATTERN.search(row_text):
                            current_col = None
                            continue

                        cell_val = clean_cell(row[current_col])
                        if day_blocks:
                            day_blocks[-1].append(cell_val)

            # Если на следующей странице таблицы вообще нет — не сбрасываем, пока не встретим другие группы
            if not tables and not page_found_group:
                continue

    return day_blocks[:6]


def build_day_lessons(cells: list[str], weekday_idx: int) -> list[dict]:
    lessons = []
    # Убираем пустые хвосты
    trimmed = list(cells)
    while trimmed and not trimmed[-1]:
        trimmed.pop()

    if not trimmed:
        return lessons

    has_class_hour = (
        weekday_idx == 0
        and any(k in trimmed[0].lower() for k in ("разговоры о важном", "флага", "гимна", "внеклассн"))
    )

    for idx, raw in enumerate(trimmed):
        if not raw:
            continue

        subject, room = split_subject_and_room(raw)
        if not subject:
            continue

        if has_class_hour and idx == 0:
            lesson_id = "p0"
            num = 0
            label = "Кл. час"
            short = "Кл"
            subject = "Разговоры о важном"
        else:
            pair_num = idx if has_class_hour else idx + 1
            lesson_id = f"p{pair_num}"
            num = pair_num
            label = f"{pair_num} пара"
            short = str(pair_num)

        lessons.append(
            {
                "id": lesson_id,
                "num": num,
                "label": label,
                "short": short,
                "subject": subject,
                "name": f"{subject} ({room})" if room else subject,
                "room": room,
            }
        )

    return lessons


def main() -> None:
    page_resp = fetch_url(PAGE_URL)
    pdf_url, link_text = find_schedule_pdf(page_resp.text)
    week_start = parse_week_start(link_text, pdf_url)

    pdf_resp = fetch_url(pdf_url)
    day_blocks = extract_group_days(pdf_resp.content)

    # Загружаем прошлый schedule.json, чтобы не терять предыдущие недели
    existing_days = {}
    if os.path.exists(OUTPUT_FILE):
        try:
            with open(OUTPUT_FILE, "r", encoding="utf-8") as f:
                old_data = json.load(f)
                existing_days = old_data.get("days") or old_data.get("schedule") or {}
        except Exception:
            existing_days = {}

    parsed_count = 0
    for day_offset, cells in enumerate(day_blocks):
        date_str = (week_start + timedelta(days=day_offset)).strftime("%Y-%m-%d")
        lessons = build_day_lessons(cells, day_offset)
        if lessons:
            existing_days[date_str] = lessons
            parsed_count += 1

    if parsed_count == 0:
        raise RuntimeError(
            f"Не удалось распознать пары для группы {GROUP_NAME} в файле {pdf_url}. "
            "Возможно, PDF выложен как скан без текстового слоя."
        )

    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    result = {
        "group": GROUP_NAME,
        "updatedAt": now_iso,
        "sourceUrl": pdf_url,
        "pdfUrl": pdf_url,
        "sourceTitle": link_text,
        "weekStart": week_start.strftime("%Y-%m-%d"),
        "days": dict(sorted(existing_days.items())),
        "schedule": dict(sorted(existing_days.items())),
    }

    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=2)

    print(f"Готово: обновлено дней — {parsed_count}, источник — {pdf_url}")


if __name__ == "__main__":
    main()
