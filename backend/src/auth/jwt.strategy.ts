import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, Optional, UnauthorizedException } from '@nestjs/common';
import { Role, Status } from '@prisma/client';
import { JwtPayload, AuthenticatedUser } from '../common/interfaces/jwt.interface';
import { PrismaService } from '../prisma/prisma.service';
import { getJwtSecret } from '../config/jwt.config';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(@Optional() private readonly prisma?: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    if (!this.prisma) {
      return {
        userId: payload.sub,
        email: payload.email,
        phone: payload.phone,
        role: payload.role,
      };
    }

    if (payload.role === Role.CUSTOMER) {
      const customer = await this.prisma.customer.findUnique({
        where: { id: payload.sub },
        select: { id: true, phone: true, full_name: true, status: true },
      });
      if (!customer || customer.status !== Status.ACTIVE) {
        throw new UnauthorizedException('Customer account is inactive or not found');
      }
      return {
        userId: customer.id,
        phone: customer.phone,
        name: customer.full_name || 'SARA Royal Patron',
        role: Role.CUSTOMER,
      };
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, mobile: true, name: true, role: true, status: true },
    });
    if (!user || user.status !== Status.ACTIVE) {
      throw new UnauthorizedException('Staff account is inactive or not found');
    }
    return {
      userId: user.id,
      email: user.email || undefined,
      phone: user.mobile,
      name: user.name,
      role: user.role,
    };
  }
}
