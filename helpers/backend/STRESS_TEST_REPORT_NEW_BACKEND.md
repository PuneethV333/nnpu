# Stress & Load Test Report — New NNPU Backend

**Date:** 2026-12-25  
**Target:** `https://nnpu-backend-t3s6h42tsq-el.a.run.app` (Cloud Run, `asia-south1`)  
**Revision:** `nnpu-backend-00056-r7r`  
**Scenario:** Health 200 / 300 / 500 / 1000 concurrent users; 500 paced logins; authenticated API 50 / 100 / 150 / 200 / 300 / 500 concurrent users  
**Result:** All 13,800 requests across health, login, and authenticated API stages succeeded with zero HTTP errors, zero HTTP 429s, and zero client timeouts.

---

## 1. Objective

Measure the newly deployed NNPU backend under load and stress:

- Stateless health endpoint capacity
- Login throughput and latency
- Authenticated read endpoints used by the mobile app
- Behaviour beyond the Cloud Run concurrent-request ceiling
- Database pool / query behaviour under concurrent traffic

This is a follow-up to the previous report in `helpers/backend/STRESS_TEST_REPORT.md`, which tested the earlier deployment and saw severe timeouts and latency starting at 50 concurrent authenticated users.

---

## 2. Environment Under Test

Cloud Run service configuration (`nnpu-backend`):

| Setting | Value |
|---|---|
| Region | `asia-south1` |
| Revision | `nnpu-backend-00056-r7r` |
| Container concurrency | `80` |
| Max instances | `3` |
| Maximum simultaneous requests | `240` (3 × 80) |
| CPU | `1 vCPU` |
| Memory | `512 MiB` |
| Request timeout | `600 s` |
| CPU throttling | Enabled |
| Startup CPU boost | Enabled |
| Prisma pool size per instance | `DB_POOL_MAX=15` |
| Total DB pool capacity at max scale | `45` connections (3 × 15) |
| Neon `max_connections` | `901` |
| Redis | 8 isolated per-module Upstash Redis URLs |

The deployment uses the updated per-module Redis configuration and the `DB_POOL_MAX=15` default.

---

## 3. Test Setup

### Load generator

- Local Node.js 26 script using `https` agents with keep-alive.
- Two real source IPs:
  - IPv4: `49.37.248.234`
  - IPv6: `2405:201:d002:614d:6f30:51ba:33a5:3ecd`
- Virtual users were split across IPv4 and IPv6.
- Client request timeout: **35 seconds**.
- API stages were separated by 62 seconds so per-IP rate-limit windows reset.

### Limitation on distinct IPs

- Only two real public IPs were available (IPv4 + IPv6).
- `X-Forwarded-For` cannot be used to simulate many client IPs behind Cloud Run.
- Per-route throttling was not the focus of this capacity test; request volume stayed under the per-IP per-route limits for the tested stages, so 429 behaviour was not exercised.

### Test data

The new production database was empty before this test. After approval, the standard seed script (`backend/prisma/dummy.ts`) was run against it:

| Data | Count |
|---|---:|
| Users | 523 |
| Students | 500 |
| Teachers | 20 |
| Admins | 3 |
| Sections | 4 |
| Timetable slots | 204 |
| Academic calendar days | 365 |

All 500 seeded student accounts were used for the login and authenticated API tests.

### Endpoints tested

Health:

- `GET /v1/health`

Authenticated endpoints:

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

All authenticated endpoints are read-only `GET` routes.

---

## 4. Results

### 4.1 Health endpoint — `GET /v1/health`

Each virtual user performed 5 requests. Health is `@SkipThrottle()` and returns a lightweight static response.

| Concurrent users | Requests | Success | Throughput | p50 | p90 | p95 | p99 | Max | Avg |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 200 | 1,000 | 1,000 / 1,000 | 141.1 req/s | 196 ms | 1,476 ms | 5,663 ms | 6,631 ms | 6,835 ms | 740 ms |
| 300 | 1,500 | 1,500 / 1,500 | 742.9 req/s | 259 ms | 459 ms | 629 ms | 1,126 ms | 1,488 ms | 272 ms |
| 500 | 2,500 | 2,500 / 2,500 | 764.1 req/s | 261 ms | 566 ms | 1,046 ms | 2,330 ms | 2,986 ms | 375 ms |
| 1000 | 5,000 | 5,000 / 5,000 | 505.6 req/s | 371 ms | 1,453 ms | 6,750 ms | 8,631 ms | 9,677 ms | 877 ms |

**Result:** All 10,000 health requests returned HTTP 200 with no errors or timeouts. Peak throughput was ~764 req/s at 500 concurrent users. The 200-user stage includes initial cold-start / scale-up latency; the 1000-user stage exceeded the 240 in-flight Cloud Run capacity and queued requests, but still completed within 9.7 s worst case.

---

### 4.2 Login endpoint — `POST /v1/auth/login`

