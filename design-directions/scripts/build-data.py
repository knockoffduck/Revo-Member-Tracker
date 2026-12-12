#!/usr/bin/env python3
"""Builds the static fixture file for the design-directions mockups.

Reads live data once (gyms, latest snapshot, today's samples, trends,
announcements) and freezes it into design-directions/shared/data.js so the
mockups never touch the network.
"""
import json
import math
import os
import re
import urllib.parse
import urllib.request
from collections import defaultdict
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

PB = "https://pb.dvcklab.work/api/collections"
API = "https://revotrackerapi.dvcklab.com/gyms/trends"
PERTH = timezone(timedelta(hours=8))
OUT = os.path.join(ROOT, "design-directions", "shared", "data.js")


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "curl/8"})
    with urllib.request.urlopen(req, timeout=45) as r:
        return json.load(r)


def pb_all(collection, fields, flt=None, sort=None, per_page=500, max_pages=40):
    out, page = [], 1
    while page <= max_pages:
        params = {"perPage": per_page, "page": page, "fields": fields}
        if flt:
            params["filter"] = flt
        if sort:
            params["sort"] = sort
        url = f"{PB}/{collection}/records?" + urllib.parse.urlencode(params)
        data = get(url)
        out.extend(data["items"])
        if page * per_page >= data.get("totalItems", 0) or not data["items"]:
            break
        page += 1
    return out


# --- postcode fallback coordinates, lifted from lib/postcodeData.ts ---------
postcode_coords = {}
with open(os.path.join(ROOT, "lib", "postcodeData.ts")) as fh:
    for line in fh:
        m = re.search(r"(\d{4}):\s*\{\s*lat:\s*(-?[\d.]+),\s*lng:\s*(-?[\d.]+)", line)
        if m:
            postcode_coords[int(m.group(1))] = (float(m.group(2)), float(m.group(3)))


def coords(g):
    lat, lng = float(g.get("latitude") or 0), float(g.get("longitude") or 0)
    if lat and lng:
        return lat, lng
    return postcode_coords.get(int(g["postcode"]), (0.0, 0.0))


def haversine(a, b):
    r = 6371.0
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    dp = math.radians(b[0] - a[0])
    dl = math.radians(b[1] - a[1])
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def slot_key(dt):
    return f"{dt.hour:02d}:{(dt.minute // 15) * 15:02d}"


def parse_pb(value):
    return datetime.strptime(value.replace("Z", "+0000"), "%Y-%m-%d %H:%M:%S.%f%z") if "." in value \
        else datetime.strptime(value.replace("Z", "+0000"), "%Y-%m-%d %H:%M:%S%z")


# --- gyms -------------------------------------------------------------------
gyms = pb_all("Revo_Gyms", "id,name,state,postcode,address,area_size,Squat_Racks,timezone,latitude,longitude,active")
gyms = [g for g in gyms if g.get("active")]
by_id = {g["id"]: g for g in gyms}

# --- latest snapshot --------------------------------------------------------
latest = pb_all("Revo_Gym_Count", "created,count,percentage,ratio,gym_id,gym_name", sort="-created", per_page=1, max_pages=1)
snap_ts = latest[0]["created"]
prefix = snap_ts[:16]
snapshot = pb_all(
    "Revo_Gym_Count",
    "created,count,percentage,ratio,gym_id,gym_name",
    flt=f"(created>='{prefix}:00' && created<='{prefix}:59')",
)
snap_by_id = {row["gym_id"]: row for row in snapshot if row["gym_id"] in by_id}
snap_time = parse_pb(snap_ts)

# --- focus gym: Balcatta (busy enough to show the crowd vocabulary, and it has
#     quieter neighbours within 10 km so the "less crowded nearby" feature has
#     something to show) -----------------------------------------------
focus_meta = next(g for g in gyms if g["name"] == "Balcatta")
home_meta = next(g for g in gyms if g["name"] == "Mirrabooka")
home = coords(home_meta)

day_start = datetime(snap_time.year, snap_time.month, snap_time.day, tzinfo=PERTH).astimezone(timezone.utc)
day_start_s = day_start.strftime("%Y-%m-%d %H:%M:%S") + "Z"
day_end_s = snap_time.strftime("%Y-%m-%d %H:%M:%S") + "Z"

