"""Generate Smell Yeah! starting data -> app/data/seed.json (deterministic)."""
import json, random, math, datetime as dt

random.seed(42)
TODAY = dt.date(2026, 11, 17)
HIST_START = TODAY - dt.timedelta(days=184)  # ~6 months

def ean13(body12):
    s = sum(int(d) * (3 if i % 2 else 1) for i, d in enumerate(body12))
    return body12 + str((10 - s % 10) % 10)

def iso(d): return d.isoformat()
def ts(d, h=10, m=0): return dt.datetime(d.year, d.month, d.day, h, m).isoformat() + ":00" if False else f"{d.isoformat()}T{h:02d}:{m:02d}:00"

locations = [
    {"id": "WH", "name": "Raw Materials Warehouse", "short": "Warehouse", "kind": "warehouse", "sellable": False, "address": "1847 N Wick Way, Unit C, Provo, UT 84604"},
    {"id": "STU", "name": "Pour Studio", "short": "Studio", "kind": "production", "sellable": True, "address": "1847 N Wick Way, Unit B, Provo, UT 84604", "hours": "Pickup Mon–Fri 9am–5pm"},
    {"id": "STR", "name": "Provo Storefront", "short": "Storefront", "kind": "retail", "sellable": True, "address": "1847 N Wick Way, Unit A, Provo, UT 84604", "hours": "Mon–Sat 10am–8pm"},
]

suppliers = [
    {"id": "SUP-RMW", "name": "Rocky Mountain Wax Co.", "contact": "Dana Whitaker", "email": "orders@rmwax.example", "phone": "801-555-0141", "leadTimeDays": 7, "terms": "Net 30", "netDays": 30, "late": (0.22, 1, 2), "fill": (0.97, 1.0)},
    {"id": "SUP-WWS", "name": "Wasatch Wick Supply", "contact": "Marcus Bell", "email": "sales@wasatchwick.example", "phone": "385-555-0177", "leadTimeDays": 5, "terms": "Net 15", "netDays": 15, "late": (0.04, 1, 1), "fill": (0.99, 1.0)},
    {"id": "SUP-GBG", "name": "Great Basin Glass", "contact": "Priya Natarajan", "email": "po@greatbasinglass.example", "phone": "775-555-0102", "leadTimeDays": 14, "terms": "Net 30", "netDays": 30, "late": (0.7, 2, 8), "fill": (0.85, 0.97)},
    {"id": "SUP-SLC", "name": "Summit Lid & Closure", "contact": "Tyler Ochoa", "email": "orders@summitlid.example", "phone": "801-555-0188", "leadTimeDays": 10, "terms": "Net 45", "netDays": 45, "late": (0.25, 1, 3), "fill": (0.95, 1.0)},
    {"id": "SUP-AFH", "name": "Alpine Fragrance House", "contact": "Elise Moreau", "email": "trade@alpinefragrance.example", "phone": "208-555-0136", "leadTimeDays": 12, "terms": "Net 30", "netDays": 30, "late": (0.45, 1, 5), "fill": (0.82, 1.0)},
    {"id": "SUP-BPL", "name": "Beehive Print & Label", "contact": "Sam Jorgensen", "email": "hello@beehiveprint.example", "phone": "801-555-0150", "leadTimeDays": 6, "terms": "Net 15", "netDays": 15, "late": (0.06, 1, 1), "fill": (1.0, 1.0)},
]
sup_by = {s["id"]: s for s in suppliers}

# (id code, product name, scent description, oil $/oz, popularity, seasonality)
scents = [
    ("PUMP87", "Pump 87", "Gasoline", 1.45, 1.00, "flat"),
    ("ASH", "Ash Kicker", "Charcoal campfire", 1.30, 1.40, "fall"),
    ("GREASE", "Grease Monkey", "Mechanic shop", 1.40, 0.90, "flat"),
    ("BUCK", "Buck Fever", "Pine wood", 1.20, 1.30, "winter"),
    ("SNKR", "Sneakerhead", "New basketball shoes", 1.55, 1.10, "flat"),
    ("STORM", "Storm Chaser", "Wet asphalt", 1.35, 0.80, "summer"),
    ("LOAF", "Loaf Lover", "Banana bread", 1.25, 1.20, "fall"),
    ("2X4", "2x4", "Construction / fresh-cut lumber", 1.20, 0.90, "flat"),
    ("PIT", "Pit Boss", "Smoked meat", 1.50, 1.10, "summer"),
    ("BLADE", "Blade", "Cut grass", 1.15, 1.00, "summer"),
]
CUSTOM_POP = 0.55

