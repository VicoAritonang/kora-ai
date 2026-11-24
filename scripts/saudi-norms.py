#!/usr/bin/env python3
"""Writes data/norms/{umrah,makkah,madinah,jeddah}.json: the Saudi market's
reference costs and attractions. Amounts are written here in whole riyals and
stored in halalas (SAR has two decimals). Every value is a DRAFT for the
sandbox and must be verified by a curator before real use.

Run: python3 scripts/saudi-norms.py && node scripts/build-schema.mjs
"""
import json
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SOURCE = "DRAFT Rihla (not yet verified by a curator) — compiled 16 Nov 2026"
VERIFIED = "2026-11-16"
NOTE = ("Draft values so the Saudi market runs end to end in the sandbox. A curator "
        "must verify every row and replace source_label/verified_at before real use.")
EVISA = "https://visa.mofa.gov.sa"


def sar(n):
    return int(round(n * 100))


def meal(tier, label, riyals):
    return {"key": f"meal.{tier}", "category": "meal", "tier": tier, "label": label,
            "unit": "per_meal", "amount": sar(riyals), "currency": "SAR", "child_factor": 0.6}


def local(tier, label, riyals):
    return {"key": f"local.{tier}", "category": "local_transport_daily", "tier": tier, "label": label,
            "unit": "per_day", "amount": sar(riyals), "currency": "SAR", "child_factor": 0.5}


def link(key, label, riyals, frm, to, minutes, airport=False, intercity=False, child=0.5):
    d = {"from": frm, "to": to, "minutes": minutes}
    if airport:
        d["airport_transfer"] = True
    if intercity:
        d["intercity"] = True
    return {"key": key, "category": "transport_link", "label": label, "unit": "per_ride",
            "amount": sar(riyals), "currency": "SAR", "child_factor": child, "details": d}


def visa():
    return {"key": "visa.evisa", "category": "visa",
            "label": "Saudi visa allowing Umrah (tourist eVisa or Umrah visa, incl. mandatory health insurance)",
            "unit": "per_person", "amount": sar(535), "currency": "SAR", "child_factor": 1,
            "details": {"requires": "passport valid 6+ months; eligibility and fee depend on nationality",
                        "check_official": EVISA}}


def att(key, label, riyals, tags, area, minutes, child=None, note=None, months=None):
    d = {"tags": tags, "area": area, "minutes": minutes}
    if note:
        d["note"] = note
    if months:
        d["season_months"] = months
    n = {"key": f"att.{key}", "category": "attraction", "label": label, "unit": "per_person",
         "amount": sar(riyals), "currency": "SAR", "details": d}
    if child is not None:
        n["child_factor"] = child
    elif riyals > 0:
        n["child_factor"] = 0.5
    return n


common_meals = [
    meal("hemat", "Simple meal (Pakistani/Indian/Indonesian canteen, shawarma, food court)", 22),
    meal("sedang", "Restaurant meal (Arabic mandi/kabsa, hotel-area restaurant)", 50),
    meal("nyaman", "Hotel buffet or fine dining", 140),
]