# --- candidate selection ----------------------------------------------------
rows = []
for gid, row in snap_by_id.items():
    g = by_id[gid]
    lat, lng = coords(g)
    km = round(haversine(home, (lat, lng)), 1)
    rows.append({"meta": g, "row": row, "km": km, "lat": lat, "lng": lng})

wa_near = sorted([r for r in rows if r["meta"]["state"] == "WA" and r["km"] <= 25], key=lambda r: r["km"])
interstate = []
for state in ("SA", "VIC", "NSW"):
    pick = sorted([r for r in rows if r["meta"]["state"] == state], key=lambda r: r["km"])[:1]
    interstate.extend(pick)

selected = wa_near[:14] + interstate
selected_ids = [r["meta"]["id"] for r in selected]

# --- today's samples for the selected gyms ---------------------------------
id_filter = "(" + " || ".join(f"gym_id='{gid}'" for gid in selected_ids) + ")"
samples = pb_all(
    "Revo_Gym_Count",
    "created,count,gym_id",
    flt=f"(created>='{day_start_s}' && created<='{day_end_s}' && {id_filter})",
    sort="created",
)

per_gym_slots = defaultdict(dict)   # gym_id -> {slot: count}
for s in samples:
    dt = parse_pb(s["created"]).astimezone(PERTH)
    per_gym_slots[s["gym_id"]][slot_key(dt)] = s["count"]

# --- trends (weekday averages) ---------------------------------------------
trends = {}
for gid in selected_ids + [focus_meta["id"]]:
    try:
        data = get(f"{API}/{gid}")
        trends[gid] = {d["dayOfWeek"]: {s["time"]: s["average"] for s in d["slots"]} for d in data.get("data", [])}
    except Exception as exc:  # noqa: BLE001
        print("trend miss", gid, exc)
        trends[gid] = {}

dow = snap_time.astimezone(PERTH).weekday()          # Mon=0
js_dow = (dow + 1) % 7                              # JS: Sun=0


def trend_avg(gid, slot):
    return trends.get(gid, {}).get(js_dow, {}).get(slot)


def hourly_spark(gid):
    slots = per_gym_slots.get(gid, {})
    out = []
    for hour in range(0, snap_time.astimezone(PERTH).hour + 1):
        vals = [v for k, v in slots.items() if int(k[:2]) == hour]
        out.append(round(sum(vals) / len(vals)) if vals else None)
    while len(out) < 13:
        out.append(None)
    return out[:13]