items = []
seq = [0]
def add(id_, name, kind, uom, cost, price, lt, sup, cat, **kw):
    seq[0] += 1
    body = "2004500" + f"{seq[0]:05d}"
    it = {"id": id_, "sku": id_, "name": name, "type": kind, "uom": uom, "avgCost": cost, "stdCost": cost,
          "price": price, "leadTimeDays": lt, "supplierId": sup, "category": cat,
          "barcode": ean13(body), "active": True, "placeholderName": kw.pop("placeholder", False)}
    it.update(kw)
    items.append(it)
    return it

# Components
add("CMP-WAX", "Soy wax (natural blend)", "component", "lb", 2.10, 3.50, 7, "SUP-RMW", "Wax")
add("CMP-WCK", "Cotton wick, 12 oz", "component", "ea", 0.14, 0.28, 5, "SUP-WWS", "Wicks")
add("CMP-STK", "Wick sticker", "component", "ea", 0.03, 0.06, 5, "SUP-WWS", "Wicks")
add("CMP-JAR", "Clear glass jar, 12 oz", "component", "ea", 1.85, 3.00, 14, "SUP-GBG", "Vessels")
add("CMP-LID", "Walnut wood lid, 12 oz", "component", "ea", 0.85, 1.60, 10, "SUP-SLC", "Lids")
for code, name, desc, oc, pop, season in scents:
    add(f"CMP-OIL-{code}", f"Fragrance oil – {desc}", "component", "oz", oc, round(oc * 1.8, 2), 12, "SUP-AFH", "Fragrance")
for code, name, desc, oc, pop, season in scents:
    add(f"CMP-LBL-{code}", f"Printed label – {name}", "component", "ea", 0.22, 0.40, 6, "SUP-BPL", "Labels")
add("CMP-LBL-CUSTOM", "Printed label – Customizable (blank)", "component", "ea", 0.24, 0.45, 6, "SUP-BPL", "Labels")

# Resale accessories (bought, sold as-is)
add("ACC-MATCH", "Cabin matches (tin)", "resale", "ea", 1.10, 4.00, 5, "SUP-WWS", "Accessories", image="assets/products/ACC-MATCH.jpg")
add("ACC-TRIM", "Steel wick trimmer", "resale", "ea", 3.20, 9.00, 5, "SUP-WWS", "Accessories", image="assets/products/ACC-TRIM.jpg")

OIL_OZ = 1.2
def bom(code):
    b = [{"itemId": "CMP-WAX", "qty": 0.75}, {"itemId": "CMP-WCK", "qty": 1}, {"itemId": "CMP-STK", "qty": 1},
         {"itemId": "CMP-JAR", "qty": 1}, {"itemId": "CMP-LID", "qty": 1}]
    if code == "CUSTOM":
        return b + [{"itemId": "CMP-LBL-CUSTOM", "qty": 1}]
    return b + [{"itemId": f"CMP-LBL-{code}", "qty": 1}, {"itemId": f"CMP-OIL-{code}", "qty": OIL_OZ}]

it_by = {i["id"]: i for i in items}
avg_oil = sum(x[3] for x in scents) / len(scents)
def roll(b, extra=0): return round(sum(it_by[l["itemId"]]["avgCost"] * l["qty"] for l in b) + extra, 4)

PRICE = 24.0
for code, name, desc, oc, pop, season in scents:
    b = bom(code)
    add(f"SY-{code}", name, "finished", "ea", roll(b), PRICE, 2, None, "Candles", bom=b, scent=desc, size="12 oz",
        image=f"assets/products/SY-{code}.jpg")
b = bom("CUSTOM")
add("SY-CUSTOM", "Customizable", "finished", "ea", roll(b, OIL_OZ * avg_oil), 30.0, 1, None, "Candles", bom=b,
    scent="Build-your-own blend of two scents", size="12 oz", custom=True, blendOz=OIL_OZ, image="assets/products/SY-CUSTOM.jpg")
it_by = {i["id"]: i for i in items}

