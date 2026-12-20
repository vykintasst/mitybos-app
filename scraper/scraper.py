import argparse
import json
import os
import re
import time
from datetime import datetime, timezone
from typing import Optional, Tuple
import requests
from bs4 import BeautifulSoup

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
    "Accept-Language": "lt-LT,lt;q=0.9,en;q=0.8",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
}


def extract_float(text: str) -> Optional[float]:
    if not text:
        return None
    m = re.search(r"(\d+[.,]\d{2})", text)
    return float(m.group(1).replace(",", ".")) if m else None


def parse_rimi(html: str) -> Tuple[Optional[float], Optional[float], bool]:
    """Parses Rimi.lt product page price and optional old price."""
    soup = BeautifulSoup(html, "html.parser")
    price_div = soup.find("div", class_=re.compile(r"\bprice\b"))
    if not price_div:
        return None, None, False
    euro = price_div.find("span")
    cents = price_div.find("sup")
    if not euro or not cents:
        return None, None, False
    try:
        current = round(int(euro.get_text(strip=True)) + int(cents.get_text(strip=True)) / 100.0, 2)
    except ValueError:
        return None, None, False

    old_el = soup.find(class_=re.compile(r"old-price|price-tag__old"))
    old = extract_float(old_el.get_text()) if old_el else None
    loyalty = bool(soup.find(string=re.compile(r"Mano Rimi", re.I)))

    if old and old > current:
        return old, current, loyalty
    return current, None, loyalty


def parse_barbora(html: str) -> Tuple[Optional[float], Optional[float], bool]:
    """Parses Barbora.lt (Maxima) product page via JSON-LD or price HTML tags."""
    soup = BeautifulSoup(html, "html.parser")

    for script in soup.find_all("script", type="application/ld+json"):
        try:
            data = json.loads(script.string or "")
            if isinstance(data, list):
                data = next((d for d in data if d.get("@type") == "Product"), {})
            if data.get("@type") == "Product":
                offers = data.get("offers", {})
                if isinstance(offers, list):
                    offers = offers[0] if offers else {}
                price = offers.get("price")
                if price is not None:
                    current = float(str(price).replace(",", "."))
                    old_el = soup.find(class_=re.compile(r"old-price|b-product-crossed-out-price"))
                    old = extract_float(old_el.get_text()) if old_el else None
                    loyalty = bool(soup.find(string=re.compile(r"AČIŪ", re.I)))
                    if old and old > current:
                        return old, current, loyalty
                    return current, None, loyalty
        except Exception:
            continue

    cur_el = soup.find(class_=re.compile(r"b-product-price-current-number|price"))
    current = extract_float(cur_el.get_text()) if cur_el else None
    if current is None:
        return None, None, False
    old_el = soup.find(class_=re.compile(r"b-product-crossed-out-price|old-price"))
    old = extract_float(old_el.get_text()) if old_el else None
    loyalty = bool(soup.find(string=re.compile(r"AČIŪ", re.I)))
    if old and old > current:
        return old, current, loyalty
    return current, None, loyalty


def parse_iki(html: str) -> Tuple[Optional[float], Optional[float], bool]:
    """Parses IKI / LastMile product price via JSON-LD or embedded price text."""
    soup = BeautifulSoup(html, "html.parser")
    for script in soup.find_all("script", type="application/ld+json"):
        try:
            data = json.loads(script.string or "")
            if isinstance(data, dict) and data.get("@type") == "Product":
                offers = data.get("offers", {})
                if offers.get("price"):
                    return float(str(offers["price"]).replace(",", ".")), None, False
        except Exception:
            continue

    prices = [extract_float(el.get_text()) for el in soup.find_all(string=re.compile(r"\d+[.,]\d{2}\s*€"))]
    prices = [p for p in prices if p and 0.2 <= p <= 40.0]
    if not prices:
        return None, None, False
    if len(prices) >= 2 and prices[1] > prices[0]:
        return prices[1], prices[0], True
    return prices[0], None, False


