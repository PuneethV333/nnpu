import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/dummy.ts',
  },
  datasource: {
    // Migrations run over the direct (non-pooled) Neon connection when
    // DIRECT_URL is set; the app runtime still uses DATABASE_URL via PrismaPg.
    url: process.env['DIRECT_URL'] ?? process.env['DATABASE_URL']!,
  },
});