# ---------------- Sales history (daily summaries, storefront + online pickup) ----------------
month_season = {5: 0.75, 6: 0.70, 7: 0.62, 8: 0.72, 9: 1.00, 10: 1.22, 11: 1.55}
dow = [0.80, 0.80, 0.90, 1.00, 1.30, 1.55, 0.0]  # Mon..Sun (closed Sunday)
scent_season = {
    "fall":   {5: 0.8, 6: 0.75, 7: 0.75, 8: 0.9, 9: 1.35, 10: 1.45, 11: 1.25},
    "winter": {5: 0.75, 6: 0.7, 7: 0.7, 8: 0.8, 9: 1.0, 10: 1.2, 11: 1.5},
    "flat":   {m: 1.0 for m in range(1, 13)},
    "summer": {5: 1.35, 6: 1.45, 7: 1.4, 8: 1.2, 9: 0.9, 10: 0.75, 11: 0.7},
}
BASE = 2.5  # avg units/day per candle at season 1.0 & pop 1.0

def poisson(lam):
    if lam <= 0: return 0
    L, k, p = math.exp(-lam), 0, 1.0
    while True:
        k += 1; p *= random.random()
        if p <= L: return k - 1

history = {}
d = HIST_START
while d < TODAY:
    m = d.month
    f = month_season[m] * dow[d.weekday()]
    # Father's Day (Jun 21 2026) week and Black Friday-ish promos
    if dt.date(2026, 6, 13) <= d <= dt.date(2026, 6, 20): f *= 1.9
    if dt.date(2026, 10, 26) <= d <= dt.date(2026, 10, 31): f *= 1.15
    trend = 1 + 0.0012 * (d - HIST_START).days  # brand growing
    day = {}
    candles = 0
    if f > 0:
        for code, name, desc, oc, pop, season in scents + [("CUSTOM", "", "", 0, CUSTOM_POP, "winter")]:
            if True:
                lam = BASE * pop * f * trend * scent_season[season][m]
                q = poisson(lam)
                if q:
                    iid = f"SY-{code}"
                    it = it_by[iid]
                    disc = 0.15 if random.random() < 0.06 else (0.10 if (d.weekday() == 5 and random.random() < 0.3) else 0.0)
                    rev = round(q * it["price"] * (1 - disc), 2)
                    cost = round(q * it["stdCost"] * random.uniform(0.98, 1.03), 2)
                    day[iid] = [q, rev, cost, round(q * it["price"] - rev, 2)]
                    candles += q
        for acc, rate in (("ACC-MATCH", 0.22), ("ACC-TRIM", 0.06)):
            q = poisson(candles * rate)
            if q:
                it = it_by[acc]
                day[acc] = [q, round(q * it["price"], 2), round(q * it["stdCost"], 2), 0]
    if day:
        key = d.strftime("%Y-%m")
        history.setdefault(key, {"month": key, "days": {}})["days"][iso(d)] = day
    d += dt.timedelta(days=1)

# ---------------- Stock on hand ----------------
stock = []
def put(iid, loc, q): stock.append({"itemId": iid, "locId": loc, "qty": q})
# usage over last 90 days -> stock levels relative to reorder points (a few deliberately low)
use = {i["id"]: 0.0 for i in items}
cut = TODAY - dt.timedelta(days=90)
for mth in history.values():
    for dd, its in mth["days"].items():
        if dt.date.fromisoformat(dd) < cut: continue
        for iid, v in its.items():
            use[iid] += v[0]
            for b in it_by[iid].get("bom") or []: use[b["itemId"]] += v[0] * b["qty"]
            if it_by[iid].get("custom"):
                for code, *_ in scents: use[f"CMP-OIL-{code}"] += v[0] * OIL_OZ / len(scents)
avg = {k: v / 90 for k, v in use.items()}
low = {"CMP-JAR": 0.6, "CMP-OIL-SNKR": 0.55, "SY-BUCK": 0.0, "SY-LOAF": 0.5, "CMP-LBL-ASH": 0.8, "SY-CUSTOM": 0.0}
fg_str, fg_stu, cmp_wh, cmp_stu, acc_str = {}, {}, {}, {}, {}
for it in items:
    i = it["id"]; lt = it["leadTimeDays"] if it["type"] != "finished" else 2
    rop = avg[i] * lt * 1.35 + 3
    f = low.get(i, random.uniform(1.4, 2.6))
    if it.get("custom"):
        fg_str[i] = 0; fg_stu[i] = 0
    elif it["type"] == "finished":
        tot = int(round(rop * f + (avg[i] * 6 if i not in low else 0)))
        fg_str[i] = int(round(tot * 0.65)); fg_stu[i] = tot - fg_str[i]
    elif it["type"] == "resale":
        tot = int(round(rop * f)); acc_str[i] = int(round(tot * 0.6)); cmp_wh[i] = tot - acc_str[i]
    else:
        tot = rop * f; r = 1 if it["uom"] == "ea" else 0
        cmp_stu[i] = round(tot * 0.2, r) if r == 0 else int(tot * 0.2); cmp_wh[i] = round(tot - cmp_stu[i], 1) if r == 0 else int(tot - cmp_stu[i])
