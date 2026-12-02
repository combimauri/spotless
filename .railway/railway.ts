/**
 * Railway infrastructure for Spotless (Infrastructure as Code).
 *
 *   railway config plan    → preview changes
 *   railway config apply   → apply them (asks for confirmation)
 *
 * One service runs the Docker image (NestJS API + Angular build on the same domain)
 * and one managed PostgreSQL database. Secrets are NOT stored here: they are set in
 * Railway (`railway variables --set ...`) and kept with preserve().
 */
import { defineRailway, github, postgres, preserve, project, service } from 'railway/iac';

export default defineRailway(() => {
  const db = postgres('postgres');

  const app = service('spotless', {
    // Deploys automatically on every push to main.
    source: github('combimauri/spotless', { branch: 'main' }),
    build: { builder: 'DOCKERFILE', dockerfilePath: 'Dockerfile' },
    // Applies pending Prisma migrations before the new version receives traffic.
    preDeploy: 'npx prisma migrate deploy --config prisma.config.ts',
    healthcheck: '/api/health',
    healthcheckTimeout: 120,
    env: {
      NODE_ENV: 'production',
      DATABASE_URL: db.env.DATABASE_URL,
      // Same origin for the web app, the API and share links (/s/:slug).
      WEB_ORIGIN: 'https://${{RAILWAY_PUBLIC_DOMAIN}}',
      PUBLIC_URL: 'https://${{RAILWAY_PUBLIC_DOMAIN}}',
      // Behind Railway's proxy: use X-Forwarded-For for rate limiting.
      TRUST_PROXY: '1',
      // Secrets, set out of band.
      JWT_SECRET: preserve(),
      GOOGLE_CLIENT_ID: preserve(),
      GOOGLE_CLIENT_SECRET: preserve(),
      GOOGLE_CALLBACK_URL: preserve(),
    },
  });

  return project('spotless', { resources: [app, db] });
});
