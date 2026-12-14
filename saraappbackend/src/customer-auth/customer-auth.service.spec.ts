import { Test, TestingModule } from '@nestjs/testing';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { CustomerAuthService } from './customer-auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { MaritalStatus, RegistrationSource, Status } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import {
  CompleteCustomerRegistrationDto,
  UpdateCustomerProfileDto,
} from './dto/update-profile.dto';

describe('CustomerAuthService', () => {
  let service: CustomerAuthService;
  let prisma: any;

  beforeEach(async () => {
    const prismaMock = {
      customer: {
        upsert: vi.fn(),
        findFirst: vi.fn().mockResolvedValue(null),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      customerOtp: {
        create: vi.fn(),
        update: vi.fn(),
      },
    };

    const jwtMock = {
      sign: vi.fn().mockReturnValue('mock-jwt-token'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CustomerAuthService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: JwtService, useValue: jwtMock },
      ],
    }).compile();

    service = module.get<CustomerAuthService>(CustomerAuthService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('reports hasPin=false for a store-created customer signing into Mobile App for the first time', async () => {
    prisma.customer.upsert.mockResolvedValue({
      id: 'cust-store-1',
      phone: '+919898045120',
      full_name: 'Ramesh Patel',
      pin_hash: null,
      registration_source: RegistrationSource.STAFF_ASSISTED,
      status: Status.ACTIVE,
    });
    prisma.customerOtp.create.mockResolvedValue({});

    const res = await service.sendOtp({ phone: '9898045120' });
    expect(res.success).toBe(true);
    expect(res.isRegistered).toBe(false);
    expect(res.hasPin).toBe(false);
  });

  it('rejects setPin when authenticated customer phone does not match request phone', async () => {
    prisma.customer.findUnique.mockResolvedValue({
      id: 'cust-1',
      phone: '+919898045120',
      status: Status.ACTIVE,
    });

    await expect(
      service.setPin('cust-1', { phone: '9999999999', pin: '1234' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('logs in customer with valid MPIN and rejects wrong MPIN', async () => {
    const hash = await bcrypt.hash('4321', 10);
    prisma.customer.findFirst.mockResolvedValue({
      id: 'cust-1',
      phone: '+919898045120',
      full_name: 'Ramesh Patel',
      pin_hash: hash,
      status: Status.ACTIVE,
      membership_tier: 'SARA Privilege Gold',
      registration_source: RegistrationSource.SELF_APP,
      is_phone_verified: true,
      biometric_enabled: false,
      created_at: new Date(),
    });

    const ok = await service.loginPin({ phone: '9898045120', pin: '4321' });
    expect(ok.success).toBe(true);
    expect(ok.hasPin).toBe(true);
    expect(ok.customer.hasPin).toBe(true);
    expect(ok.access_token).toBe('mock-jwt-token');

    await expect(
      service.loginPin({ phone: '9898045120', pin: '0000' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('returns registrationCompleted=false on OTP verification for a new customer and saves complete registration details', async () => {
    prisma.customer.findFirst.mockResolvedValue({
      id: 'cust-new-1',
      phone: '+919898045121',
      full_name: null,
      pin_hash: null,
      registration_completed: false,
      registration_source: RegistrationSource.SELF_APP,
      status: Status.ACTIVE,
      otps: [],
    });
    prisma.customer.update.mockResolvedValue({
      id: 'cust-new-1',
      phone: '+919898045121',
      full_name: null,
      email: null,
      city: null,
      address: null,
      pincode: null,
      date_of_birth: null,
      marital_status: null,
      anniversary_date: null,
      pan_number: null,
      has_gst: false,
      gst_number: null,
      registration_completed: false,
      pin_hash: null,
      registration_source: RegistrationSource.SELF_APP,
      membership_tier: 'SARA Privilege Member',
      is_phone_verified: true,
      biometric_enabled: false,
      preferred_branch_id: null,
      created_at: new Date('2026-12-02T00:00:00Z'),
    });

    const otpRes = await service.verifyOtp({ phone: '9898045121', otp: '123456' });
    expect(otpRes.hasPin).toBe(false);
    expect(otpRes.registrationCompleted).toBe(false);

    prisma.customer.findUnique.mockResolvedValue({
      id: 'cust-new-1',
      phone: '+919898045121',
      marital_status: null,
      has_gst: false,
      gst_number: null,
    });
    prisma.customer.update.mockResolvedValue({
      id: 'cust-new-1',
      phone: '+919898045121',
      full_name: 'Aarav Desai',
      email: 'aarav@example.com',
      address: 'Alkapuri, Vadodara',
      city: null,
      pincode: null,
      date_of_birth: new Date('1992-08-14T00:00:00Z'),
      marital_status: MaritalStatus.MARRIED,
      anniversary_date: new Date('2020-11-28T00:00:00Z'),
      pan_number: 'ABCDE1234F',
      has_gst: true,
      gst_number: '24ABCDE1234F1Z5',
      registration_completed: true,
      pin_hash: null,
      registration_source: RegistrationSource.SELF_APP,
      membership_tier: 'SARA Privilege Member',
      is_phone_verified: true,
      biometric_enabled: false,
      preferred_branch_id: null,
      created_at: new Date('2026-12-02T00:00:00Z'),
    });

    const regRes = await service.completeRegistration('cust-new-1', {
      full_name: 'Aarav Desai',
      address: 'Alkapuri, Vadodara',
      email: 'AARAV@EXAMPLE.COM',
      date_of_birth: '1992-08-14',
      marital_status: MaritalStatus.MARRIED,
      anniversary_date: '2020-11-28',
      pan_number: 'abcde1234f',
      has_gst: true,
      gst_number: '24abcde1234f1z5',
    });

    expect(regRes.registrationCompleted).toBe(true);
    expect(regRes.customer.fullName).toBe('Aarav Desai');
    expect(regRes.customer.dateOfBirth).toBe('1992-08-14');
    expect(regRes.customer.maritalStatus).toBe(MaritalStatus.MARRIED);
    expect(regRes.customer.anniversaryDate).toBe('2020-11-28');
    expect(regRes.customer.panNumber).toBe('ABCDE1234F');
    expect(regRes.customer.hasGst).toBe(true);
    expect(regRes.customer.gstNumber).toBe('24ABCDE1234F1Z5');
  });

  it('rejects registration when customer name is blank or GST enabled without GSTIN', async () => {
    prisma.customer.findUnique.mockResolvedValue({
      id: 'cust-new-1',
      phone: '+919898045121',
      marital_status: null,
      has_gst: false,
      gst_number: null,
    });

    await expect(
      service.completeRegistration('cust-new-1', { full_name: '   ' }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.completeRegistration('cust-new-1', {
        full_name: 'Aarav Desai',
        has_gst: true,
        gst_number: '',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('validates registration and profile DTOs through strict Nest ValidationPipe', async () => {
    const pipe = new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    });

    const regDto = await pipe.transform(
      {
        full_name: '  Aarav Desai  ',
        address: '',
        email: '',
        pan_number: 'abcde1234f',
        has_gst: false,
        gst_number: '',
      },
      { type: 'body', metatype: CompleteCustomerRegistrationDto },
    );

    expect(regDto.full_name).toBe('Aarav Desai');
    expect(regDto.pan_number).toBe('ABCDE1234F');

    const profileDto = await pipe.transform(
      {
        full_name: 'Aarav Desai',
        date_of_birth: '1992-08-14',
        marital_status: MaritalStatus.MARRIED,
        anniversary_date: '2020-11-28',
        has_gst: true,
        gst_number: '24abcde1234f1z5',
      },
      { type: 'body', metatype: UpdateCustomerProfileDto },
    );

    expect(profileDto.gst_number).toBe('24ABCDE1234F1Z5');
    expect(profileDto.marital_status).toBe(MaritalStatus.MARRIED);

    await expect(
      pipe.transform(
        {
          full_name: 'Aarav Desai',
          pan_number: 'BADPAN',
        },
        { type: 'body', metatype: CompleteCustomerRegistrationDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