for it in items:
    i = it["id"]
    for loc, src in (("WH", cmp_wh), ("STU", {**cmp_stu, **fg_stu}), ("STR", {**fg_str, **acc_str})):
        put(i, loc, src.get(i, 0))

# ---------------- Purchase order history ----------------
pos = []
po_no = [1000]
comp_by_sup = {}
for it in items:
    if it["supplierId"]: comp_by_sup.setdefault(it["supplierId"], []).append(it["id"])
typical_qty = {"CMP-WAX": 300, "CMP-WCK": 600, "CMP-STK": 1000, "CMP-JAR": 432, "CMP-LID": 400, "CMP-LBL-CUSTOM": 150, "ACC-MATCH": 72, "ACC-TRIM": 24}
for code, *_ in scents: typical_qty[f"CMP-OIL-{code}"] = 96; typical_qty[f"CMP-LBL-{code}"] = 200
cadence = {"SUP-RMW": 21, "SUP-WWS": 30, "SUP-GBG": 26, "SUP-SLC": 34, "SUP-AFH": 24, "SUP-BPL": 32}
for sid, s in sup_by.items():
    d = HIST_START + dt.timedelta(days=random.randint(2, 10))
    while d < TODAY - dt.timedelta(days=s["leadTimeDays"] + 6):
        po_no[0] += 1
        ids = comp_by_sup[sid]
        chosen = ids if len(ids) <= 3 else random.sample(ids, random.randint(2, min(4, len(ids))))
        lines = []
        for iid in chosen:
            q = int(typical_qty[iid] * random.choice([0.75, 1, 1, 1.25]))
            fill = random.uniform(*s["fill"])
            rq = q if fill > 0.985 else max(1, int(q * fill))
            lines.append({"itemId": iid, "qty": q, "unitCost": round(it_by[iid]["stdCost"] * random.uniform(0.97, 1.04), 4), "received": rq})
        expected = d + dt.timedelta(days=s["leadTimeDays"])
        pl, lo, hi = s['late']
        actual = expected + dt.timedelta(days=(random.randint(lo, hi) if random.random() < pl else -random.choice([0, 0, 0, 1])))
        total = round(sum(l["received"] * l["unitCost"] for l in lines), 2)
        due = actual + dt.timedelta(days=s["netDays"])
        paid = due < TODAY - dt.timedelta(days=2) or random.random() < 0.3 and due < TODAY + dt.timedelta(days=10)
        loc = "WH"
        pos.append({"id": f"PO-{po_no[0]}", "number": po_no[0], "supplierId": sid, "status": "Closed", "orderDate": iso(d),
                    "expectedDate": iso(expected), "locId": loc, "lines": lines,
                    "receipts": [{"date": iso(actual), "locId": loc, "lines": [{"itemId": l["itemId"], "qty": l["received"]} for l in lines], "by": "Seed"}],
                    "receivedDate": iso(actual), "dueDate": iso(due), "paid": bool(paid), "paidDate": iso(min(due, TODAY - dt.timedelta(days=1))) if paid else None,
                    "createdBy": "Seed", "notes": ""})
        d += dt.timedelta(days=int(cadence[sid] * random.uniform(0.8, 1.2)))

# Mark the most recent few as received-but-open (status Received) and add open POs (Order Sent)
for p in sorted(pos, key=lambda p: p["orderDate"])[-5:]:
    p["status"] = "Received"
