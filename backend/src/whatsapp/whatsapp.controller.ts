import { Body, Controller, Headers, HttpCode, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { WhatsAppService } from './whatsapp.service';

@ApiTags('WhatsApp Integration (SaraCRM)')
@Controller('api/whatsapp')
export class WhatsAppController {
  constructor(private readonly whatsappService: WhatsAppService) {}

  @Post('webhooks/saracrm')
  @HttpCode(200)
  @ApiOperation({ summary: 'Receive signed message.status_updated webhooks from SaraCRM' })
  handleSaraCrmWebhook(
    @Headers('x-wacrm-signature') signature: string | undefined,
    @Req() req: any,
    @Body() body: any,
  ) {
    const rawBody = req?.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(body ?? {});
    return this.whatsappService.handleSaraCrmWebhook(signature, rawBody, body);
  }
}
