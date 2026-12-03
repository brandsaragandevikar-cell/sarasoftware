import { Controller, Post, Get, Patch, Body, HttpCode, HttpStatus, UseGuards, Req } from '@nestjs/common';
import { CustomerAuthService } from './customer-auth.service';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { SendOtpDto } from './dto/send-otp.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { SetPinDto } from './dto/set-pin.dto';
import { LoginPinDto } from './dto/login-pin.dto';
import {
  CompleteCustomerRegistrationDto,
  UpdateCustomerProfileDto,
} from './dto/update-profile.dto';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';

@ApiTags('Customer Auth')
@Controller('api/customer/auth')
export class CustomerAuthController {
  constructor(private readonly customerAuthService: CustomerAuthService) {}

  @Post('send-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send 6-digit OTP to customer mobile number' })
  @ApiResponse({ status: 200, description: 'OTP sent (Demo OTP 123456)' })
  sendOtp(@Body() dto: SendOtpDto) {
    return this.customerAuthService.sendOtp(dto);
  }

  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify 6-digit OTP and return JWT token' })
  @ApiResponse({ status: 200, description: 'OTP verified' })
  verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.customerAuthService.verifyOtp(dto);
  }

  @Post('register')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.CUSTOMER)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Complete patron registration details after OTP verification' })
  @ApiResponse({ status: 200, description: 'Customer registration completed' })
  completeRegistration(@Req() req: any, @Body() dto: CompleteCustomerRegistrationDto) {
    return this.customerAuthService.completeRegistration(req.user.userId, dto);
  }

  @Post('set-pin')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.CUSTOMER)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set or update 4-digit MPIN for authenticated OTP-verified customer' })
  @ApiResponse({ status: 200, description: 'MPIN set successfully' })
  setPin(@Req() req: any, @Body() dto: SetPinDto) {
    return this.customerAuthService.setPin(req.user.userId, dto);
  }

  @Post('login-pin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login customer using 4-digit MPIN' })
  @ApiResponse({ status: 200, description: 'MPIN login successful' })
  loginPin(@Body() dto: LoginPinDto) {
    return this.customerAuthService.loginPin(dto);
  }

  @Get('me')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current customer profile' })
  getProfile(@Req() req: any) {
    return this.customerAuthService.getProfile(req.user.userId);
  }

  @Patch('me')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update current customer profile details' })
  updateProfile(@Req() req: any, @Body() dto: UpdateCustomerProfileDto) {
    return this.customerAuthService.updateProfile(req.user.userId, dto);
  }
}
