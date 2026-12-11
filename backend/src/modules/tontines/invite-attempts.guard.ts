import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';

/** Essais de code d'invitation autorisés par compte et par fenêtre. */
export const INVITE_ATTEMPTS_LIMIT = 5;
export const INVITE_ATTEMPTS_WINDOW_MS = 60_000;

/**
 * Limite les essais de code d'invitation (aperçu et demande d'adhésion) par
 * compte, en plus de la limite générale par adresse IP : deviner un code au
 * hasard devient impraticable. Compteur en mémoire, suffisant pour une
 * instance unique ; à déplacer dans un stockage partagé si l'API passe à
 * plusieurs instances.
 */
@Injectable()
export class InviteAttemptsGuard implements CanActivate {
  private readonly attempts = new Map<string, number[]>();

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<{ user?: { userId?: string } }>();
    const key = request.user?.userId;
    if (!key) return true;
    const now = Date.now();
    const recent = (this.attempts.get(key) ?? []).filter(
      (t) => now - t < INVITE_ATTEMPTS_WINDOW_MS,
    );
    if (recent.length >= INVITE_ATTEMPTS_LIMIT) {
      this.attempts.set(key, recent);
      throw new HttpException(
        'Trop d’essais de code. Patientez une minute avant de réessayer.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    recent.push(now);
    this.attempts.set(key, recent);
    // Ménage occasionnel des comptes inactifs.
    if (this.attempts.size > 10_000) {
      for (const [k, v] of this.attempts) {
        if (v.every((t) => now - t >= INVITE_ATTEMPTS_WINDOW_MS))
          this.attempts.delete(k);
      }
    }
    return true;
  }
}
