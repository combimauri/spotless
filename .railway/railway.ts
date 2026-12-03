/**
 * Railway infrastructure for Spotless (Infrastructure as Code).
 *
 *   railway config plan    → preview changes
 *   railway config apply   → apply them (asks for confirmation)
 *
 * One service runs the Docker image (NestJS API + Angular build on the same domain)
 * and one managed PostgreSQL database. No secrets are needed: visitors are identified
 * by an anonymous device cookie, not by login.
 */
import { defineRailway, github, postgres, project, service } from 'railway/iac';

export default defineRailway(() => {
  const db = postgres('postgres');

  const app = service('spotless', {
    // Deploys automatically on every push to main.
    source: github('combimauri/spotless', { branch: 'main' }),
    build: { builder: 'DOCKERFILE', dockerfilePath: 'Dockerfile' },
    // Applies pending Prisma migrations before the new version receives traffic.
    preDeploy: 'npx prisma migrate deploy --config prisma.config.ts',
    healthcheck: '/api/health',
    // Custom domain: created with `railway domain` (IaC can't register it), declared here to keep it.
    domains: ['spotless.combinatoria.club'],
    healthcheckTimeout: 120,
    env: {
      NODE_ENV: 'production',
      DATABASE_URL: db.env.DATABASE_URL,
      // Same origin for the web app, the API and share links (/s/:slug).
      WEB_ORIGIN: 'https://spotless.combinatoria.club',
      PUBLIC_URL: 'https://spotless.combinatoria.club',
      // Any other host (e.g. *.up.railway.app) is permanently redirected here.
      CANONICAL_ORIGIN: 'https://spotless.combinatoria.club',
      // Behind Railway's proxy: use X-Forwarded-For for rate limiting.
      TRUST_PROXY: '1',
    },
  });

  return project('spotless', { resources: [app, db] });
});
