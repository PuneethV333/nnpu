# Stress Test Report — NNPU Backend

**Date:** 2026-12-25  
**Target:** `https://nnpu-backend-858721087221.asia-south1.run.app` (Cloud Run, `asia-south1`)  
**Scenario:** 50 / 100 / 150 / 200 / 300 / 500 concurrent users  
**Status:** Completed for health endpoint (200/300/500), login, and authenticated ramp stages (50/100/150/200). Authenticated 300/500 stages stopped due to severe degradation at 200.

---

## 1. Objective

Measure how the production API behaves under concurrent-user load at 200, 300, and 500 users, focusing on:

- Liveness/health endpoint capacity
- Login throughput and latency
- Important authenticated endpoints used by the mobile app
- Rate-limit behavior
- Infrastructure bottlenecks on the current Cloud Run deployment

---

## 2. Environment Under Test

Cloud Run service configuration (`nnpu-backend`):

| Setting | Value |
|---|---|
| Region | `asia-south1` |
| Container concurrency | `80` |
| Max instances | `3` |
| Maximum simultaneous requests | `240` (3 × 80) |
| CPU | `1 vCPU` |
| Memory | `512 MiB` |
| CPU throttling | Disabled |
| Startup CPU boost | Enabled |

---

## 3. Test Setup

### Load generator
- Local Node.js 26 script using `https` agents with keep-alive.
- Two real source IPs:
  - IPv4: `49.37.248.234`
  - IPv6: `2405:201:d002:614d:6f30:51ba:33a5:3ecd`
- Virtual users were split across IPv4 and IPv6.
- Client request timeout: **35 seconds** for API tests.

### Limitation on distinct IPs
- `X-Forwarded-For` was tested with a different IP, but Cloud Run / Express (`trust proxy = 1`) kept the real client IP. Spoofing XFF did **not** create new rate-limit buckets.
- A true 200/300/500-distinct-public-IP test would require distributed load runners or a proxy pool. This test used **2 real IPs**, with multiple seeded accounts.

### Test accounts
- Used the 500 seeded student accounts in the production dataset.
- Login password: deployment default password (seeded test accounts).
- 500/500 accounts authenticated successfully.

### Endpoints tested
Health:
- `GET /v1/health`

Important authenticated endpoints:
- `GET /v1/auth/me`
- `GET /v1/dashboard/today`
- `GET /v1/announcement/latest`
- `GET /v1/attendance/summary?from=2026-12-01&to=2026-12-31`
- `GET /v1/attendance/get-me?from=2026-12-01&to=2026-12-31`
- `GET /v1/time-table/todays`
- `GET /v1/time-table`
- `GET /v1/fees/invoices/me`
- `GET /v1/notification`
- `GET /v1/marks/me`
- `GET /v1/calendar?from=2026-12-01&to=2026-12-31`

---

## 4. Results

### 4.1 Health endpoint — `GET /v1/health`

Each virtual user performed 5 requests. Health is `@SkipThrottle()` and returns a static response.

| Concurrent users | Requests | Success | RPS | p50 | p90 | p95 | p99 | Max |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 200 | 1,000 | 1,000 / 1,000 | 129.9 | 95 ms | 960 ms | 1,537 ms | 6,008 ms | 6,982 ms |
| 300 | 1,500 | 1,500 / 1,500 | 785.3 | 222 ms | 460 ms | 611 ms | 1,350 ms | 1,514 ms |
| 500 | 2,500 | 2,500 / 2,500 | 413.2 | 231 ms | 487 ms | 1,895 ms | 3,056 ms | 5,825 ms |

**Result:** All health requests returned HTTP 200. No 5xx responses, errors, or timeouts.  
The 200-user stage included initial cold-start/scale-up latency (p99 ~6s); the warm 300-user stage was fastest. At 500 concurrent users, requests queued beyond the 240 in-flight capacity but completed successfully with p95 under 2 seconds.

---

### 4.2 Login endpoint — `POST /v1/auth/login`

500 seeded student accounts were logged in across IPv4 + IPv6, paced to respect the 60 requests/minute per-IP login limit.

| Metric | Result |
|---|---:|
| Total logins | 500 |
| Successful (201) | 500 (100%) |
| Failed | 0 |
| p50 | 1,025 ms |
| p95 | 1,112 ms |
| Max | 4,134 ms |
| Total duration | ~4 min 46 s |

**Result:** Login is stable and predictable when traffic is paced within the per-IP limit. A 200/300/500 concurrent login burst from only one or two IPs would primarily hit the 60/min per-IP throttle rather than testing server capacity.

---

### 4.3 Authenticated important endpoints — 50 / 100 / 150 concurrent users (ramp)

Same workload as the 200-user test: each virtual user made 5 sequential requests across the 11 important endpoints, with a 60-second pause between stages to let per-IP rate-limit windows reset. 150 seeded accounts were pre-authenticated for this ramp (150/150 succeeded, p50 login 1.07 s).