open_pos = [
    ("SUP-RMW", TODAY - dt.timedelta(days=3), [("CMP-WAX", 200)]),
    ("SUP-AFH", TODAY - dt.timedelta(days=5), [("CMP-OIL-ASH", 96), ("CMP-OIL-BUCK", 64)]),
    ("SUP-GBG", TODAY - dt.timedelta(days=2), [("CMP-JAR", 288)]),
]
for sid, od, ls in open_pos:
    po_no[0] += 1
    s = sup_by[sid]
    pos.append({"id": f"PO-{po_no[0]}", "number": po_no[0], "supplierId": sid, "status": "Order Sent", "orderDate": iso(od),
                "expectedDate": iso(od + dt.timedelta(days=s["leadTimeDays"])), "locId": "WH",
                "lines": [{"itemId": i, "qty": q, "unitCost": it_by[i]["stdCost"], "received": 0} for i, q in ls],
                "receipts": [], "receivedDate": None, "dueDate": None, "paid": False, "paidDate": None, "createdBy": "Seed", "notes": ""})

# ---------------- Production order history ----------------
scrap_reasons = ["Sinkhole / uneven top", "Wet spots (glass adhesion)", "Wick off-center", "Cracked jar", "Frosting", "Fragrance seepage"]
prods = []
wo = [5000]
d = HIST_START + dt.timedelta(days=3)
fgs = [i for i in items if i["type"] == "finished" and not i.get("custom")]
while d < TODAY - dt.timedelta(days=2):
    if d.weekday() < 5:
        for _ in range(random.choice([0, 1, 1, 2])):
            it = random.choice(fgs)
            started = random.choice([24, 36, 36, 48, 48, 60])
            scrap_rate = random.choice([0, 0, 0.02, 0.03, 0.04, 0.06, 0.08])
            scrap = int(round(started * scrap_rate))
            rework = 1 if random.random() < 0.2 else 0
            good = started - scrap
            h = random.choice([8, 9, 10, 13])
            dur = random.uniform(2.5, 5.5) * (started / 42)
            start = dt.datetime(d.year, d.month, d.day, h, random.choice([0, 15, 30, 45]))
            fin = start + dt.timedelta(hours=dur)
            wo[0] += 1
            consumed = [{"itemId": l["itemId"], "qty": round(l["qty"] * started, 3), "unitCost": it_by[l["itemId"]]["stdCost"]} for l in it["bom"]]
            matcost = sum(c["qty"] * c["unitCost"] for c in consumed)
            prods.append({"id": f"WO-{wo[0]}", "number": wo[0], "itemId": it["id"], "locId": "STU", "qtyPlanned": started,
                          "qtyStarted": started, "qtyGood": good, "qtyScrap": scrap, "qtyRework": rework,
                          "scrapReason": random.choice(scrap_reasons) if scrap else None,
                          "status": "Completed", "dueDate": iso(d + dt.timedelta(days=1)), "createdAt": start.isoformat(),
                          "startedAt": start.isoformat(), "finishedAt": fin.isoformat(), "consumed": consumed,
                          "materialCost": round(matcost, 2), "unitCost": round(matcost / good, 4) if good else 0, "createdBy": "Seed"})
    d += dt.timedelta(days=1)
# one released (in progress), one planned
wo[0] += 1
it = it_by["SY-ASH"]
st = dt.datetime(TODAY.year, TODAY.month, TODAY.day, 8, 30)
cons = [{"itemId": l["itemId"], "qty": round(l["qty"] * 48, 3), "unitCost": it_by[l["itemId"]]["avgCost"]} for l in it["bom"]]
prods.append({"id": f"WO-{wo[0]}", "number": wo[0], "itemId": it["id"], "locId": "STU", "qtyPlanned": 48, "qtyStarted": 48,
              "qtyGood": 0, "qtyScrap": 0, "qtyRework": 0, "scrapReason": None, "status": "In Progress", "dueDate": iso(TODAY + dt.timedelta(days=1)),
              "createdAt": st.isoformat(), "startedAt": st.isoformat(), "finishedAt": None, "consumed": cons,
              "materialCost": round(sum(c["qty"] * c["unitCost"] for c in cons), 2), "unitCost": 0, "createdBy": "Seed"})
wo[0] += 1
prods.append({"id": f"WO-{wo[0]}", "number": wo[0], "itemId": "SY-BUCK", "locId": "STU", "qtyPlanned": 36, "qtyStarted": 0,
              "qtyGood": 0, "qtyScrap": 0, "qtyRework": 0, "scrapReason": None, "status": "Planned", "dueDate": iso(TODAY + dt.timedelta(days=3)),
              "createdAt": f"{iso(TODAY)}T09:00:00", "startedAt": None, "finishedAt": None, "consumed": [], "materialCost": 0, "unitCost": 0, "createdBy": "Seed"})