def build_gym(entry):
    g, row = entry["meta"], entry["row"]
    area = int(g["area_size"] or 0)
    racks = int(g["Squat_Racks"] or 0)
    count = int(row["count"] or 0)
    pct = float(row["percentage"] or 0)
    # Revo's own percentage implies a capacity that does not match area/5, so
    # derive one that keeps "41% of ~120" honest in the mockups.
    capacity = max(1, round(count / (pct / 100) / 5) * 5) if pct > 0 else max(1, area // 5)
    # Real percentages come from Revo's own counter; keep them but never let a
    # zero-capacity or zero-count row produce nonsense in the mockups.
    if pct <= 0 and count > 0:
        pct = round(count / capacity * 100, 1)
    return {
        "id": g["id"],
        "name": g["name"],
        "state": g["state"],
        "postcode": int(g["postcode"] or 0),
        "address": g["address"],
        "areaSize": area,
        "racks": racks,
        "tz": g["timezone"],
        "lat": round(entry["lat"], 4),
        "lng": round(entry["lng"], 4),
        "km": entry["km"] if entry["km"] <= 50 else None,   # distance from the member's home gym
        "kmFromFocus": round(haversine(focus_coords, (entry["lat"], entry["lng"])), 1),
        "near": entry["km"] <= 50,
        "count": count,
        "percentage": round(pct, 1),
        "capacity": capacity,
        "perRack": round(count / racks, 1) if racks else None,
        "updated": snap_time.astimezone(PERTH).strftime("%-I:%M %p"),
        "spark": hourly_spark(g["id"]),
    }


focus_entry = next(e for e in selected if e["meta"]["id"] == focus_meta["id"])
focus_coords = (focus_entry["lat"], focus_entry["lng"])
gym_list = [build_gym(e) for e in selected]
focus = build_gym(focus_entry)

# --- focus day series: full 24h of averages, readings only up to now --------
focus_slots = per_gym_slots.get(focus_meta["id"], {})
series = []
now_local = snap_time.astimezone(PERTH)
now_key = slot_key(now_local)
slot_dt = datetime(now_local.year, now_local.month, now_local.day, tzinfo=PERTH)
for i in range(96):
    key = slot_key(slot_dt)
    series.append({
        "t": key,
        "label": slot_dt.strftime("%-I:%M %p").lower().replace(" ", ""),
        "c": focus_slots.get(key) if key <= now_key else None,
        "a": trend_avg(focus_meta["id"], key),
    })
    slot_dt += timedelta(minutes=15)

recorded = [p for p in series if p["c"] is not None]
peak = max(recorded, key=lambda p: p["c"]) if recorded else None
day_avg = round(sum(p["c"] for p in recorded) / len(recorded)) if recorded else None
covered = len({p["t"] for p in recorded})
now_avg = trend_avg(focus_meta["id"], now_key)
focus_count = focus["count"]
if now_avg:
    tol = max(2, math.ceil(now_avg * 0.1))
    insight = "below average" if focus_count < now_avg - tol else "above average" if focus_count > now_avg + tol else "around average"
else:
    insight = None

upcoming = [p for p in series if p["t"] > now_key and p["a"] is not None and "05:00" <= p["t"] <= "22:00"]
best_next = min(upcoming[:32], key=lambda p: p["a"], default=None)   # next 8 hours
best_day = min((p for p in series if p["a"] is not None and "05:00" <= p["t"] <= "22:00"), key=lambda p: p["a"], default=None)
quietest_so_far = min((p for p in recorded if p["t"] >= "05:00"), key=lambda p: p["c"], default=None)

hourly_avg = []
for hour in range(24):
    vals = [p["a"] for p in series if p["t"].startswith(f"{hour:02d}:") and p["a"] is not None]
    hourly_avg.append(round(sum(vals) / len(vals)) if vals else None)

focus_detail = {
    **focus,
    "series": series,
    "hourlyAvg": hourly_avg,
    "peak": {"count": peak["c"], "time": peak["label"]} if peak else None,
    "dayAvg": day_avg,
    "coverage": round(covered / 96 * 100),
    "nowAverage": now_avg,
    "insight": insight,
    "quietestSoFar": {"count": quietest_so_far["c"], "time": quietest_so_far["label"]} if quietest_so_far else None,
    "bestNext": {"time": best_next["label"], "average": best_next["a"]} if best_next else None,
    "bestDay": {"time": best_day["label"], "average": best_day["a"]} if best_day else None,
}

# --- nearby, less crowded (from the focus gym, 10 km, quietest first) -------
nearby = sorted(
    [g for g in gym_list if g["name"] != focus["name"] and g["kmFromFocus"] <= 10 and g["percentage"] < focus["percentage"]],
    key=lambda g: (g["percentage"], g["kmFromFocus"]),
)[:5]
for g in nearby:
    g["kmAway"] = g["kmFromFocus"]

# --- announcements ----------------------------------------------------------
try:
    anns = pb_all("announcements", "id,title,slug,content,category,status,published_at,summary",
                  flt="status='published'", sort="-published_at")
except Exception as exc:  # noqa: BLE001
    print("announcements unavailable:", exc)
    anns = []

announcements = [{
    "id": a["id"],
    "title": a["title"],
    "category": a.get("category") or "update",
    "publishedAt": (a.get("published_at") or "")[:10],
    "summary": (a.get("summary") or a.get("content", ""))[:180],
    "body": (a.get("content") or "")[:420],
} for a in anns[:4]]

# --- user + admin fixtures (synthetic, clearly mock) ------------------------
user = {
    "name": "Jordan Park",
    "email": "jordan@example.com",
    "handle": "jordan",
    "memberSince": "March 2025",
    "favourites": ["Balcatta", "Mirrabooka", "Warwick"],
    "homePostcode": 6061,
    "homeGym": "Mirrabooka",
    "state": "WA",
    "signedIn": True,
}

admin = {
    "gyms": [{
        "id": g["id"], "name": g["name"], "state": g["state"], "postcode": g["postcode"],
        "areaSize": g["areaSize"], "racks": g["racks"], "active": True,
    } for g in gym_list[:8]],
    "diagnostics": [
        {"label": "Latest snapshot", "path": "/gyms/stats/latest", "status": 200, "ms": 184,
         "note": f"{len(snap_by_id)} gyms in the newest reading"},
        {"label": "Force scrape", "path": "/gyms/stats/update", "status": 200, "ms": 1420,
         "note": "Scraper run queued"},
        {"label": "Trend cache", "path": "/gyms/trends", "status": 200, "ms": 96,
         "note": "70 gyms, 7 weekdays"},
        {"label": "Counter portal", "path": "revocentral.revofitness.com.au", "status": 200, "ms": 310,
         "note": "Upstream reachable"},
    ],
    "logs": [
        {"t": "12:38:02", "level": "info", "msg": "Snapshot written: 86 gyms, 0 skipped"},
        {"t": "12:33:01", "level": "info", "msg": "Snapshot written: 86 gyms, 0 skipped"},
        {"t": "12:28:04", "level": "warn", "msg": "Glenelg returned count 0, kept previous reading"},
        {"t": "12:23:02", "level": "info", "msg": "Snapshot written: 86 gyms, 1 skipped"},
        {"t": "12:18:01", "level": "info", "msg": "Snapshot written: 86 gyms, 0 skipped"},
        {"t": "11:58:10", "level": "error", "msg": "Trend refresh failed: 502 from revotrackerapi"},
        {"t": "11:53:02", "level": "info", "msg": "Snapshot written: 86 gyms, 0 skipped"},
    ],
    "users": [
        {"name": "Jordan Park", "email": "jordan@example.com", "favourites": 3, "admin": False, "joined": "2025-03-14"},
        {"name": "Priya Raman", "email": "priya@example.com", "favourites": 2, "admin": False, "joined": "2025-07-02"},
        {"name": "Tom Whitfield", "email": "tom@example.com", "favourites": 5, "admin": False, "joined": "2026-01-19"},
        {"name": "Dvcklab Admin", "email": "contact@dvcklab.com", "favourites": 1, "admin": True, "joined": "2024-11-03"},
    ],
    "reports": [
        {"title": "Stale data incidents", "value": "2 in 90 days", "detail": "Longest gap 38 hours"},
        {"title": "Gyms tracked", "value": "86", "detail": "41 WA, 22 VIC, 18 SA, 5 NSW"},
        {"title": "Median readings per day", "value": "288", "detail": "Every 5 minutes"},
        {"title": "Snapshot coverage today", "value": f"{focus_detail['coverage']}%", "detail": "Mirrabooka, 15 minute slots"},
    ],
}

payload = {
    "meta": {
        "capturedAt": snap_time.astimezone(PERTH).strftime("%Y-%m-%d %H:%M %Z"),
        "day": now_local.strftime("%a %-d %b"),
        "now": now_local.strftime("%-I:%M %p").lower(),
        "nowLabel": now_local.strftime("%-I:%M %p"),
        "ageMinutes": 2,
        "stale": False,
        "totalGyms": len(gyms),
        "totalSnapshot": len(snap_by_id),
        "states": sorted({g["state"] for g in gyms}),
        "perth": {"lat": home[0], "lng": home[1]},
        "source": "Frozen snapshot of live data, captured once for these mockups",
    },
    "gyms": gym_list,
    "focus": focus_detail,
    "nearby": nearby,
    "announcements": announcements,
    "user": user,
    "admin": admin,
}

with open(OUT, "w") as fh:
    fh.write("/* Static fixture data for the design-direction mockups.\n")
    fh.write("   Frozen snapshot, no network calls. Regenerate with design-directions/scripts/build-data.py. */\n")
    fh.write("window.REVO_DATA = ")
    json.dump(payload, fh, indent=1, ensure_ascii=False)
    fh.write(";\n")

print("gyms selected:", len(gym_list), "| WA near:", len(wa_near), "| nearby:", len(nearby))
print("focus:", focus["name"], focus["count"], focus["percentage"], "insight:", insight, "bestNext:", focus_detail["bestNext"], "bestDay:", focus_detail["bestDay"], "quietest:", focus_detail["quietestSoFar"],
      "| series:", len(series), "| peak:", focus_detail["peak"], "| dayAvg:", day_avg,
      "| coverage:", focus_detail["coverage"], "| nowAvg:", now_avg)
print("announcements:", len(announcements))
print("snapshot gyms:", len(snap_by_id), "of", len(gyms))
for g in gym_list:
    km = f"{g['km']}km" if g["km"] is not None else "far"
    print(f"  {g['name']:<18} {g['state']} {km:>8}  {g['count']:>4} members  {g['percentage']:>5}%  {g['racks']:>2} racks")
