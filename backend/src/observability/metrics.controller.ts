import { Controller, Get } from '@nestjs/common';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { metricsRegistry, type MetricsSnapshot } from './metrics.registry';

/**
 * Per-instance runtime counters for diagnosing slowness. Deliberately public
 * and liveness-like (no Postgres/Redis dependency) so it can be scraped or
 * curled while the database is degraded; it exposes only aggregate counters,
 * never credentials, URLs, user data or SQL parameters.
 */
@Controller('metrics')
export class MetricsController {
  @Get()
  @SkipThrottle()
  @ApiExcludeEndpoint()
  getMetrics(): MetricsSnapshot {
    return metricsRegistry.snapshot();
  }
}
