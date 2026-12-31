import { generateSecret, generateURI, verifySync } from 'otplib';
import QRCode from 'qrcode';
import { verifyMfaToken, generateTokenPair, newRefreshSession } from '../utils/jwt.util';
import { logger } from '../config/logger';
import { LOCKOUT_DURATION_MINUTES, MAX_LOGIN_ATTEMPTS } from '../config/constants';
import { BadRequestError, ConflictError, UnauthorizedError, NotFoundError } from '../shared/errors';
import { userRepository } from '../repositories';
import { encrypt, decrypt, isEncrypted } from '../utils/crypto.util';
import { AuthResponse, hashToken, storedRefreshToken } from './auth.types';

const EPOCH_TOLERANCE = 30;

/** otplib types the result for HOTP and TOTP together. A valid TOTP result always has a time step. */
const timeStepOf = (result: ReturnType<typeof verifySync>): number =>
  (result as { timeStep: number }).timeStep;

class MfaService {
  async setupMfa(userId: string): Promise<{ qrCodeUrl: string; secret: string }> {
    const user = await userRepository.findById(userId);
    if (!user) throw new NotFoundError('User not found');
    // Replacing the secret here would lock the owner out of their own account
    if (user.mfaEnabled) throw new ConflictError('MFA is already enabled for this account');

    const secret = generateSecret();
    const otpauthUrl = generateURI({
      label: user.email,
      issuer: 'HealthcareApp',
      secret,
    });

    const encryptedSecret = encrypt(secret);
    await userRepository.update(user, { mfaSecret: encryptedSecret });

    const qrCodeUrl = await QRCode.toDataURL(otpauthUrl);
    return { qrCodeUrl, secret };
  }

  async verifySetupMfa(userId: string, token: string): Promise<void> {
    const user = await userRepository.findById(userId, { withSensitive: true });
    if (!user || !user.mfaSecret) throw new BadRequestError('MFA setup not initiated');

    const decryptedSecret = isEncrypted(user.mfaSecret) ? decrypt(user.mfaSecret) : user.mfaSecret;

    const result = verifySync({ token, secret: decryptedSecret, epochTolerance: EPOCH_TOLERANCE });

    // 400 and not 401: the session is fine, only the code is wrong
    if (!result.valid) throw new BadRequestError('Invalid MFA code');

    await userRepository.update(user, { mfaEnabled: true, mfaLastUsedStep: timeStepOf(result) });
    logger.info(`MFA enabled for user: ${user.id}`);
  }

  async verifyMfaLogin(tempToken: string, token: string): Promise<AuthResponse> {
    let decoded;
    try {
      decoded = verifyMfaToken(tempToken);
    } catch {
      throw new UnauthorizedError('Invalid or expired MFA session');
    }

    const user = await userRepository.findById(decoded.userId, { withSensitive: true });
    if (!user || !user.mfaEnabled || !user.mfaSecret) {
      throw new UnauthorizedError('MFA is not enabled for this user');
    }

    if (!user.isActive || user.isLocked()) {
      throw new UnauthorizedError('Too many attempts. Please log in again later.');
    }

    const tempTokenHash = hashToken(tempToken);
    const reserved = await userRepository.reserveMfaAttempt(
      user.id,
      tempTokenHash,
      MAX_LOGIN_ATTEMPTS
    );
    if (!reserved) {
      throw new UnauthorizedError('Invalid or already-used MFA session');
    }

    const decryptedSecret = isEncrypted(user.mfaSecret) ? decrypt(user.mfaSecret) : user.mfaSecret;

    const result = verifySync({
      token,
      secret: decryptedSecret,
      epochTolerance: EPOCH_TOLERANCE,
      // A code works once, although it stays valid for more than a minute
      ...(user.mfaLastUsedStep !== null && { afterTimeStep: user.mfaLastUsedStep }),
    });

    if (!result.valid) {
      const { loginAttempts } = (await userRepository.findById(user.id)) ?? user;
      if (loginAttempts >= MAX_LOGIN_ATTEMPTS) {
        await userRepository.update(user, {
          mfaTempTokenHash: null,
          lockoutUntil: new Date(Date.now() + LOCKOUT_DURATION_MINUTES * 60000),
        });
        logger.warn('Account locked due to failed MFA attempts');
      }
      throw new UnauthorizedError('Invalid MFA code');
    }

    if (!(await userRepository.completeMfaLogin(user.id, tempTokenHash, timeStepOf(result)))) {
      throw new UnauthorizedError('Invalid or already-used MFA session');
    }

    const session = newRefreshSession(decoded.persistent);
    const tokens = generateTokenPair(user.id, user.email, user.role, session);
    await userRepository.update(user, {
      refreshToken: storedRefreshToken(tokens.refreshToken, session.sid),
      lastLoginAt: new Date(),
    });

    logger.info(`User logged in via MFA: ${user.id}`);

    return {
      user: user.toSafeObject(),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      persistent: session.persistent,
    };
  }
}

export const mfaService = new MfaService();