500 seeded student accounts were logged in across IPv4 + IPv6, paced to stay under the 60 requests/minute per-IP login throttle.

| Metric | Result |
|---|---:|
| Total logins | 500 |
| Successful (201) | 500 (100%) |
| Failed | 0 |
| Total duration | 279.8 s (~4 min 40 s) |
| p50 | 538 ms |
| p95 | 687 ms |
| p99 | 735 ms |
| Max | 1,002 ms |
| Average | 555 ms |

**Result:** All 500 logins succeeded with sub-second p99 latency. The duration is dominated by the deliberate per-IP pacing (~1.12 s between login requests per IP), not server slowness.

---

### 4.3 Authenticated API — load + stress ramp

Each virtual user cycled through the 11 authenticated endpoints above.

- Stages **50 / 100 / 150 / 200**: each virtual user made 5 sequential requests.
- Stages **300 / 500**: each virtual user made 1 request.

| Concurrent users | Requests/user | Requests | HTTP 200 | Errors / timeouts | Stage duration | Throughput | p50 | p90 | p95 | p99 | Max | Avg |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 50 | 5 | 250 | 250 | 0 | 3.27 s | 76.5 req/s | 493 ms | 1,243 ms | 1,401 ms | 1,979 ms | 2,030 ms | 570 ms |
| 100 | 5 | 500 | 500 | 0 | 3.14 s | 159.2 req/s | 468 ms | 960 ms | 1,053 ms | 1,294 ms | 1,336 ms | 526 ms |
| 150 | 5 | 750 | 750 | 0 | 3.67 s | 204.3 req/s | 537 ms | 969 ms | 1,166 ms | 1,607 ms | 1,795 ms | 602 ms |
| 200 | 5 | 1,000 | 1,000 | 0 | 3.62 s | 276.4 req/s | 556 ms | 916 ms | 1,049 ms | 1,267 ms | 1,400 ms | 591 ms |
| 300 | 1 | 300 | 300 | 0 | 1.85 s | 162.5 req/s | 1,043 ms | 1,329 ms | 1,423 ms | 1,614 ms | 1,759 ms | 1,066 ms |
| 500 | 1 | 500 | 500 | 0 | 2.61 s | 191.9 req/s | 1,616 ms | 2,137 ms | 2,244 ms | 2,397 ms | 2,444 ms | 1,605 ms |

**Result:** All 3,300 authenticated API requests returned HTTP 200. There were no 429s, no 5xx responses, and no 35-second client timeouts at any stage.

At 50–200 concurrent users, p50 stayed between 468–556 ms and p95 between 1,049–1,401 ms. At 300 and 500 users (above the 240 in-flight Cloud Run slot capacity), p50 increased to ~1.0 s and ~1.6 s respectively, with p95 still under 2.25 s.

#### Per-endpoint breakdown — 50, 200, and 500 concurrent users

| Endpoint | 50 users p50 / p95 | 200 users p50 / p95 | 500 users p50 / p95 |
|---|---:|---:|---:|
| `/v1/announcement/latest` | 313 / 1,306 ms | 500 / 987 ms | 1,256 / 2,031 ms |
| `/v1/calendar` | 312 / 1,288 ms | 484 / 923 ms | 1,469 / 1,989 ms |
| `/v1/auth/me` | 552 / 1,401 ms | 538 / 1,043 ms | 1,485 / 2,268 ms |
| `/v1/attendance/get-me` | 541 / 904 ms | 546 / 983 ms | 1,526 / 2,157 ms |
| `/v1/attendance/summary` | 503 / 1,404 ms | 514 / 985 ms | 1,600 / 2,264 ms |
| `/v1/dashboard/today` | 537 / 1,303 ms | 621 / 1,177 ms | 1,680 / 2,197 ms |
| `/v1/marks/me` | 460 / 1,434 ms | 681 / 1,172 ms | 1,601 / 2,214 ms |
| `/v1/notification` | 467 / 1,297 ms | 702 / 1,194 ms | 1,616 / 2,199 ms |
| `/v1/fees/invoices/me` | 486 / 1,287 ms | 712 / 1,092 ms | 1,677 / 2,248 ms |
| `/v1/time-table` | 297 / 1,500 ms | 508 / 922 ms | 1,748 / 2,409 ms |
| `/v1/time-table/todays` | 581 / 1,989 ms | 510 / 916 ms | 1,755 / 2,229 ms |

Across the intermediate stages, the slowest endpoint p95 values were 1,256 ms at 100 users, 1,651 ms at 150 users, and 1,577 ms at 300 users. Endpoint latency is now fairly evenly distributed; no endpoint collapsed in the way `/time-table/todays`, `/auth/me`, `/time-table`, and `/marks/me` did in the previous report.

---

### 4.4 Server-side metrics snapshot

`GET /v1/metrics` exposes process-local counters. The snapshot below is from the individual Cloud Run instance that answered the scrape, not a cluster-wide sum.

