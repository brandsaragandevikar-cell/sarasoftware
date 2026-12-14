import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { RegistrationSource, Role, Status } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import {
  getPhoneLookupVariants,
  INVALID_MOBILE_MESSAGE,
  isValidIndianMobile,
  normalizePhone,
} from '../common/utils/phone.util';
import {
  formatIsoDateOnly,
  resolveCustomerProfileDetails,
} from '../common/utils/tax-id.util';
import { SendOtpDto } from './dto/send-otp.dto';
import { DEMO_OTP, DEMO_OTP_BLOCKED_MESSAGE, isDemoOtpAllowed } from './demo-otp.util';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { SetPinDto } from './dto/set-pin.dto';
import { LoginPinDto } from './dto/login-pin.dto';
import {
  CompleteCustomerRegistrationDto,
  UpdateCustomerProfileDto,
} from './dto/update-profile.dto';

@Injectable()
export class CustomerAuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  private formatCustomerPayload(customer: any) {
    return {
      id: customer.id,
      phone: customer.phone,
      fullName: customer.full_name || 'SARA Royal Patron',
      email: customer.email,
      city: customer.city,
      address: customer.address,
      pincode: customer.pincode,
      dateOfBirth: formatIsoDateOnly(customer.date_of_birth),
      maritalStatus: customer.marital_status ?? null,
      anniversaryDate: formatIsoDateOnly(customer.anniversary_date),
      panNumber: customer.pan_number ?? null,
      hasGst: Boolean(customer.has_gst),
      gstNumber: customer.gst_number ?? null,
      registrationCompleted: Boolean(customer.registration_completed),
      hasPin: Boolean(customer.pin_hash),
      role: Role.CUSTOMER,
      membershipTier: customer.membership_tier,
      registrationSource: customer.registration_source,
      isPhoneVerified: customer.is_phone_verified,
      biometricEnabled: customer.biometric_enabled,
      preferredBranchId: customer.preferred_branch_id,
      createdAt: customer.created_at,
    };
  }

  async sendOtp(dto: SendOtpDto) {
    if (!isValidIndianMobile(dto.phone)) {
      throw new BadRequestException(INVALID_MOBILE_MESSAGE);
    }
    // Testing phase: only QA numbers in DEMO_OTP_PHONES may log in (checked before any record is created)
    if (!isDemoOtpAllowed(dto.phone)) {
      throw new ForbiddenException(DEMO_OTP_BLOCKED_MESSAGE);
    }
    const phone = normalizePhone(dto.phone);
    const variants = getPhoneLookupVariants(dto.phone);

    // Match any legacy phone variant first to prevent duplicate customer rows
    const existing = await this.prisma.customer.findFirst({
      where: { OR: variants.map((p) => ({ phone: p })) },
    });

    const customer = existing
      ? existing
      : await this.prisma.customer.upsert({
          where: { phone },
          update: {},
          create: {
            phone,
            membership_tier: 'SARA Privilege Member',
            registration_source: RegistrationSource.SELF_APP,
          },
        });

    if (customer.status !== Status.ACTIVE) {
      throw new ForbiddenException('Your customer account is currently inactive. Please contact showroom support.');
    }

    // Demo OTP Mode: fixed 123456 (QA numbers only)
    const demoOtp = DEMO_OTP;
    const salt = await bcrypt.genSalt(10);
    const otp_hash = await bcrypt.hash(demoOtp, salt);
    const expires_at = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await this.prisma.customerOtp.create({
      data: {
        customer_id: customer.id,
        otp_hash,
        expires_at,
      },
    });

    const isRegistered = Boolean(customer.pin_hash);

    return {
      success: true,
      message: 'OTP sent successfully',
      phone: customer.phone,
      demoOtp,
      isRegistered,
      hasPin: isRegistered,
      registrationCompleted: Boolean(customer.registration_completed),
    };
  }

  async verifyOtp(dto: VerifyOtpDto) {
    if (!isValidIndianMobile(dto.phone)) {
      throw new BadRequestException(INVALID_MOBILE_MESSAGE);
    }
    if (!isDemoOtpAllowed(dto.phone)) {
      throw new ForbiddenException(DEMO_OTP_BLOCKED_MESSAGE);
    }
    const variants = getPhoneLookupVariants(dto.phone);
    const customer = await this.prisma.customer.findFirst({
      where: { OR: variants.map((p) => ({ phone: p })) },
      include: {
        otps: {
          where: { is_used: false, expires_at: { gt: new Date() } },
          orderBy: { created_at: 'desc' },
          take: 1,
        },
      },
    });

    if (!customer) {
      throw new BadRequestException('Customer with this mobile number does not exist. Please request an OTP first.');
    }

    if (customer.status !== Status.ACTIVE) {
      throw new ForbiddenException('Your customer account is inactive.');
    }

    const enteredOtp = dto.otp.trim();
    let isValid = enteredOtp === DEMO_OTP;

    if (!isValid && customer.otps.length > 0) {
      isValid = await bcrypt.compare(enteredOtp, customer.otps[0].otp_hash);
    }

    if (!isValid) {
      throw new UnauthorizedException('Invalid or expired OTP. Please use 123456 for demo or request a new code.');
    }

    // Mark OTP as used
    if (customer.otps.length > 0) {
      await this.prisma.customerOtp.update({
        where: { id: customer.otps[0].id },
        data: { is_used: true },
      });
    }

    // Mark customer phone as verified
    const verifiedCustomer = await this.prisma.customer.update({
      where: { id: customer.id },
      data: { is_phone_verified: true },
    });

    const hasPin = Boolean(verifiedCustomer.pin_hash);
    const registrationCompleted = Boolean(verifiedCustomer.registration_completed);
    const payload = {
      sub: verifiedCustomer.id,
      phone: verifiedCustomer.phone,
      role: Role.CUSTOMER,
    };
    const access_token = this.jwtService.sign(payload);

    return {
      success: true,
      message: 'OTP verified successfully',
      hasPin,
      registrationCompleted,
      access_token,
      customer: this.formatCustomerPayload(verifiedCustomer),
    };
  }

  /**
   * Saves patron registration details after OTP verification and marks registration complete.
   */
  async completeRegistration(customerId: string, dto: CompleteCustomerRegistrationDto) {
    const existing = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });
    if (!existing) {
      throw new BadRequestException('Customer not found');
    }

    const trimmedName = (dto.full_name ?? '').trim();
    if (trimmedName.length < 2) {
      throw new BadRequestException('Customer name is required (minimum 2 characters)');
    }

    const detailUpdates = resolveCustomerProfileDetails(dto, {
      marital_status: existing.marital_status,
      has_gst: existing.has_gst,
      gst_number: existing.gst_number,
    });

    const updated = await this.prisma.customer.update({
      where: { id: customerId },
      data: {
        full_name: trimmedName,
        ...detailUpdates,
        registration_completed: true,
      },
    });

    return {
      success: true,
      message: 'Registration details saved successfully',
      hasPin: Boolean(updated.pin_hash),
      registrationCompleted: true,
      data: this.formatCustomerPayload(updated),
      customer: this.formatCustomerPayload(updated),
    };
  }

  async setPin(customerId: string, dto: SetPinDto) {
    const customer = await this.prisma.customer.findUnique({ where: { id: customerId } });

    if (!customer) {
      throw new BadRequestException('Customer not found');
    }

    if (dto.phone && normalizePhone(dto.phone) !== normalizePhone(customer.phone)) {
      throw new ForbiddenException('Authenticated mobile number does not match request');
    }

    const salt = await bcrypt.genSalt(10);
    const pin_hash = await bcrypt.hash(dto.pin.trim(), salt);

    const updated = await this.prisma.customer.update({
      where: { id: customer.id },
      data: {
        pin_hash,
        is_phone_verified: true,
        ...(dto.full_name?.trim() && { full_name: dto.full_name.trim() }),
      },
    });

    const payload = {
      sub: updated.id,
      phone: updated.phone,
      role: Role.CUSTOMER,
    };
    const access_token = this.jwtService.sign(payload);

    return {
      success: true,
      message: '4-digit MPIN set successfully',
      hasPin: true,
      registrationCompleted: Boolean(updated.registration_completed),
      access_token,
      customer: this.formatCustomerPayload(updated),
    };
  }

  async loginPin(dto: LoginPinDto) {
    if (!isValidIndianMobile(dto.phone)) {
      throw new BadRequestException(INVALID_MOBILE_MESSAGE);
    }
    const variants = getPhoneLookupVariants(dto.phone);
    const customer = await this.prisma.customer.findFirst({
      where: { OR: variants.map((p) => ({ phone: p })) },
    });

    if (!customer || !customer.pin_hash) {
      throw new UnauthorizedException('Customer not registered or MPIN not set. Please sign in via OTP.');
    }

    if (customer.status !== Status.ACTIVE) {
      throw new ForbiddenException('Your customer account is inactive.');
    }

    const isMatch = await bcrypt.compare(dto.pin.trim(), customer.pin_hash);
    if (!isMatch) {
      throw new UnauthorizedException('Incorrect 4-digit PIN. Please try again.');
    }

    const payload = {
      sub: customer.id,
      phone: customer.phone,
      role: Role.CUSTOMER,
    };
    const access_token = this.jwtService.sign(payload);

    return {
      success: true,
      message: 'Login successful',
      hasPin: true,
      registrationCompleted: Boolean(customer.registration_completed),
      access_token,
      customer: this.formatCustomerPayload(customer),
    };
  }

  async getProfile(customerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer) {
      throw new BadRequestException('Customer not found');
    }
    return this.formatCustomerPayload(customer);
  }

  async updateProfile(customerId: string, dto: UpdateCustomerProfileDto) {
    const existing = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });
    if (!existing) {
      throw new BadRequestException('Customer not found');
    }

    if (dto.preferred_branch_id) {
      const branch = await this.prisma.branch.findUnique({ where: { id: dto.preferred_branch_id } });
      if (!branch || branch.status !== Status.ACTIVE) {
        throw new BadRequestException('Preferred branch is invalid or inactive');
      }
    }

    if (dto.full_name !== undefined && !dto.full_name.trim()) {
      throw new BadRequestException('Customer name cannot be empty');
    }

    const detailUpdates = resolveCustomerProfileDetails(dto, {
      marital_status: existing.marital_status,
      has_gst: existing.has_gst,
      gst_number: existing.gst_number,
    });

    const updated = await this.prisma.customer.update({
      where: { id: customerId },
      data: {
        ...(dto.full_name !== undefined && { full_name: dto.full_name.trim() }),
        ...detailUpdates,
        ...(dto.biometric_enabled !== undefined && { biometric_enabled: dto.biometric_enabled }),
        ...(dto.preferred_branch_id !== undefined && { preferred_branch_id: dto.preferred_branch_id }),
      },
    });

    return {
      success: true,
      message: 'Profile updated successfully',
      data: this.formatCustomerPayload(updated),
    };
  }
}
