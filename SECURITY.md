# Security policy

ClashGear Motion runs model-written code in a headless browser, so security reports are welcome.

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Use GitHub's private reporting instead:
**Security → Report a vulnerability** on this repository.

Include what you found, how to reproduce it, and the impact you expect. You will get an answer within 7 days.
Fixes are released as soon as they are ready, and reporters are credited unless they ask not to be.

## In scope

- `backend/` (routes, auth stand-ins, the film pipeline and its prompts)
- `renderer/` (headless-Chrome render service and the FILM runtime: code written by the model runs here)
- `frontend/`

## Out of scope

- Vulnerabilities in the third-party services Scan queries (report those to the vendor)
- Denial of service through volume alone