# ---------------- Customers ----------------
names = [("Tanner", "Holt"), ("Brigham", "Sorensen"), ("Caleb", "Nguyen"), ("Jaxon", "Reyes"), ("Mason", "Whitlock"),
         ("Ethan", "Kowalski"), ("Logan", "Tuiasosopo"), ("Hunter", "Price"), ("Isaac", "Barlow"), ("Megan", "Carter")]
customers = []
for i, (f, l) in enumerate(names, 1):
    customers.append({"id": f"CUS-{100+i}", "name": f"{f} {l}", "email": f"{f.lower()}.{l.lower()}@example.com",
                      "phone": f"801-555-{1200+i*7:04d}", "pin": f"{1000 + i*111 % 9000:04d}"[-4:], "city": random.choice(["Provo", "Orem", "Lehi", "Springville", "American Fork"]),
                      "since": iso(HIST_START - dt.timedelta(days=random.randint(10, 400)))})
customers[0]["pin"] = "1234"
for k, c in enumerate(customers): c["rewardsStart"] = [85, 240, 40, 130, 15, 310, 60, 95, 175, 20][k % 10]

# ---------------- Sales orders (open = MRP demand) ----------------
sos = []
so_no = [7000]
def so(cust, loc, due, lines, status, channel="Sales order", created=None, notes=""):
    so_no[0] += 1
    sos.append({"id": f"SO-{so_no[0]}", "number": so_no[0], "customerId": cust, "locId": loc, "dueDate": iso(due),
                "lines": [{"itemId": i, "qty": q, "price": it_by[i]["price"], "fulfilled": q if status in ("Fulfilled", "Closed") else 0} for i, q in lines],
                "status": status, "channel": channel, "createdAt": f"{iso(created or TODAY - dt.timedelta(days=random.randint(1, 6)))}T11:00:00",
                "notes": notes, "createdBy": "Seed", "history": [{"status": status, "at": f"{iso(TODAY - dt.timedelta(days=1))}T12:00:00", "by": "Seed"}]})
so("CUS-102", "STR", TODAY + dt.timedelta(days=9), [("SY-ASH", 24), ("ACC-MATCH", 24)], "Order Placed", notes="Groomsmen gifts")
so("CUS-105", "STR", TODAY + dt.timedelta(days=16), [("SY-2X4", 60)], "Order Placed", notes="Corporate holiday gifts – Whitlock Construction")
so("CUS-104", "STR", TODAY + dt.timedelta(days=12), [("SY-GREASE", 30), ("SY-PUMP87", 30)], "Order Placed", notes="Auto shop customer appreciation")
so("CUS-108", "STR", TODAY + dt.timedelta(days=23), [("SY-BUCK", 48), ("SY-LOAF", 24)], "Order Placed", notes="Ward Christmas gifts")
so("CUS-101", "STR", TODAY + dt.timedelta(days=5), [("SY-PIT", 2), ("SY-SNKR", 1)], "Order Placed", channel="Online pickup")
so("CUS-103", "STR", TODAY + dt.timedelta(days=26), [("SY-SNKR", 36), ("SY-STORM", 12)], "Order Placed", notes="Gym member appreciation")
so("CUS-106", "STR", TODAY - dt.timedelta(days=6), [("SY-BLADE", 6)], "Closed", created=TODAY - dt.timedelta(days=12))
so("CUS-107", "STR", TODAY - dt.timedelta(days=2), [("SY-LOAF", 4)], "Fulfilled", channel="Online pickup", created=TODAY - dt.timedelta(days=4))

staff = [
    {"id": "U1", "name": "JJ Beal", "role": "Manager", "pin": "1111"},
    {"id": "U2", "name": "Teammate 2", "role": "Cashier", "pin": "2222"},
    {"id": "U3", "name": "Teammate 3", "role": "Production Lead", "pin": "3333"},
    {"id": "U4", "name": "Teammate 4", "role": "Purchasing", "pin": "4444"},
    {"id": "U5", "name": "Teammate 5", "role": "Inventory Clerk", "pin": "5555"},
    {"id": "U6", "name": "Teammate 6", "role": "Finance", "pin": "6666"},
]

