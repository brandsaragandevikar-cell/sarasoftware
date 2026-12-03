import { Test, TestingModule } from '@nestjs/testing';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { UnauthorizedException } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';

describe('AuthController', () => {
  let authController: AuthController;
  let authService: AuthService;

  const mockAuthService = {
    validateUser: vi.fn(),
    login: vi.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: mockAuthService,
        },
      ],
    }).compile();

    authController = module.get<AuthController>(AuthController);
    authService = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(authController).toBeDefined();
  });

  it('should have dual routes ["api/auth", "auth"] configured', () => {
    const paths = Reflect.getMetadata(PATH_METADATA, AuthController);
    expect(paths).toEqual(['api/auth', 'auth']);
  });

  it('should successfully return token on valid login', async () => {
    const dummyUser = { id: 'u1', email: 'sales@sara.com', role: 'SALES_EXECUTIVE' };
    mockAuthService.validateUser.mockResolvedValueOnce(dummyUser);
    mockAuthService.login.mockResolvedValueOnce({
      access_token: 'valid-jwt-token',
      user: dummyUser,
    });

    const result = await authController.login({
      email: 'sales@sara.com',
      password: 'admin123',
    });

    expect(result).toEqual({
      access_token: 'valid-jwt-token',
      user: dummyUser,
    });
  });

  it('should throw UnauthorizedException on invalid credentials', async () => {
    mockAuthService.validateUser.mockResolvedValueOnce(null);

    await expect(
      authController.login({
        email: 'sales@sara.com',
        password: 'wrongpassword',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
