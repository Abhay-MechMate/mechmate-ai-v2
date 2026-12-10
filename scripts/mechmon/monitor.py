#!/usr/bin/env python3
"""
MechMate health monitor.

Checks three things a plain uptime check misses, every 15 minutes:

  1. The Vercel site answers 200 for the sign-in page.
  2. The Supabase API host still resolves in DNS.
  3. The Supabase storage host is not reporting the project as paused (540) or
     removed (410). Without an API key it answers 400 or 401 when healthy.

Why check 3: on 2026-12-10 the site returned 200 all afternoon while every
login failed, because the free Supabase project had paused and its hostname
stopped resolving. A 200-only monitor reports that outage as healthy.

Alerts go out over ntfy: one push when something fails, at most once an hour
while it stays broken, and one push when it recovers. Once a day it also
reports month-to-date AI spend against the budget.

Drill: `python monitor.py --once` (add --no-alert to test without a push).
"""

import json
import os
import socket
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

SITE = os.environ.get("SITE", "https://mechmate-ai-v2.vercel.app/signin")
SUPABASE_REF = os.environ.get("SUPABASE_REF", "").strip()
SUPABASE_ANON_KEY = os.environ.get("SUPABASE_ANON_KEY", "").strip()
NTFY_URL = os.environ.get("NTFY_URL", "https://ntfy.sh").rstrip("/")
NTFY_TOPIC = os.environ.get("NTFY_TOPIC", "").strip()
MONTHLY_CAP_USD = float(os.environ.get("MONTHLY_CAP_USD", "15") or 15)
CHECK_INTERVAL_SECONDS = int(os.environ.get("CHECK_INTERVAL_SECONDS", "900") or 900)
BUDGET_HOUR_LOCAL = int(os.environ.get("BUDGET_HOUR_LOCAL", "9") or 9)
ALERT_REPEAT_SECONDS = 3600


def http_status(url, timeout=20):
    """HTTP status code, or 0 when the request never completed."""
    try:
        with urllib.request.urlopen(url, timeout=timeout) as response:
            return response.status
    except urllib.error.HTTPError as error:
        return error.code
    except Exception:
        return 0


def checks():
    """Returns a list of (name, ok, detail)."""
    results = []

    site = http_status(SITE)
    results.append(("site", site == 200, f"sign-in page returned {site}"))

    if not SUPABASE_REF:
        results.append(("dns", False, "SUPABASE_REF is not set"))
        results.append(("database", False, "SUPABASE_REF is not set"))
        return results

    try:
        socket.getaddrinfo(f"{SUPABASE_REF}.supabase.co", 443)
        results.append(("dns", True, "database host resolves"))
    except Exception:
        results.append(("dns", False, "database host does not resolve"))

    storage = http_status(f"https://{SUPABASE_REF}.storage.supabase.co/storage/v1/bucket")
    if storage == 540:
        detail = "database project is paused (540)"
    elif storage == 410:
        detail = "database project was removed (410)"
    elif storage == 0:
        detail = "database storage did not answer"
    else:
        detail = f"database storage answered {storage}"
    results.append(("database", storage not in (0, 410, 540), detail))

    return results


def report(results):
    for name, ok, detail in results:
        print(f"{'ok  ' if ok else 'FAIL'} {name}: {detail}", flush=True)


def notify(title, message, priority="default", tags="eyes"):
    """One ntfy push. Never raises, so a notification problem cannot stop checks."""
    if not NTFY_TOPIC:
        print("no NTFY_TOPIC set, skipping push", flush=True)
        return False
    request = urllib.request.Request(
        f"{NTFY_URL}/{NTFY_TOPIC}",
        data=message.encode("utf-8"),
        headers={"Title": title, "Priority": priority, "Tags": tags},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            response.read()
        return True
    except Exception as error:
        print(f"notify failed: {error}", flush=True)
        return False


def month_spend():
    """Month-to-date AI spend in USD, or None when it cannot be read."""
    if not (SUPABASE_REF and SUPABASE_ANON_KEY):
        return None
    since = (datetime.now(timezone.utc) - timedelta(days=30)).strftime("%Y-%m-%dT%H:%M:%SZ")
    payload = json.dumps({"p_since": since}).encode("utf-8")
    request = urllib.request.Request(
        f"https://{SUPABASE_REF}.supabase.co/rest/v1/rpc/ai_month_spend",
        data=payload,
        headers={
            "apikey": SUPABASE_ANON_KEY,
            "Authorization": f"Bearer {SUPABASE_ANON_KEY}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            return float(json.loads(response.read().decode("utf-8")))
    except Exception as error:
        print(f"spend read failed: {error}", flush=True)
        return None


def main():
    once = "--once" in sys.argv
    quiet = "--no-alert" in sys.argv

    if once:
        results = checks()
        report(results)
        healthy = all(ok for _, ok, _ in results)
        if not healthy and not quiet:
            failures = "; ".join(detail for _, ok, detail in results if not ok)
            notify("MechMate monitor: problem", failures, "high", "warning")
        return 0 if healthy else 1

    print(f"monitor starting, every {CHECK_INTERVAL_SECONDS}s", flush=True)
    notify(
        "MechMate monitor started",
        f"Watching {SITE} and the Supabase project, every {CHECK_INTERVAL_SECONDS // 60} minutes.",
        "low",
        "eyes",
    )

    last_alert_at = 0.0
    was_down = False
    last_budget_day = None

    while True:
        results = checks()
        report(results)
        healthy = all(ok for _, ok, _ in results)
        now = time.time()

        if not healthy:
            if now - last_alert_at >= ALERT_REPEAT_SECONDS:
                failures = "; ".join(detail for _, ok, detail in results if not ok)
                notify("MechMate monitor: problem", failures, "high", "warning")
                last_alert_at = now
            was_down = True
        elif was_down:
            notify(
                "MechMate monitor: back up",
                "All checks pass again.",
                "default",
                "white_check_mark",
            )
            was_down = False
            last_alert_at = 0.0

        local = datetime.now().astimezone()
        today = local.strftime("%Y-%m-%d")
        if local.hour == BUDGET_HOUR_LOCAL and last_budget_day != today:
            last_budget_day = today
            spend = month_spend()
            # The spend function is restricted to signed-in users, so with no
            # key configured this stays silent instead of nagging once a day.
            if spend is not None:
                notify(
                    "MechMate AI spend",
                    f"${spend:.2f} of ${MONTHLY_CAP_USD:.0f} used in the last 30 days.",
                    "low",
                    "moneybag",
                )

        time.sleep(CHECK_INTERVAL_SECONDS)


if __name__ == "__main__":
    sys.exit(main())