# ---------------- Past cycle counts (for the inventory-accuracy KPI) ----------------
counts = []
cc_reasons = ["Cycle count correction", "Damaged in handling", "Theft / shrink", "Found stock"]
d = HIST_START + dt.timedelta(days=12); n = 900
locs_cycle = ["STR", "WH", "STU"]
k = 0
while d < TODAY - dt.timedelta(days=3):
    loc = locs_cycle[k % 3]; k += 1; n += 1
    pool = [i for i in items if not i.get("custom") and (i["type"] != "component" if loc == "STR" else (i["type"] == "component" if loc == "WH" else True))]
    pick = random.sample(pool, min(len(pool), random.randint(6, 11)))
    lines = []
    for it in pick:
        sysq = random.randint(8, 60) if it["uom"] == "ea" else round(random.uniform(10, 80), 1)
        var = 0
        if random.random() < 0.09:
            var = random.choice([-2, -1, -1, 1]) if it["uom"] == "ea" else round(random.choice([-1.5, -0.8, 0.6]), 1)
        lines.append({"itemId": it["id"], "system": sysq, "counted": round(sysq + var, 2), "variance": var, "value": round(var * it["avgCost"], 2),
                      "reason": (random.choice(cc_reasons[:3]) if var < 0 else "Found stock") if var else None})
    matched = sum(1 for l in lines if not l["variance"])
    counts.append({"id": f"CC-{n}", "number": n, "locId": loc, "at": f"{iso(d)}T{random.choice(['08','09','17'])}:{random.choice(['05','20','40'])}:00",
                   "by": random.choice(["JJ Beal", "Teammate 5"]), "blind": True, "lines": lines, "items": len(lines), "variances": len(lines) - matched,
                   "accuracy": round(matched / len(lines), 4), "value": round(sum(l["value"] for l in lines), 2)})
    d += dt.timedelta(days=random.randint(12, 18))

settings = {"company": "Smell Yeah! Candles", "taxRate": 0.0745, "orderingCost": 35.0, "holdingCostPct": 0.25,
            "serviceZ": 1.65, "reviewPeriodDays": 14, "productionLeadDays": 2,
            "opex": {"Rent – Provo storefront & studio": 1850, "Wages (part-time staff)": 4600, "Utilities": 380, "Marketing": 550, "Software & card fees": 220},
            "historyNote": "Daily sales summaries imported from the previous POS (May–Nov 2026)",
            "lookbackDays": 90, "seededAt": f"{iso(TODAY)}T08:00:00"}

seed = {"version": 2, "today": iso(TODAY), "settings": settings, "locations": locations,
        "suppliers": [{k: v for k, v in s.items() if k not in ("late", "fill")} for s in suppliers],
        "items": items, "stock": stock, "history": list(history.values()), "purchaseOrders": pos,
        "productionOrders": prods, "counts": counts, "customers": customers, "salesOrders": sos, "staff": staff}
# Bundles / kits (added last so they don't affect history or stock generation). Sold at one price; each part leaves stock.
add("KIT-CAMP", "Campfire Kit", "kit", "ea", 0, 32.0, 0, None, "Bundles", kit=[{"choose": "candle", "qty": 1}, {"itemId": "ACC-MATCH", "qty": 1}, {"itemId": "ACC-TRIM", "qty": 1}],
    preview=["SY-ASH", "ACC-MATCH", "ACC-TRIM"], desc="Any candle + cabin matches + a steel wick trimmer. Everything he needs to light it up right.", tagline="Candle + matches + trimmer · save $5")
add("KIT-3PK", "3-Candle Pack", "kit", "ea", 0, 60.0, 0, None, "Bundles", kit=[{"choose": "candle", "qty": 3}],
    preview=["SY-PIT", "SY-ASH", "SY-LOAF"], desc="Pick any three candles and save. Garage, cabin and kitchen covered.", tagline="Any 3 candles · save $12")
seed["items"] = items
json.dump(seed, open("data/seed.json", "w"), separators=(",", ":"))
tot = sum(v[1] for m in history.values() for dd in m["days"].values() for v in dd.values())
units = sum(v[0] for m in history.values() for dd in m["days"].values() for k, v in dd.items() if k.startswith("SY"))
print("items", len(items), "POs", len(pos), "WOs", len(prods), "SOs", len(sos), "hist months", len(history), "rev", round(tot), "candle units", units)
for k in sorted(history): print(k, round(sum(v[1] for dd in history[k]["days"].values() for v in dd.values())))