def parse_flyer_raskakcija(html: str, keyword: str) -> Tuple[Optional[float], Optional[float], bool]:
    """Scans Lithuanian weekly flyer aggregator pages (Lidl / Norfa) for keyword matches."""
    soup = BeautifulSoup(html, "html.parser")
    kw = keyword.lower()
    cards = soup.find_all(["article", "div", "li"], class_=re.compile(r"product|offer|deal|card|item", re.I))

    for card in cards:
        text = card.get_text(" ", strip=True)
        if kw not in text.lower():
            continue
        found = re.findall(r"(\d+[.,]\d{2})\s*€?", text)
        nums = sorted({float(x.replace(",", ".")) for x in found if 0.2 <= float(x.replace(",", ".")) <= 35.0})
        if not nums:
            continue
        loyalty = bool(re.search(r"Lidl Plus|AČIŪ|kortel", text, re.I))
        if len(nums) >= 2:
            return nums[-1], nums[0], loyalty
        return nums[0], None, loyalty

    return None, None, False


def fetch_and_parse(item: dict) -> Tuple[Optional[float], Optional[float], bool]:
    resp = requests.get(item["url"], headers=HEADERS, timeout=18)
    if resp.status_code != 200:
        print(f"[SKIP] {item['product_id']} ({item['store_id']}): HTTP {resp.status_code}")
        return None, None, False

    parser = item.get("parser", "rimi")
    if parser == "rimi":
        return parse_rimi(resp.text)
    if parser == "barbora":
        return parse_barbora(resp.text)
    if parser == "iki":
        return parse_iki(resp.text)
    if parser == "flyer_raskakcija":
        return parse_flyer_raskakcija(resp.text, item.get("keyword", ""))
    return None, None, False


def run(dry_run: bool = False):
    with open("scraper/products_map.json", "r", encoding="utf-8") as f:
        targets = json.load(f)

    rows = []
    for item in targets:
        try:
            regular, discount, loyalty = fetch_and_parse(item)
            if regular is None:
                print(f"[WARN] Nepavyko nuskaityti kainos: {item['product_id']} @ {item['store_id']}")
                continue

            mult = float(item.get("unit_multiplier", 1.0))
            row = {
                "product_id": item["product_id"],
                "store_id": item["store_id"],
                "regular_price": round(regular * mult, 2),
                "discount_price": round(discount * mult, 2) if discount else None,
                "loyalty_required": loyalty,
                "source_url": item["url"],
                "updated_at": datetime.now(timezone.utc).isoformat()
            }
            rows.append(row)
            print(f"[OK] {row['product_id']} ({row['store_id']}): {row['regular_price']} € | akcija: {row['discount_price']} €")
            time.sleep(1.2)
        except Exception as exc:
            print(f"[ERR] {item['product_id']} ({item['store_id']}): {exc}")

    if dry_run:
        print(f"\n--- DRY RUN BAIGTAS: nuskaityta {len(rows)} kainų (į Supabase neįrašyta) ---")
        return

    sb_url = os.environ.get("SUPABASE_URL")
    sb_key = os.environ.get("SUPABASE_SERVICE_KEY")
    if not sb_url or not sb_key:
        raise RuntimeError("Trūksta SUPABASE_URL arba SUPABASE_SERVICE_KEY aplinkos kintamųjų.")

    from supabase import create_client
    supabase = create_client(sb_url, sb_key)
    if rows:
        supabase.table("store_prices").upsert(rows).execute()
        print(f"Sėkmingai atnaujinta kainų Supabase DB: {len(rows)}")
    else:
        print("Kainų atnaujinti nepavyko (patikrinkite nuorodas scraper/products_map.json).")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Lietuvos parduotuvių kainų atnaujinimo skriptas")
    ap.add_argument("--dry-run", action="store_true", help="Tik patikrinti kainų nuskaitymą be įrašymo į Supabase")
    args = ap.parse_args()
    run(dry_run=args.dry_run)