| Concurrent users | Requests | HTTP 200 | Timeouts (35s) | Timeout rate | Stage duration | Throughput | Accepted p50 | Accepted p95 | Accepted max |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 50 | 250 | 206 | 44 | **17.6%** | 110.2 s | 2.3 req/s | 15.64 s | 29.77 s | 33.32 s |
| 100 | 500 | 447 | 53 | **10.6%** | 101.6 s | 4.9 req/s | 13.03 s | 28.48 s | 33.12 s |
| 150 | 750 | 618 | 132 | **17.6%** | 114.1 s | 6.6 req/s | 14.94 s | 31.03 s | 35.04 s |

No HTTP 429 or 5xx responses were observed. All non-200 results were 35-second client timeouts.

#### Per-endpoint breakdown (50 / 100 / 150)

| Endpoint | 50 users: 200 / timeout | 100 users: 200 / timeout | 150 users: 200 / timeout |
|---|---:|---:|---:|
| `/calendar` | 20 / 0 | 45 / 0 | 66 / 0 |
| `/dashboard/today` | 22 / 0 | 46 / 0 | 67 / 0 |
| `/notification` | 22 / 0 | 45 / 0 | 68 / 0 |
| `/attendance/summary` | 24 / 0 | 46 / 0 | 69 / 0 |
| `/attendance/get-me` | 25 / 0 | 46 / 0 | 70 / 0 |
| `/announcement/latest` | 23 / 0 | 46 / 0 | 68 / 0 |
| `/fees/invoices/me` | 23 / 0 | 45 / 0 | 69 / 0 |
| `/marks/me` | 21 / 0 | 39 / 6 | 50 / 17 |
| `/auth/me` | 21 / 0 | 39 / 7 | 41 / 25 |
| `/time-table` | 5 / 19 | 29 / 16 | 39 / 31 |
| `/time-table/todays` | 0 / 25 | 21 / 24 | 11 / 59 |

**Result:** Degradation is already present at **50 concurrent users**, with 17.6% timeouts and ~15 s median latency on successful requests. Latency stays roughly flat (~13–16 s p50) across 50–150 concurrent users because the bottlenecks are saturated even at the lowest test level; the non-monotonic timeout rate is caused by varying endpoint mix per stage and request timing, not by an actual improvement at 100 users.

The time-table endpoints are consistently the worst offenders, followed by `/auth/me` and `/marks/me` as concurrency rises.

---

### 4.4 Authenticated important endpoints — 200 concurrent users

200 virtual users each performed 5 sequential requests, cycling across the 11 endpoints above.

| Metric | Result |
|---|---:|
| Total requests | 1,000 |
| HTTP 200 | 590 |
| Client timeout (35s) | **410 (41.0%)** |
| HTTP 429 | 0 |
| HTTP 5xx | 0 |
| Stage duration | 157.5 s |
| Throughput | 6.3 req/s |
| All-request p50 | 29.35 s |
| Accepted-request p50 | 23.56 s |
| Accepted-request p95 | 32.89 s |
| Accepted-request p99 | 34.25 s |
| Accepted-request max | 35.34 s |

**Result:** 200 concurrent authenticated users caused severe degradation. Almost half of requests timed out at 35 seconds, and successful requests still took ~22 seconds on average.

#### Per-endpoint breakdown (200 concurrent users)

| Endpoint | HTTP 200 | Timeouts |
|---|---:|---:|
| `/calendar` | 90 | 0 |
| `/dashboard/today` | 90 | 2 |
| `/notification` | 86 | 4 |
| `/attendance/summary` | 84 | 8 |
| `/attendance/get-me` | 78 | 14 |
| `/announcement/latest` | 76 | 16 |
| `/fees/invoices/me` | 47 | 43 |
| `/marks/me` | 30 | 60 |
| `/auth/me` | 2 | 89 |
| `/time-table` | 7 | 83 |
| `/time-table/todays` | 0 | 91 |

Heavy endpoints (`/time-table/todays`, `/auth/me`, `/time-table`, `/marks/me`) collapsed first, while cached/light endpoints (`/calendar`, `/dashboard/today`, `/notification`) remained mostly responsive.

### 4.5 Authenticated 300 and 500 concurrent users

**Not executed.** The 200-user stage already produced 41% timeouts and 23+ second successful-request latency. Continuing to 300/500 would likely have degraded the live production service further. The server was verified healthy after stopping, with `/v1/health` returning 200 in ~0.11 s.

---

## 5. Key Findings

1. **Stateless capacity is adequate for 500 concurrent health calls.**
   - All 2,500 requests passed with no errors.
   - Queueing appeared beyond 240 in-flight requests, but latency stayed within acceptable bounds for a lightweight probe.

