/**
 * Single source of truth for the JWT signing secret used by staff and customer auth.
 *
 * There is deliberately no hardcoded fallback: a missing secret stops the server at startup
 * instead of silently signing tokens with a value that is published in the repository.
 */
const PLACEHOLDER_PATTERN = /change[-_ ]?me|change[-_ ]?in[-_ ]?prod|super[-_ ]?secret/i;
const MIN_PRODUCTION_LENGTH = 32;
const TEST_ONLY_SECRET = 'test-only-jwt-secret-not-for-real-use';

export function getJwtSecret(env: Record<string, string | undefined> = process.env): string {
  const secret = env.JWT_SECRET?.trim();

  if (!secret) {
    if (env.NODE_ENV === 'test') return TEST_ONLY_SECRET;
    throw new Error(
      'JWT_SECRET is not set. Copy backend/.env.example to backend/.env and set JWT_SECRET to a long random value ' +
        '(for example: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))").',
    );
  }

  if (
    env.NODE_ENV === 'production' &&
    (secret.length < MIN_PRODUCTION_LENGTH || PLACEHOLDER_PATTERN.test(secret))
  ) {
    throw new Error(
      `JWT_SECRET is too weak for production: use a random value of at least ${MIN_PRODUCTION_LENGTH} characters.`,
    );
  }

  return secret;
}
