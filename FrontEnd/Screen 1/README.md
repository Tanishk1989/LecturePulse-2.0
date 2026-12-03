# LecturePulse frontend

See the [repository README](../../README.md) for architecture, setup and deployment.

Run `npm ci`, then `npm run dev`. Verify with `npm run build` and
`node --test scripts/test-*.mjs`. Browser tests: `npx playwright install chromium`,
then `npm run test:e2e`.

`VITE_BACKEND_URL` is public configuration. Provider keys, storage admin keys and
DB passwords belong only on the backend. `npm run lint` currently reports legacy
debt; do not disable rules to hide it.