2. **Login is stable when paced.**
   - 500 sequential/paced logins succeeded with ~1.03 s median latency.
   - The per-IP rate limit of 60/min means a whole campus on one NAT will start seeing 429s in a morning login burst. This was already noted in the route comments, but remains a real-world constraint.

3. **Authenticated API capacity is well below even 50 concurrent users.**
   - At 50 concurrent users: 17.6% timeouts, ~15.6 s accepted-request p50.
   - At 100–200 concurrent users: 10.6%–41% timeouts, ~13–24 s accepted-request p50.
   - For comparison, `/v1/health` at 500 concurrent users had 0 failures and p95 ~1.9 s. The bottleneck is the authenticated DB-backed request path, not network ingress or stateless Cloud Run compute.
   - This points to backend/database/resource saturation, not network or Cloud Run ingress.

4. **Likely bottlenecks to investigate:**
   - Cloud Run instances at 1 vCPU / 512 MiB running Node + Prisma.
   - Max scale of 3 instances (240 in-flight slots) — but the failures happen at 200, below that ceiling.
   - Postgres/Neon query latency and Prisma connection-pool contention under concurrent heavy endpoints.
   - Expensive per-request queries in `/time-table`, `/time-table/todays`, `/auth/me`, and `/marks/me`.
   - Insufficient caching on heavy endpoints, or cache invalidation causing repeated DB work.

5. **Rate-limit observation:**
   - Nest Throttler keys are **per route + per IP** in this setup (handler name is included in the key).
   - The 200-user API test did not hit 429s because each of the 11 endpoints stayed under its per-route limit per IP.
   - If the 500-user stage had run, individual routes would have crossed the 60/min limit and started returning 429s in addition to latency/timeouts.

6. **IP-based testing limitation:**
   - Only 2 real public IPs were available (IPv4 + IPv6).
   - `X-Forwarded-For` is not usable to simulate many client IPs behind Cloud Run.

---

## 6. Side Effects and Cleanup

- 500 login refresh-token rows were created on seeded student accounts.
  - Accounts were **not logged out**, because `POST /auth/logout` bumps `tokenVersion` and revokes all sessions/device tokens for the account.
- Temporary access tokens used by the load generator were deleted after the test.
- No application data was modified by the authenticated endpoint test (read-only `GET` endpoints only).
- No database writes occurred other than the login/session records.

---

## 7. Recommendations

### Immediate / short-term
1. **Profile the slow endpoints** (`/time-table/todays`, `/auth/me`, `/time-table`, `/marks/me`) with query timing and Postgres `EXPLAIN ANALYZE`; check missing indexes and N+1 queries.
2. **Check Postgres connection limits and Prisma pool sizing** on Cloud Run — 3 instances × concurrency 80 can overwhelm a small database connection pool.
3. **Increase Cloud Run resources / scaling** cautiously:
   - Consider 2 vCPU / 1 GiB for API instances.
   - Raise `maxScale` from 3 only after database capacity is verified.
   - Set a minimum instance count if cold-start latency matters.
4. **Add/verify caching** for heavy read paths, ensuring every writer invalidates the relevant keys.

### Before relying on the app for a 500-student morning peak
5. **Treat 50 concurrent authenticated users as the current failed ceiling until proven otherwise.** A lower ramp (5 / 10 / 20 / 30) is needed to find the actual healthy operating point; 50/100/150 all showed ~13–15 s median latency and timeouts.
6. Monitor during the next ramp:
   - Cloud Run CPU/memory and instance count
   - Request latency p95/p99
   - Postgres active connections, CPU, slow queries
   - 4xx/5xx rates
7. Revisit per-IP throttling for shared school networks (e.g. login limits already include per-auth-id+IP lockout; consider whether 60/min per IP is right for a campus NAT).

### If a true multi-IP test is required
8. Use distributed load runners or a proxy pool so 200/300/500 users originate from distinct public IPs, matching mobile-carrier traffic rather than a single test host.

---

## 8. Conclusion

- **Health endpoint:** Passed 200/300/500-user concurrency tests successfully.
- **Login:** Stable at 500 paced logins, ~1.03 s median.
- **Authenticated important endpoints:**
  - 50 users: 17.6% timeouts, ~15.6 s accepted p50
  - 100 users: 10.6% timeouts, ~13.0 s accepted p50
  - 150 users: 17.6% timeouts, ~14.9 s accepted p50
  - 200 users: 41.0% timeouts, ~23.6 s accepted p50
- Degradation is already severe at **50 concurrent authenticated users**; the current safe authenticated concurrency ceiling is therefore **below 50 users** and must be measured with a lower ramp.
- Production remained reachable after the tests and recovered to ~0.11 s health latency.
- **Primary risk:** database/API query saturation under concurrent authenticated traffic, not stateless Cloud Run ingress capacity.

Before a real 500-user event, the authenticated read path should be optimized and a safe concurrency ceiling measured with a gradual ramp.