files = {
    "umrah": {
        "destination_code": "UMR",
        "norms": common_meals + [
            local("hemat", "Daily local transport (walking, hotel shuttle, public bus)", 12),
            local("sedang", "Daily local transport (taxi or ride-hailing a few times)", 45),
            local("nyaman", "Daily local transport (private car with driver, part-day)", 160),
            link("link.jed-makkah", "Jeddah Airport → Makkah hotel (Haramain train + taxi)", 95, "JED", "Makkah", 100, airport=True),
            link("link.makkah-madinah", "Makkah → Madinah by Haramain high-speed train (economy)", 165, "Makkah", "Madinah", 140, intercity=True),
            visa(),
        ],
    },
    "makkah": {
        "destination_code": "MAK",
        "norms": common_meals + [
            local("hemat", "Daily local transport (walking, hotel shuttle, Makkah bus)", 10),
            local("sedang", "Daily local transport (taxi or ride-hailing a few times)", 45),
            local("nyaman", "Daily local transport (private car with driver, part-day)", 160),
            link("link.jed-makkah", "Jeddah Airport → Makkah hotel (Haramain train + taxi)", 95, "JED", "Makkah", 100, airport=True),
            link("link.makkah-taif", "Makkah → Taif by car (one way)", 180, "Makkah", "Taif", 90, child=1),
            visa(),
            att("umrah", "Perform Umrah at Masjid al-Haram (tawaf and sa'i)", 0, ["umrah", "mosque", "free", "elderly_friendly"], "Haram", 240,
                note="Wheelchairs and golf carts are available for elderly pilgrims on the upper floors"),
            att("haram-prayers", "Congregational prayers at Masjid al-Haram", 0, ["mosque", "free", "elderly_friendly"], "Haram", 120),
            att("night-tawaf", "Late-night tawaf in the quieter hours", 0, ["umrah", "mosque", "night", "free"], "Haram", 120),
            att("jabal-nour", "Jabal al-Nour and the Cave of Hira (hike)", 0, ["ziyarah", "history", "hiking", "mountain", "free"], "Jabal al-Nour", 180,
                note="Steep 1–2 hour climb; go after Fajr and carry water"),
            att("jabal-thawr", "Jabal Thawr (Cave of Thawr), seen from the foot of the mountain", 0, ["ziyarah", "history", "mountain", "free"], "Jabal Thawr", 90),
            att("mashair-tour", "Mina, Muzdalifah and Arafat (Jabal al-Rahmah) ziyarah tour by bus", 60, ["ziyarah", "history", "elderly_friendly", "family"], "Mashair", 180),
            att("masjid-aisha", "Masjid Aisha at Tan'im — miqat for an extra Umrah", 0, ["umrah", "mosque", "free"], "Tan'im", 90),
            att("jannat-al-mualla", "Jannat al-Mu'alla cemetery (visit at the gate)", 0, ["ziyarah", "history", "free"], "Al-Hajun", 45),
            att("masjid-jinn", "Masjid al-Jinn and Masjid al-Rayah", 0, ["mosque", "history", "free"], "Al-Hajun", 45),
            att("two-holy-mosques-exhibition", "Exhibition of the Two Holy Mosques Architecture (Umm al-Joud)", 0, ["museum", "history", "family", "indoor", "free"], "Umm al-Joud", 90),
            att("kiswa-complex", "King Abdulaziz Complex for the Holy Kaaba Kiswa", 0, ["museum", "culture", "indoor", "free"], "Umm al-Joud", 90,
                note="Visits by appointment; groups usually arranged through the hotel or agent"),
            att("clock-tower-museum", "Clock Tower Museum and observation floors", 75, ["museum", "view", "family", "indoor"], "Clock Tower", 90),
            att("hira-cultural-district", "Hira Cultural District — Revelation Exhibition", 40, ["museum", "history", "family", "indoor"], "Jabal al-Nour", 120),
            att("quran-circles", "Quran study circle at the Haram", 0, ["mosque", "free"], "Haram", 60),
            att("makkah-souq", "Dates, perfume and souvenir souq near the Haram", 0, ["shopping", "market", "food", "free"], "Ajyad", 90),
            att("clock-tower-mall", "Clock Tower mall and food court", 0, ["shopping", "food", "family", "indoor", "free"], "Clock Tower", 90),
            att("zamzam-well-exhibit", "Zamzam water history display and Zamzam collection points", 0, ["history", "free"], "Haram", 30),
            att("taif-day-trip", "Taif day trip: rose farms, Al-Hada mountain road and cable car", 250, ["day_trip", "nature", "mountain", "family"], "Taif", 480,
                note="Cooler mountain air; rose harvest in March–April", child=0.6),
            att("taif-shafa", "Al-Shafa highlands and fruit farms (Taif)", 120, ["day_trip", "nature", "mountain"], "Taif", 300),
            att("makkah-route-walk", "Evening walk on the King Abdulaziz Gate plaza", 0, ["walk", "night", "free", "family"], "Haram", 60),
        ],
    },
    "madinah": {
        "destination_code": "MED",
        "norms": common_meals + [
            local("hemat", "Daily local transport (walking, hotel shuttle, Madinah bus)", 10),
            local("sedang", "Daily local transport (taxi or ride-hailing a few times)", 40),
            local("nyaman", "Daily local transport (private car with driver, part-day)", 150),
            link("link.med-hotel", "Madinah Airport → hotel near Masjid an-Nabawi (taxi)", 75, "MED", "Markaziyah", 30, airport=True),
            link("link.madinah-makkah", "Madinah → Makkah by Haramain high-speed train (economy)", 165, "Madinah", "Makkah", 140),
            visa(),
            att("nabawi-prayers", "Congregational prayers at Masjid an-Nabawi", 0, ["mosque", "free", "elderly_friendly"], "Markaziyah", 120),
            att("rawdah", "Visit to the Rawdah (book a slot in the Nusuk app)", 0, ["ziyarah", "mosque", "free"], "Masjid an-Nabawi", 60,
                note="Separate time slots for men and women; permits are free but limited"),
            att("salam", "Salam to the Prophet ﷺ, Abu Bakr and Umar (Bab al-Salam)", 0, ["ziyarah", "mosque", "free", "elderly_friendly"], "Masjid an-Nabawi", 45),
            att("baqi", "Jannat al-Baqi cemetery (open to men after Fajr and Asr)", 0, ["ziyarah", "history", "free"], "Bab Al Salam", 45),
            att("quba", "Masjid Quba — pray two rak'ahs", 0, ["mosque", "ziyarah", "free", "elderly_friendly"], "Quba", 90),
            att("qiblatain", "Masjid al-Qiblatain", 0, ["mosque", "history", "free"], "Qiblatain", 45),
            att("uhud", "Mount Uhud and the Martyrs of Uhud", 0, ["ziyarah", "history", "mountain", "free"], "Uhud", 90),
            att("seven-mosques", "Khandaq: the Seven Mosques area", 0, ["history", "ziyarah", "free"], "Sala'", 60),
            att("ghamamah", "Masjid al-Ghamamah", 0, ["mosque", "history", "free"], "Markaziyah South", 30),
            att("ziyarah-bus", "Madinah ziyarah bus tour (Quba, Qiblatain, Uhud, Seven Mosques)", 40, ["ziyarah", "history", "elderly_friendly", "family"], "Madinah", 180),
            att("quran-complex", "King Fahd Glorious Quran Printing Complex", 0, ["museum", "culture", "family", "indoor", "free"], "Tabuk Road", 90,
                note="Each visitor usually receives a free copy of the Quran"),
            att("dar-al-madinah", "Dar Al Madinah Museum", 50, ["museum", "history", "family", "indoor"], "King Abdullah Road", 90),
            att("seerah-museum", "International Museum of the Prophet's Biography (As-Salam)", 30, ["museum", "history", "family", "indoor"], "Markaziyah North", 90),
            att("hejaz-railway", "Hejaz Railway Museum (Al-Anbariyah station)", 0, ["museum", "history", "free"], "Al-Anbariyah", 60),
            att("dates-market", "Madinah dates market (Ajwa, Sukkari, Safawi)", 0, ["shopping", "food", "market", "free"], "Sultana", 60),
            att("quba-walk", "Quba Walk — evening stroll and cafés", 0, ["walk", "night", "food", "family", "free"], "Quba", 60),
            att("al-noor-mall", "Al Noor Mall", 0, ["shopping", "family", "indoor", "free"], "King Abdullah Road", 120),
            att("wadi-al-baida", "Wadi al-Baida (\"magnetic hill\") drive", 60, ["day_trip", "nature", "family"], "North of Madinah", 150),
            att("alula-day-trip", "AlUla and Hegra day trip by tour (long day)", 750, ["day_trip", "history", "desert"], "AlUla", 900,
                note="Departs before dawn; about 4 hours each way by road", child=0.7),
        ],
    },
    "jeddah": {
        "destination_code": "JED",
        "norms": common_meals + [
            local("hemat", "Daily local transport (bus and some ride-hailing)", 25),
            local("sedang", "Daily local transport (ride-hailing several times)", 70),
            local("nyaman", "Daily local transport (private car with driver, part-day)", 200),
            link("link.jed-city", "Jeddah Airport → city hotel (taxi or ride-hailing)", 60, "JED", "Jeddah", 35, airport=True),
            link("link.jeddah-makkah", "Jeddah → Makkah by Haramain train (economy, one way)", 50, "Jeddah", "Makkah", 35, intercity=False),
            visa(),
            att("al-balad", "Al-Balad historic district walk (UNESCO World Heritage)", 0, ["history", "culture", "walk", "free"], "Al Balad", 150),
            att("nasseef-house", "Nasseef House museum", 20, ["museum", "history", "indoor"], "Al Balad", 60),
            att("souq-alawi", "Souq Al-Alawi (spices, perfume, dates)", 0, ["shopping", "market", "food", "free"], "Al Balad", 90),
            att("corniche", "Jeddah Corniche and Waterfront promenade", 0, ["sea", "walk", "family", "night", "free"], "Corniche", 120),
            att("fountain", "King Fahd's Fountain (evening view)", 0, ["view", "night", "free"], "Corniche", 45),
            att("floating-mosque", "Al-Rahma floating mosque on the sea", 0, ["mosque", "sea", "photo", "free"], "Corniche", 45),
            att("art-promenade", "Jeddah Art Promenade (open-air sculptures)", 0, ["culture", "walk", "free"], "Corniche", 60),
            att("fakieh-aquarium", "Fakieh Aquarium", 80, ["family", "aquarium", "indoor"], "Corniche", 120),
            att("red-sea-mall", "Red Sea Mall", 0, ["shopping", "family", "indoor", "free"], "Obhur", 150),
            att("tayebat-museum", "Al-Tayebat International City (heritage museum)", 50, ["museum", "history", "family", "indoor"], "Al Faisaliyah", 150),
            att("boat-snorkel", "Red Sea boat and snorkelling trip (Obhur)", 250, ["sea", "nature", "family"], "Obhur", 240),
            att("discover-scuba", "Discover scuba dive (Obhur)", 450, ["sea", "nature"], "Obhur", 240),
            att("fish-market", "Bangala fish market and seafood dinner", 60, ["food", "market"], "Corniche", 90, child=0.6),
            att("yacht-club", "Jeddah Yacht Club and marina by night", 0, ["sea", "view", "night", "free"], "Corniche", 90),
            att("jeddah-season", "Jeddah Season events (concerts, markets, shows)", 100, ["festival", "family", "night"], "Various", 180,
                note="Dates and programme change every year; check the official calendar", months=[5, 6, 7]),
            att("makkah-day-umrah", "Day trip to Makkah for Umrah by Haramain train", 0, ["umrah", "day_trip", "mosque"], "Makkah", 480,
                note="Enter Ihram before reaching the miqat; trains run about every hour"),
        ],
    },
}

for name, doc in files.items():
    out = {"destination_code": doc["destination_code"], "status": "draft_unverified",
           "source_label": SOURCE, "verified_at": VERIFIED, "note": NOTE, "norms": doc["norms"]}
    path = os.path.join(ROOT, "data", "norms", name + ".json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"{path}: {len(doc['norms'])} norms")
