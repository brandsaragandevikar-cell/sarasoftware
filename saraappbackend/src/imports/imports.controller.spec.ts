import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ImportsController } from './imports.controller';

describe('ImportsController.exportChosen', () => {
  const service = { exportAll: vi.fn().mockResolvedValue(Buffer.from('xlsx')) };
  const controller = new ImportsController(service as never);
  const response = () => {
    const headers: Record<string, string> = {};
    return { headers, res: { setHeader: (k: string, v: string) => (headers[k] = v), send: vi.fn() } };
  };

  it('downloads the products the table chose', async () => {
    const { headers, res } = response();
    await controller.exportChosen(['p1', 'p2'], res as never);
    expect(service.exportAll).toHaveBeenCalledWith(['p1', 'p2']);
    expect(headers['Content-Disposition']).toMatch(/^attachment; filename="products-\d{4}-\d{2}-\d{2}\.xlsx"$/);
    expect(res.send).toHaveBeenCalledWith(Buffer.from('xlsx'));
  });

  it('refuses a list that is not a list of product ids', async () => {
    for (const ids of [undefined, [], 'p1', [1, 2]]) {
      await expect(controller.exportChosen(ids, response().res as never)).rejects.toBeInstanceOf(BadRequestException);
    }
  });
});
