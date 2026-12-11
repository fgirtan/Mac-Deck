"""Notion weekly: lista de task-uri dintr-o bază de date Notion (implicit „Săptămânal”), pe telefon.

Citește prin API-ul oficial Notion, cu token-ul unei integrări interne. Tap pe un task de pe telefon îl marchează
„Done” în Notion; tap din nou îl readuce la statusul de dinainte.

Sursa se dă prin nume (deck-ul o caută în Notion) sau prin link. Merge și o pagină cu checkbox-uri (to-do).

Token-ul stă doar pe Mac, în ~/.macdeck/notion.json. Nu intră în config.json, care ajunge și pe telefon.
Notion nu trimite notificări către o aplicație locală, așa că deck-ul recitește lista la câteva secunde
cât timp pagina e deschisă pe telefon."""
import datetime as dt
import json
import os
import re
import threading
import time
import urllib.error
import urllib.request

from .config import HOME

API = os.environ.get("MACDECK_NOTION_API", "https://api.notion.com/v1").rstrip("/")
SECRET_PATH = os.path.join(HOME, "notion.json")
V_NEW = "2025-09-03"     # baze de date cu „data sources” (necesar pentru bazele cu mai multe surse)
V_OLD = "2022-06-28"     # rezervă, dacă versiunea nouă e refuzată
MONTHS = ["ian", "feb", "mar", "apr", "mai", "iun", "iul", "aug", "sep", "oct", "nov", "dec"]

DONE_NAME = re.compile(r"done|gata|finaliz|complet|bifat|rezolvat|terminat|f[ăa]cut|check", re.I)
STATUS_NAME = re.compile(r"status|stare|stadiu|progres", re.I)
DONE_OPTION = re.compile(r"done|gata|finaliz|complet|rezolvat|terminat|f[ăa]cut|[îi]nchis|closed|archiv", re.I)
DATE_NAME = re.compile(r"due|deadline|termen|scaden|dat[ăa]|date|\bzi\b|ziua|day|when|c[âa]nd|planific|schedul", re.I)
NOTE_NAME = re.compile(r"coment|comment|not[ăae]|notit|detali|descri|observ", re.I)


class NotionError(Exception):
    def __init__(self, msg, status=None, code=None):
        super().__init__(msg)
        self.status = status
        self.code = code


# ------------------------------------------------------------------ token (doar pe Mac)

def load_token():
    env = os.environ.get("MACDECK_NOTION_TOKEN")
    if env:
        return env.strip()
    try:
        with open(SECRET_PATH, encoding="utf-8") as f:
            return (json.load(f).get("token") or "").strip()
    except (OSError, ValueError):
        return ""


def save_token(token):
    token = (token or "").strip()
    if not token:
        try:
            os.remove(SECRET_PATH)
        except OSError:
            pass
        return
    os.makedirs(HOME, exist_ok=True)
    tmp = SECRET_PATH + ".tmp"
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump({"token": token}, f)
    os.replace(tmp, SECRET_PATH)
    os.chmod(SECRET_PATH, 0o600)


# ------------------------------------------------------------------ utilitare

UUID_RE = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32}", re.I)


def parse_id(src):
    """ID-ul paginii sau al bazei de date dintr-un link Notion (sau ID-ul simplu)."""
    src = (src or "").strip()
    path = src.split("?", 1)[0].split("#", 1)[0]
    found = UUID_RE.findall(path)
    if not found:
        return None
    raw = found[-1].replace("-", "").lower()
    return "%s-%s-%s-%s-%s" % (raw[:8], raw[8:12], raw[12:16], raw[16:20], raw[20:])


def plain(rich):
    return "".join((r.get("plain_text") or "") for r in (rich or [])).strip()


def _friendly(status, code, message):
    if status == 401:
        return "Token-ul Notion nu e valid. Verifică-l în configurator → Pagini și liste → Notion weekly."
    if status == 404 or code == "object_not_found":
        return ("Notion nu găsește pagina sau integrarea nu are acces la ea. În Notion, deschide pagina, "
                "apasă ••• → Connections și adaugă integrarea.")
    if status == 403:
        return ("Integrarea nu are voie să facă asta. Pe notion.so/profile/integrations → integrarea ta → Capabilities, "
                "bifează Read content, Update content și Insert content, apoi Save.")
    if status == 429:
        return "Prea multe cereri către Notion. Reîncerc în câteva secunde."
    return "Notion: %s" % (message or code or status)


