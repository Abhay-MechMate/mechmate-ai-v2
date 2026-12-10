# MechMate monitor (mechmon)

A small always-on service that watches the live MechMate site and its database,
and pushes a notification through ntfy when something breaks.

## Why it exists

On 2026-12-10 the site returned HTTP 200 for hours while every sign-in failed.
The free Supabase project had paused after a week of no traffic, so its hostname
stopped resolving. Any "is the page up" checker would have called that healthy.

So this monitor tests three things:

| Check | Passes when |
|---|---|
| Site | `https://mechmate-ai-v2.vercel.app/signin` returns 200 |
| DNS | `<ref>.supabase.co` resolves |
| Database | the storage host does not answer 540 (paused) or 410 (removed) |

## Behaviour

- Runs every 15 minutes.
- One ntfy push when a check fails, then at most one more per hour while it stays broken.
- One push when it recovers.
- A daily AI-spend push at 9 AM Eastern, once an optional Supabase key is configured
  (see "Budget line" below).

## Where it runs

A docker container on the existing docker VM (Proxmox VM 101), in
`/containers/mechmon`, started with `docker compose up -d`. It is its own service
with its own restart policy, so it survives reboots and container updates of the
other stacks.

Caveat worth knowing: if the whole docker VM is down, the monitor is down with it
and stays silent. It watches an external service, so this only matters for
"the homelab is off", not "MechMate is broken".

## Deploying or updating

From the docker VM:

```bash
cd /containers/mechmon
docker compose up -d
docker logs --tail 20 mechmon
```

The CodeP copy of these files lives in this repo folder. Edit here, copy to the
VM, then restart the container.

## Drills

```bash
# normal single pass, sends a push only if a check fails
docker exec mechmon python /monitor.py --once

# deliberate failure, proves the ntfy path works end to end
docker exec -e SITE=https://example.invalid mechmon python /monitor.py --once

# quiet pass, no push
docker exec mechmon python /monitor.py --once --no-alert
```

## Budget line

`ai_month_spend()` in the database is granted to signed-in users only, so the
monitor cannot read it with the public key. The budget push therefore stays
silent until a deliberate decision is made about exposing that aggregate. Until
then the in-app budget guard refuses diagnoses at the cap, and the OpenRouter
account page is the place to watch actual spend.

## Files

- `monitor.py`: the checks, the alerting, and the loop
- `docker-compose.yml`: the container definition
- `.env`: the ntfy topic (kept out of git)