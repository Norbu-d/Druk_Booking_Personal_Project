import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AccessTokenService } from './access-token.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { LoginAttemptsService } from './login-attempts.service';
import { OneTimeTokenService } from './one-time-token.service';
import { PasswordService } from './password.service';
import { RefreshTokenService } from './refresh-token.service';
import { WebAuthController } from './web-auth.controller';

@Module({
  imports: [JwtModule.register({})], // secrets are passed per call from AccessTokenService
  controllers: [AuthController, WebAuthController],
  providers: [AuthService, AccessTokenService, PasswordService, RefreshTokenService, OneTimeTokenService, LoginAttemptsService],
  exports: [AccessTokenService, PasswordService, RefreshTokenService],
})
export class AuthModule {}
