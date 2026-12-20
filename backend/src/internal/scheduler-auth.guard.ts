import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client, type TokenPayload } from 'google-auth-library';
import type { Request } from 'express';
import { LoggerService } from '@/logger/logger.service';

/**
 * Authenticates Cloud Scheduler calls with the Google-signed OIDC token that
 * Scheduler attaches when a job is configured with `--oidc-service-account-email`.
 *
 * Verification is fail-closed: if either config value is missing the guard
 * rejects rather than skipping the check, so a misconfigured deploy cannot
 * leave the internal cron endpoints unauthenticated.
 */
@Injectable()
export class SchedulerAuthGuard implements CanActivate {
  private readonly oauthClient = new OAuth2Client();

  constructor(
    private readonly config: ConfigService,
    private readonly logger: LoggerService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const audience = this.config.get<string>('CRON_AUDIENCE')?.trim();
    const schedulerEmail = this.config
      .get<string>('SCHEDULER_SA_EMAIL')
      ?.trim();

    if (!audience || !schedulerEmail) {
      this.logger.error(
        '[scheduler-auth] CRON_AUDIENCE and SCHEDULER_SA_EMAIL must both be configured; rejecting request',
      );
      throw new ServiceUnavailableException(
        'Scheduler authentication is not configured',
      );
    }

    const req = context.switchToHttp().getRequest<Request>();
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing scheduler bearer token');
    }

    const idToken = authHeader.slice('Bearer '.length).trim();
    if (!idToken) {
      throw new UnauthorizedException('Missing scheduler bearer token');
    }

    let payload: TokenPayload | undefined;
    try {
      const ticket = await this.oauthClient.verifyIdToken({
        idToken,
        audience,
      });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException('Invalid scheduler token');
    }

    if (!payload) {
      throw new UnauthorizedException('Invalid scheduler token');
    }

    if (payload.email_verified !== true || payload.email !== schedulerEmail) {
      throw new ForbiddenException('Scheduler identity is not allowed');
    }

    return true;
  }
}
