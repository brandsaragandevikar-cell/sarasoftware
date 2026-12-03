import {
  Controller,
  Post,
  Get,
  Body,
  UnauthorizedException,
  HttpCode,
  HttpStatus,
  UseGuards,
  Request,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { LoginDto } from './dto/login.dto';
import { AuthGuard } from '@nestjs/passport';

@ApiTags('Auth')
@Controller(['api/auth', 'auth'])
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login admin/staff user' })
  @ApiResponse({ status: 200, description: 'Successful login returns JWT access token and branch profile' })
  async login(@Body() loginDto: LoginDto) {
    const user = await this.authService.validateUser(loginDto.email, loginDto.password);
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }
    return this.authService.login(user);
  }

  @Get('me')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated staff user profile & assigned branches' })
  async me(@Request() req: any) {
    if (req.user?.role === 'CUSTOMER') {
      return {
        id: req.user.userId,
        name: req.user.name || 'SARA Royal Patron',
        email: '',
        mobile: req.user.phone || '',
        role: 'CUSTOMER',
        assignedBranches: [],
      };
    }
    return this.authService.getMe(req.user.userId);
  }
}