class Client:
    def __init__(self, token, version=V_NEW):
        self.token = token
        self.version = version

    def req(self, method, path, body=None, timeout=15, _retry=True):
        data = json.dumps(body).encode() if body is not None else None
        r = urllib.request.Request(API + path, data=data, method=method, headers={
            "Authorization": "Bearer " + self.token,
            "Notion-Version": self.version,
            "Content-Type": "application/json",
            "User-Agent": "mac-deck",
        })
        try:
            with urllib.request.urlopen(r, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8") or "{}")
        except urllib.error.HTTPError as e:
            try:
                err = json.loads(e.read().decode("utf-8") or "{}")
            except ValueError:
                err = {}
            code, msg = err.get("code"), err.get("message") or ""
            if _retry and e.code == 429:
                time.sleep(min(float(e.headers.get("Retry-After") or 1), 3))
                return self.req(method, path, body, timeout, _retry=False)
            if _retry and e.code == 400 and self.version == V_NEW and "version" in msg.lower():
                self.version = V_OLD
                return self.req(method, path, body, timeout, _retry=False)
            raise NotionError(_friendly(e.code, code, msg), e.code, code)
        except urllib.error.URLError as e:
            raise NotionError("Nu pot ajunge la Notion (%s). Mac-ul e conectat la internet?" % getattr(e, "reason", e))
        except OSError as e:
            raise NotionError("Nu pot ajunge la Notion (%s)." % e)

    def paged(self, method, path, body=None, limit=300):
        out, cursor = [], None
        while True:
            if method == "GET":
                sep = "&" if "?" in path else "?"
                p = path + sep + "page_size=100" + ("&start_cursor=" + cursor if cursor else "")
                r = self.req("GET", p)
            else:
                b = dict(body or {}, page_size=100)
                if cursor:
                    b["start_cursor"] = cursor
                r = self.req(method, path, b)
            out += r.get("results") or []
            cursor = r.get("next_cursor")
            if not r.get("has_more") or not cursor or len(out) >= limit:
                return out


# ------------------------------------------------------------------ schema bazei de date

def detect(props, overrides=None):
    """Alege proprietățile pentru titlu, „gata”, dată și comentariu. Cele alese în configurator au prioritate."""
    overrides = overrides or {}
    by_type = {}
    for name, p in props.items():
        by_type.setdefault(p.get("type"), []).append(name)

    def pick(key, types, name_re=None):
        o = overrides.get(key)
        if o == "-":
            return None
        if o and o in props and props[o].get("type") in types:
            return o
        cands = [n for t in types for n in by_type.get(t, [])]
        for n in cands:
            if not name_re or name_re.search(n):
                return n
        return None

    title = (by_type.get("title") or [None])[0]
    if overrides.get("done") == "-":
        done = None
    else:
        done = (pick("done", ["checkbox"], DONE_NAME) or pick("done", ["status"])
                or pick("done", ["select"], STATUS_NAME) or pick("done", ["checkbox"]))
    date = pick("date", ["date"], DATE_NAME) or pick("date", ["date"])
    note = pick("note", ["rich_text"], NOTE_NAME)
    return {"title": title, "done": done, "date": date, "note": note}


def done_rules(prop):
    """Pentru proprietatea „gata”: ce valori înseamnă terminat și ce se scrie la bifare/debifare."""
    t = prop.get("type")
    if t == "checkbox":
        return {"type": t}
    opts = (prop.get(t) or {}).get("options") or []
    names = [o.get("name") for o in opts]
    if t == "status":
        groups = (prop.get("status") or {}).get("groups") or []
        by_id = {o.get("id"): o.get("name") for o in opts}
        comp = next((g for g in groups if re.search(r"complete|finaliz|gata|done", g.get("name") or "", re.I)),
                    groups[-1] if groups else None)
        first = groups[0] if groups else None
        done = [by_id[i] for i in (comp or {}).get("option_ids", []) if i in by_id]
        todo = [by_id[i] for i in (first or {}).get("option_ids", []) if i in by_id]
        done = done or [n for n in names if DONE_OPTION.search(n)]
        todo = todo or [n for n in names if n not in done]
    else:  # select
        done = [n for n in names if DONE_OPTION.search(n)]
        todo = [n for n in names if n not in done]
    set_done = next((n for n in done if re.search(r"done|gata", n, re.I)), done[0] if done else None)
    set_todo = next((n for n in todo if re.search(r"not started|to.?do|de f[ăa]cut|nou", n, re.I)), todo[0] if todo else None)
    colors = {o.get("name"): o.get("color") or "default" for o in opts}
    return {"type": t, "done": done, "set_done": set_done, "set_todo": set_todo, "options": names, "colors": colors}


def status_list(rules):
    """Statusurile între care se poate comuta din telefon (swipe și pop-up)."""
    if not rules or rules["type"] == "checkbox":
        return []
    return [{"name": n, "color": rules["colors"].get(n, "default"), "done": n in rules["done"]} for n in rules["options"]]


def is_done(value, rules):
    t = rules["type"]
    if t == "checkbox":
        return bool(value.get("checkbox"))
    v = value.get(t) or {}
    return (v.get("name") if isinstance(v, dict) else None) in rules["done"]


def done_payload(rules, done, restore=None):
    t = rules["type"]
    if t == "checkbox":
        return {"checkbox": bool(done)}
    if not done and restore and restore in rules["options"] and restore not in rules["done"]:
        return {t: {"name": restore}}   # înapoi la statusul de dinainte (ex. In progress)
    name = rules["set_done"] if done else rules["set_todo"]
    if done and not name:
        raise NotionError("Nu știu ce valoare înseamnă „Done” în proprietatea aleasă. Alege alta în configurator.")
    return {t: {"name": name} if name else None}


def day_label(iso):
    try:
        d = dt.date.fromisoformat(iso[:10])
    except (TypeError, ValueError):
        return ""
    return "%d %s" % (d.day, MONTHS[d.month - 1])


def item_from_page(p, sch, rules, today):
    props = p.get("properties") or {}
    it = {"id": p.get("id"), "kind": "page", "url": p.get("url") or "",
          "title": plain((props.get(sch["title"]) or {}).get("title")) or "(fără titlu)", "done": False}
    if sch["done"] and sch["done"] in props:
        val = props[sch["done"]]
        it["done"] = is_done(val, rules)
        v = val.get(rules["type"])
        if rules["type"] in ("status", "select") and isinstance(v, dict) and v.get("name"):
            it["status"] = {"name": v["name"], "color": v.get("color") or "default"}
    if sch["date"] and sch["date"] in props:
        start = ((props[sch["date"]] or {}).get("date") or {}).get("start") or ""
        if start:
            it["due"] = start[:10]
            it["due_label"] = day_label(start) + (" " + start[11:16] if "T" in start else "")
            it["overdue"] = start[:10] < today.isoformat()
            it["today"] = start[:10] == today.isoformat()
    if sch["note"] and sch["note"] in props:
        note = plain((props[sch["note"]] or {}).get("rich_text"))
        if note:
            it["note"] = note[:140]
    return it


def _order(it):
    # ca în Notion: după Due date (cele fără dată la final), Done la sfârșit; altfel ordinea din Notion
    return (it.get("done"), it.get("due") or "9999")


# ------------------------------------------------------------------ sursa: bază de date sau pagină

class Source:
    def __init__(self, kind, id, title, url="", props=None, legacy=False):
        self.kind, self.id, self.title, self.url = kind, id, title, url
        self.props = props or {}
        self.legacy = legacy


def _title_of(obj):
    if obj.get("object") in ("data_source", "database"):
        return plain(obj.get("title"))
    for p in (obj.get("properties") or {}).values():
        if p.get("type") == "title":
            return plain(p.get("title"))
    return ""


def _db_url(obj):
    if obj.get("url"):
        return obj["url"]
    parent = obj.get("parent") or {}
    pid = parent.get("database_id") or obj.get("id") or ""
    return "https://www.notion.so/" + pid.replace("-", "")


def resolve(client, sid, prefer=None):
    """Află ce e la ID-ul dat: bază de date (cu data source) sau pagină."""
    first_err = None
    try:
        db = client.req("GET", "/databases/" + sid)
    except NotionError as e:
        if e.status not in (400, 404):
            raise
        db, first_err = None, e
    if db:
        title = plain(db.get("title"))
        dss = db.get("data_sources")
        if dss:
            # o bază cu mai multe surse (ex. „Săptămânal and New data source”): sursa cu numele căutat,
            # altfel prima care nu e „New data source”
            want = (prefer or "").strip().lower()
            ds_ref = (next((d for d in dss if want and (d.get("name") or "").strip().lower() == want), None)
                      or next((d for d in dss if not (d.get("name") or "").lower().startswith("new data source")), None)
                      or dss[0])
            ds = client.req("GET", "/data_sources/" + ds_ref["id"])
            return Source("db", ds_ref["id"], ds_ref.get("name") or plain(ds.get("title")) or title,
                          db.get("url") or _db_url(ds), ds.get("properties"))
        if "properties" in db:
            return Source("db", db["id"], title, db.get("url") or "", db["properties"], legacy=True)
    try:
        page = client.req("GET", "/pages/" + sid)
    except NotionError:
        raise first_err or NotionError(_friendly(404, None, ""), 404)
    return Source("page", page["id"], _title_of(page) or "Pagină Notion", page.get("url") or "")


def find_by_name(client, name):
    """Caută în Notion o bază de date sau o pagină după nume (doar ce a fost partajat cu integrarea)."""
    r = client.req("POST", "/search", {"query": name, "page_size": 50,
                                       "sort": {"direction": "descending", "timestamp": "last_edited_time"}})
    want = name.strip().lower()
    res = [o for o in r.get("results") or [] if o.get("object") in ("data_source", "database", "page")]
    exact = [o for o in res if _title_of(o).strip().lower() == want]
    pool = exact or [o for o in res if want in _title_of(o).lower()]
    if not pool:
        raise NotionError("Nu găsesc în Notion nimic numit „%s”. Fie numele e altul, fie integrarea nu are acces: "
                          "în Notion, pe baza de date → ••• → Connections → adaugă integrarea." % name, 404)
    pool.sort(key=lambda o: o.get("object") == "page")   # bazele de date înaintea paginilor
    o = pool[0]
    if o["object"] == "data_source":
        ds = client.req("GET", "/data_sources/" + o["id"])
        return Source("db", o["id"], _title_of(o) or name, _db_url(ds), ds.get("properties"))
    return resolve(client, o["id"], prefer=name)


def query(client, src, body, limit=300):
    path = ("/databases/%s/query" if src.legacy else "/data_sources/%s/query") % src.id
    return client.paged("POST", path, body, limit)


def page_todos(client, page_id, url, budget=None):
    """Checkbox-urile (to-do) dintr-o pagină, cu titlul secțiunii în care se află. Plus bazele de date din pagină."""
    budget = budget if budget is not None else [40]
    todos, dbs = [], []

    def walk(bid, depth, heading):
        if budget[0] <= 0:
            return
        budget[0] -= 1
        for b in client.paged("GET", "/blocks/%s/children" % bid, limit=500):
            t = b.get("type")
            body = b.get(t) or {}
            if t in ("heading_1", "heading_2", "heading_3"):
                heading = plain(body.get("rich_text")) or heading
            elif t == "to_do":
                todos.append({"id": b["id"], "kind": "block", "title": plain(body.get("rich_text")) or "(fără text)",
                              "done": bool(body.get("checked")), "group": heading,
                              "url": url + "#" + b["id"].replace("-", "") if url else ""})
            elif t == "child_database":
                dbs.append(b["id"])
            if b.get("has_children") and t not in ("child_page", "child_database") and depth < 3:
                sub = plain(body.get("rich_text")) if t in ("toggle", "heading_1", "heading_2", "heading_3") else None
                walk(b["id"], depth + 1, sub or heading)

    walk(page_id, 0, None)
    return todos, dbs


def fetch_list(client, src, pc, today=None):
    """Lista pentru telefon. Întoarce (date, sursa folosită): o pagină fără checkbox-uri, dar cu o bază
    de date în ea, e citită ca bază de date."""
    today = today or dt.date.today()
    show_done = pc.get("show_done", True)
    if src.kind == "page":
        todos, dbs = page_todos(client, src.id, src.url)
        if not todos and dbs:
            sub = resolve(client, dbs[0])
            if sub.kind == "db":
                data, _ = fetch_list(client, sub, pc, today)
                return data, sub
        sections, order = {}, []
        for it in todos:
            g = it.pop("group", None) or ""
            if g not in sections:
                sections[g] = []
                order.append(g)
            if show_done or not it["done"]:
                sections[g].append(it)
        return {"mode": "page", "title": src.title, "url": src.url,
                "sections": [{"title": g or None, "items": sections[g]} for g in order],
                "open": sum(1 for it in todos if not it["done"]), "total": len(todos)}, src

    sch = detect(src.props, pc.get("props"))
    rules = done_rules(src.props[sch["done"]]) if sch["done"] else None
    sorts = [{"property": sch["date"], "direction": "ascending"}] if sch["date"] else []
    sorts.append({"timestamp": "created_time", "direction": "ascending"})
    pages = query(client, src, {"sorts": sorts}, limit=300)
    items = [item_from_page(p, sch, rules, today) for p in pages if not p.get("in_trash") and not p.get("archived")]
    total, n_open = len(items), sum(1 for i in items if not i["done"])
    if not show_done:
        items = [i for i in items if not i["done"]]
    items.sort(key=_order)
    return {"mode": "db", "title": src.title, "url": src.url, "schema": sch, "no_done": not rules,
            "statuses": status_list(rules), "checkbox": bool(rules and rules["type"] == "checkbox"),
            "add": {"date": bool(sch["date"]), "note": bool(sch["note"]),
                    "status": rules.get("set_todo") if rules and rules["type"] != "checkbox" else None},
            "sections": [{"title": None, "items": items}], "open": n_open, "total": total}, src


# ------------------------------------------------------------------ detaliile unui task (pop-up)

def fmt_date(d):
    """{"start": ..., "end": ...} din Notion -> „7 dec 2026, 14:30” / „7–9 dec 2026”."""
    if not d or not d.get("start"):
        return ""

    def one(x, year=True):
        try:
            day = dt.date.fromisoformat(x[:10])
        except ValueError:
            return x
        out = "%d %s" % (day.day, MONTHS[day.month - 1]) + (" %d" % day.year if year else "")
        return out + (", " + x[11:16] if "T" in x else "")
    start, end = d["start"], d.get("end")
    if not end:
        return one(start)
    return one(start, year=start[:4] != end[:4]) + " – " + one(end)


def fmt_prop(p, rel_titles=None):
    """Valoarea unei proprietăți Notion ca text (plus culoare pentru status / select)."""
    t = p.get("type")
    v = p.get(t)
    if t in ("title", "rich_text"):
        return {"text": plain(v)}
    if t in ("status", "select"):
        return {"text": v.get("name"), "color": v.get("color") or "default"} if isinstance(v, dict) else {"text": ""}
    if t == "multi_select":
        return {"text": ", ".join(o.get("name", "") for o in v or []), "chips": [
            {"text": o.get("name", ""), "color": o.get("color") or "default"} for o in v or []]}
    if t == "date":
        return {"text": fmt_date(v)}
    if t == "checkbox":
        return {"text": "✓ da" if v else "nu"}
    if t == "number":
        return {"text": "" if v is None else ("%g" % v)}
    if t in ("url", "email", "phone_number"):
        return {"text": v or "", "link": v if t == "url" else None}
    if t in ("people", "created_by", "last_edited_by"):
        people = v if isinstance(v, list) else [v] if v else []
        return {"text": ", ".join((x or {}).get("name") or "?" for x in people)}
    if t in ("created_time", "last_edited_time"):
        return {"text": fmt_date({"start": v}) if v else ""}
    if t == "relation":
        ids = [r.get("id") for r in v or []]
        names = [(rel_titles or {}).get(i) for i in ids]
        shown = [n for n in names if n]
        return {"text": ", ".join(shown) if shown else ("%d legături" % len(ids) if ids else "")}
    if t == "formula":
        ft = (v or {}).get("type")
        fv = (v or {}).get(ft)
        if ft == "date":
            return {"text": fmt_date(fv)}
        if ft == "boolean":
            return {"text": "✓ da" if fv else "nu"}
        return {"text": "" if fv is None else str(fv)}
    if t == "rollup":
        rt = (v or {}).get("type")
        rv = (v or {}).get(rt)
        if rt == "date":
            return {"text": fmt_date(rv)}
        if rt == "array":
            parts = [fmt_prop(x).get("text") for x in rv or []]
            return {"text": ", ".join(x for x in parts if x)}
        return {"text": "" if rv is None else ("%g" % rv if isinstance(rv, (int, float)) else str(rv))}
    if t == "files":
        return {"text": ", ".join(f.get("name", "") for f in v or [])}
    if t == "unique_id":
        return {"text": ((v or {}).get("prefix") + "-" if (v or {}).get("prefix") else "") + str((v or {}).get("number", ""))}
    return None   # button, verification etc.: nu le afișăm


BLOCK_TEXT = ("paragraph", "heading_1", "heading_2", "heading_3", "bulleted_list_item", "numbered_list_item",
              "to_do", "toggle", "quote", "callout", "code")


def page_content(client, page_id, budget=None, depth=0):
    """Conținutul paginii unui task (text, liste, checkbox-uri), simplificat pentru telefon."""
    budget = budget if budget is not None else [12]
    out = []
    if budget[0] <= 0:
        return out
    budget[0] -= 1
    n = 0
    for b in client.paged("GET", "/blocks/%s/children" % page_id, limit=150):
        t = b.get("type")
        body = b.get(t) or {}
        if t in BLOCK_TEXT:
            n += 1
            item = {"t": t, "text": plain(body.get("rich_text")), "depth": depth}
            if t == "numbered_list_item":
                item["n"] = n
            else:
                n = 0
            if t == "to_do":
                item["checked"] = bool(body.get("checked"))
            if t == "callout" and (body.get("icon") or {}).get("emoji"):
                item["icon"] = body["icon"]["emoji"]
            out.append(item)
        else:
            n = 0
            if t == "divider":
                out.append({"t": "divider", "depth": depth})
            elif t == "child_page":
                out.append({"t": "child", "text": "📄 " + (body.get("title") or ""), "depth": depth})
            elif t == "child_database":
                out.append({"t": "child", "text": "🗂 " + (body.get("title") or ""), "depth": depth})
            elif t in ("image", "file", "pdf", "video", "bookmark", "embed", "link_preview"):
                cap = plain(body.get("caption")) or body.get("url") or t
                out.append({"t": "media", "text": {"image": "🖼 ", "bookmark": "🔗 ", "link_preview": "🔗 "}.get(t, "📎 ") + cap,
                            "depth": depth})
        if b.get("has_children") and t not in ("child_page", "child_database") and depth < 2:
            out += page_content(client, b["id"], budget, depth + 1)
        if len(out) > 200:
            break
    return out


# ------------------------------------------------------------------ starea paginii din deck

class Weekly:
    """Ține ultima listă în memorie și o reîmprospătează în fundal, cât timp cineva se uită."""

    def __init__(self, page_cfg):
        self.page_cfg = page_cfg       # funcție: configurația paginii „notion”
        self.lock = threading.Lock()
        self.data = None               # (timp, date)
        self.error = None
        self.busy = False
        self._src = None               # (cheie, Source, timp)
        self._eff = None               # sursa citită efectiv (baza de date dintr-o pagină, dacă e cazul)
        self._key = None

    # -------- configurare
    def reset(self):
        with self.lock:
            self.data = None
            self.error = None
        self._src = None
        self._eff = None

    def _check_key(self):
        """Dacă s-a schimbat sursa, token-ul sau felul în care se citește, lista veche nu mai e valabilă."""
        pc = self.page_cfg()
        key = json.dumps([pc.get("source"), pc.get("props") or {}, pc.get("show_done", True), load_token()[-6:]],
                         sort_keys=True)
        if key != self._key:
            self._key = key
            self.reset()

    def configured(self):
        return bool(load_token()) and bool((self.page_cfg().get("source") or "").strip())

    def _client(self):
        tok = load_token()
        if not tok:
            raise NotionError("Lipsește token-ul Notion. Adaugă-l în configurator → Pagini și liste → Notion weekly.")
        return Client(tok)

    def source(self, client, force=False):
        src_txt = (self.page_cfg().get("source") or "").strip()
        if not src_txt:
            raise NotionError("Lipsește numele sau link-ul bazei de date. Adaugă-l în configurator → Pagini și liste → Notion weekly.")
        key = (src_txt, client.token)
        cached = self._src
        if not force and cached and cached[0] == key and time.time() - cached[2] < 600:
            return cached[1]
        looks_like_link = src_txt.startswith("http") or UUID_RE.fullmatch(src_txt) is not None
        sid = parse_id(src_txt) if looks_like_link else None
        src = resolve(client, sid) if sid else find_by_name(client, src_txt)
        self._src = (key, src, time.time())
        return src

    # -------- citire
    def fetch(self):
        try:
            client = self._client()
            src = self.source(client)
            data, self._eff = fetch_list(client, src, self.page_cfg())
            with self.lock:
                self.data = (time.time(), data)
                self.error = None
            return data
        except NotionError as e:
            with self.lock:
                self.error = str(e)
            if e.status == 404:
                self._src = None
            raise
        except Exception as e:  # răspuns neașteptat: îl arătăm, nu oprim serverul
            with self.lock:
                self.error = "Eroare la citirea din Notion: %s" % e
            raise NotionError(self.error)
        finally:
            with self.lock:
                self.busy = False

    def fetch_async(self):
        with self.lock:
            if self.busy:
                return
            self.busy = True

        def go():
            try:
                self.fetch()
            except Exception:
                pass
        threading.Thread(target=go, daemon=True).start()

    def refresh_secs(self):
        try:
            return max(5, int(self.page_cfg().get("refresh") or 10))
        except (TypeError, ValueError):
            return 10

    def view(self):
        self._check_key()
        if not load_token():
            return {"setup": "token"}
        if not (self.page_cfg().get("source") or "").strip():
            return {"setup": "source"}
        with self.lock:
            entry, err, busy = self.data, self.error, self.busy
        if not entry or time.time() - entry[0] > self.refresh_secs():
            self.fetch_async()
            busy = True
        if not entry:
            return {"loading": True, "error": err}
        out = dict(entry[1])
        out.update(age=int(time.time() - entry[0]), loading=busy, error=err)
        return out

    def badge(self):
        """Câte task-uri sunt încă de făcut (pentru insigna de pe buton)."""
        with self.lock:
            entry = self.data
        return entry[1].get("open") if entry else None

    def tick(self):
        """Apelat periodic din fundal: ține lista la zi (pentru insigna de pe buton)."""
        if not self.configured():
            return
        self._check_key()
        with self.lock:
            entry = self.data
        if not entry or time.time() - entry[0] > max(60, self.refresh_secs()):
            self.fetch_async()

    # -------- comenzi de pe telefon
    def cmd(self, b, open_url=None):
        c = b.get("cmd")
        if c == "refresh":
            self._src = None
            self.fetch()
            return "Actualizat"
        if c == "toggle":
            return self.toggle(b.get("id"), b.get("kind"), bool(b.get("done")), b.get("restore"))
        if c == "status":
            return self.set_status(b.get("id"), b.get("name"))
        if c == "details":
            return self.details(b.get("id"), b.get("kind"))
        if c == "create":
            return self.create(b.get("title"), b.get("status"), b.get("due"), b.get("note"))
        if c == "open":
            url = b.get("url") or ""
            if not url.startswith("https://"):
                raise ValueError("link invalid")
            if open_url:
                open_url(url)
            return "Deschis în Notion"
        raise ValueError("comandă necunoscută")

    def toggle(self, item_id, kind, done, restore=None):
        if not item_id:
            raise ValueError("task inexistent")
        client = self._client()
        new_status = None
        if kind == "block":
            client.req("PATCH", "/blocks/" + item_id, {"to_do": {"checked": done}})
        else:
            src = self._eff if self._eff and self._eff.kind == "db" else self.source(client)
            if src.kind != "db":
                raise NotionError("Nu găsesc baza de date a task-ului. Apasă ↻ și încearcă din nou.")
            sch = detect(src.props, self.page_cfg().get("props"))
            if not sch["done"]:
                raise NotionError("Baza de date nu are o proprietate pentru „Done” (Status sau checkbox).")
            rules = done_rules(src.props[sch["done"]])
            payload = done_payload(rules, done, restore)
            client.req("PATCH", "/pages/" + item_id, {"properties": {sch["done"]: payload}})
            v = payload.get(rules["type"])
            new_status = v.get("name") if isinstance(v, dict) else None
        # actualizăm imediat ce vede telefonul, apoi recitim din Notion
        with self.lock:
            if self.data:
                for sec in self.data[1].get("sections") or []:
                    for it in sec.get("items") or []:
                        if it.get("id") == item_id:
                            it["done"] = done
                            if new_status and it.get("status"):
                                it["status"] = dict(it["status"], name=new_status)
        self.fetch_async()
        return ("✓ " + (new_status or "Gata")) if done else ("↺ " + (new_status or "Redeschis"))

    def _db(self, client):
        """Baza de date citită efectiv, schema și regulile pentru Status."""
        src = self._eff if self._eff and self._eff.kind == "db" else self.source(client)
        if src.kind != "db":
            raise NotionError("Nu găsesc baza de date a task-ului. Apasă ↻ și încearcă din nou.")
        sch = detect(src.props, self.page_cfg().get("props"))
        rules = done_rules(src.props[sch["done"]]) if sch["done"] else None
        return src, sch, rules

    def _patch_cache(self, item_id, **fields):
        with self.lock:
            if self.data:
                for sec in self.data[1].get("sections") or []:
                    for it in sec.get("items") or []:
                        if it.get("id") == item_id:
                            it.update(fields)

    def set_status(self, item_id, name):
        """Swipe sau pop-up: pune exact statusul ales (Not started, In progress, BAcklog, Done…)."""
        if not item_id or not name:
            raise ValueError("task sau status lipsă")
        client = self._client()
        src, sch, rules = self._db(client)
        if not rules or rules["type"] == "checkbox":
            raise NotionError("Baza de date nu are o proprietate Status.")
        if name not in rules["options"]:
            raise NotionError("Statusul „%s” nu există în Notion." % name)
        client.req("PATCH", "/pages/" + item_id, {"properties": {sch["done"]: {rules["type"]: {"name": name}}}})
        self._patch_cache(item_id, done=name in rules["done"],
                          status={"name": name, "color": rules["colors"].get(name, "default")})
        self.fetch_async()
        return "→ " + name

    def create(self, title, status=None, due=None, note=None):
        """Task nou din telefon (butonul +), direct în baza de date Notion."""
        title = (title or "").strip()
        if not title:
            raise ValueError("Scrie numele task-ului")
        client = self._client()
        src, sch, rules = self._db(client)
        if not sch.get("title"):
            raise NotionError("Baza de date nu are coloană de titlu.")
        text = lambda v: [{"type": "text", "text": {"content": v[:1900]}}]
        props = {sch["title"]: {"title": text(title)}}
        if rules and rules["type"] != "checkbox":
            name = status if status in rules["options"] else rules.get("set_todo")
            if name:
                props[sch["done"]] = {rules["type"]: {"name": name}}
        if due and sch.get("date"):
            if not re.match(r"^\d{4}-\d{2}-\d{2}$", due):
                raise ValueError("dată invalidă")
            props[sch["date"]] = {"date": {"start": due}}
        if note and note.strip() and sch.get("note"):
            props[sch["note"]] = {"rich_text": text(note.strip())}
        parent = {"database_id": src.id} if src.legacy else {"type": "data_source_id", "data_source_id": src.id}
        try:
            client.req("POST", "/pages", {"parent": parent, "properties": props})
        except NotionError as e:
            if e.status == 403:
                raise NotionError("Integrarea Notion nu are voie să adauge task-uri. Pe notion.so/profile/integrations → "
                                  "integrarea ta → Capabilities, bifează Insert content și apasă Save.", 403)
            raise
        try:
            self.fetch()   # ca task-ul nou să apară imediat în listă
        except Exception:
            pass
        return "＋ Adăugat în Notion"

    def details(self, item_id, kind=None):
        """Pop-up-ul cu toate informațiile unui task: proprietăți + conținutul paginii."""
        if not item_id:
            raise ValueError("task inexistent")
        client = self._client()
        if kind == "block":
            blk = client.req("GET", "/blocks/" + item_id)
            body = blk.get("to_do") or {}
            return {"id": item_id, "kind": "block", "title": plain(body.get("rich_text")), "done": bool(body.get("checked")),
                    "props": [], "content": page_content(client, item_id) if blk.get("has_children") else []}
        page = client.req("GET", "/pages/" + item_id)
        props = page.get("properties") or {}
        try:
            src, sch, rules = self._db(client)
        except NotionError:
            src, sch, rules = None, {"title": None, "done": None, "date": None, "note": None}, None
        title_name = sch.get("title") or next((n for n, p in props.items() if p.get("type") == "title"), None)
        # titlurile pentru relații (cel mult 6 cereri)
        rel_titles, budget = {}, 6
        for p in props.values():
            if p.get("type") == "relation":
                for r in p.get("relation") or []:
                    if budget <= 0:
                        break
                    budget -= 1
                    try:
                        rel_titles[r["id"]] = _title_of(client.req("GET", "/pages/" + r["id"])) or None
                    except NotionError:
                        pass
        first = [n for n in (sch.get("done"), sch.get("date"), sch.get("note")) if n and n in props]
        order = first + [n for n in props if n not in first and n != title_name]
        rows = []
        for n in order:
            f = fmt_prop(props[n], rel_titles)
            if f is None:
                continue
            f.update(name=n, type=props[n].get("type"))
            rows.append(f)
        out = {"id": item_id, "kind": "page", "url": page.get("url") or "",
               "title": plain((props.get(title_name) or {}).get("title")) or "(fără titlu)",
               "props": rows, "content": page_content(client, item_id),
               "created": fmt_date({"start": page.get("created_time")}) if page.get("created_time") else "",
               "edited": fmt_date({"start": page.get("last_edited_time")}) if page.get("last_edited_time") else ""}
        if rules and sch.get("done") in props:
            out["done"] = is_done(props[sch["done"]], rules)
            out["status_prop"] = sch["done"]
            if rules["type"] != "checkbox":
                v = props[sch["done"]].get(rules["type"]) or {}
                out["status"] = {"name": v.get("name"), "color": v.get("color") or "default"} if v else None
        return out

    def test(self):
        """Pentru butonul „Verifică” din configurator."""
        self._check_key()
        client = self._client()
        src = self.source(client, force=True)
        data, self._eff = fetch_list(client, src, self.page_cfg())
        with self.lock:
            self.data = (time.time(), data)
            self.error = None
        eff = self._eff
        info = {"kind": "db" if eff.kind == "db" else "page", "title": eff.title or src.title, "url": eff.url,
                "mode": data.get("mode"), "total": data.get("total"), "open": data.get("open"),
                "sample": [it["title"] for s in data.get("sections") or [] for it in s["items"]][:4]}
        if eff.kind == "db":
            info["props"] = {n: p.get("type") for n, p in eff.props.items()}
            info["detected"] = detect(eff.props, self.page_cfg().get("props"))
            if info["detected"]["done"]:
                info["done_value"] = done_rules(eff.props[info["detected"]["done"]]).get("set_done")
        return info