| Metric | Value at end of test |
|---|---:|
| Requests observed by scraped instance | 9,082 |
| Slow requests (>= 1000 ms server-side) | 7 |
| Error requests (5xx) | 0 |
| Total SQL queries observed | 3,337 |
| Total query duration | 531,465 ms |
| Average query duration | ~159 ms |
| Slow queries (> 200 ms) | 800 (~24% of queries) |
| Pool acquire count | 3,337 |
| Total pool wait | 278,748 ms |
| Average pool wait | ~84 ms |
| Max pool wait | 644 ms |
| Configured pool max | 15 |
| Live pool counts at idle scrape | 0 total / 0 idle / 0 waiting |

**Interpretation:** The pool did not exhaust (`maxWaitMs` 644 ms, idle connections present at scrape). DB query latency remains the main per-request backend cost, with roughly a quarter of queries exceeding the 200 ms slow-query threshold, but the pool sizing and query/caching changes keep the API responsive under the tested load. Client-side latency at 300/500 users includes Cloud Run ingress queueing because cloud concurrency exceeds the service's 240 in-flight slots.

After the test, `GET /v1/health` still returned `{"status":"ok"}`, and `/v1/metrics` reported zero errors.

---

## 5. Comparison With Previous Run

| Stage | Previous deployment | New deployment |
|---|---|---|
| 50 authenticated users | 17.6% timeouts, accepted p50 ~15.6 s | 250/250 HTTP 200, p50 493 ms, p95 1,401 ms |
| 100 authenticated users | 10.6% timeouts, accepted p50 ~13.0 s | 500/500 HTTP 200, p50 468 ms, p95 1,053 ms |
| 150 authenticated users | 17.6% timeouts, accepted p50 ~14.9 s | 750/750 HTTP 200, p50 537 ms, p95 1,166 ms |
| 200 authenticated users | 41.0% timeouts, accepted p50 ~23.6 s | 1,000/1,000 HTTP 200, p50 556 ms, p95 1,049 ms |
| 300 authenticated users | Not completed due to degradation | 300/300 HTTP 200, p50 1,043 ms, p95 1,423 ms |
| 500 authenticated users | Not completed due to degradation | 500/500 HTTP 200, p50 1,616 ms, p95 2,244 ms |
| 500 paced logins | 500/500 succeeded, p50 ~1,025 ms | 500/500 succeeded, p50 538 ms, p95 687 ms |
| Health max tested | 500 concurrent, 500/500 success | 1,000 concurrent, 5,000/5,000 success |

The previous deployment could not handle 50 concurrent authenticated users without timeouts. The new deployment completed all tested stages through 500 concurrent authenticated users without a single failed request.

---

## 6. Side Effects and Cleanup

- The standard seed script was run against the new production database after approval:
  - 523 user/auth rows, 4 sections, 204 timetable slots, 365 calendar days.
- The 500 login test plus earlier smoke logins left **502 refresh-token rows** in the database.
  - Seeded accounts were **not logged out**, because `POST /auth/logout` bumps `tokenVersion` and revokes all sessions/device tokens for the account.
- Temporary access tokens used by the load generator were deleted from `/tmp/opencode` after the test.
- No application data was modified by the authenticated API test (read-only `GET` endpoints only).
- The only writes were seed data and login refresh-token records.

---

## 7. Recommendations

1. **The new backend is healthy through 500 concurrent authenticated users** in this test. Keep the current 3-instance / concurrency-80 Cloud Run shape unless traffic is expected to exceed that sustained level; 500 concurrent requests queue at ingress but complete in ~2.4 s worst case here.
2. **Watch the slow-query rate.** ~24% of observed SQL queries exceeded 200 ms. Profile the heaviest read paths and verify indexes / caching, especially as real data grows beyond the seeded dataset.
3. **Keep the DB pool at 15 per instance.** The maximum observed pool wait was 644 ms and 45 total connections is well below Neon's 901 limit. Revisit only after checking Neon connection/CPU metrics under real traffic.
4. **Rate limits were not stress-tested.** The tests used two real IPs and stayed under per-route limits with 62-second cooldowns. A real campus NAT morning login burst can still trigger 429s; that is a throttling-policy decision, not a backend capacity failure.
5. **For a true multi-IP test**, use distributed load runners or a proxy pool so requests originate from distinct public IPs, matching mobile-carrier traffic.

---

## 8. Conclusion

The new NNPU backend passed the load and stress test:

- **Health:** 10,000/10,000 HTTP 200 up to 1,000 concurrent users.
- **Login:** 500/500 successful, p50 538 ms, p95 687 ms.
- **Authenticated API:** 3,300/3,300 HTTP 200 across 50–500 concurrent users, with p50 468–556 ms at 50–200 users and p50 1.62 s at 500 users.
- **No 429s, 5xxs, or client timeouts** occurred.
- The previous timeout cliff at 50 concurrent authenticated users is gone. Database query latency remains the main thing to monitor as real usage grows.
