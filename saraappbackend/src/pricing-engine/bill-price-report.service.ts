import { Injectable } from '@nestjs/common';
import { getAuthorizedBranchIds } from '../common/utils/branch-access.util';
import { PrismaService } from '../prisma/prisma.service';
import type { Actor } from './pricing-rules.service';

/** Compares finished bills with the price the rates and rules gave at that moment. */
@Injectable()
export class BillPriceReportService {
  constructor(private readonly prisma: PrismaService) {}

  async report(actor: Actor, from: Date, to: Date) {
    const branches = await getAuthorizedBranchIds(this.prisma, actor);
    const items = await this.prisma.jewelleryInvoiceItem.findMany({
      where: {
        invoice: { is_finalized: true, finalized_at: { gte: from, lt: to }, ...(branches ? { branch_id: { in: branches } } : {}) },
      },
      include: {
        invoice: { select: { id: true, invoice_number: true, finalized_at: true, branch: { select: { name: true } }, cashier: { select: { name: true } } } },
      },
      orderBy: { created_at: 'desc' },
      take: 5000,
    });
    let withoutDetails = 0;
    const rows = items.flatMap((item) => {
      const s = item.pricing_snapshot as { calculated_total?: number; typed_changes?: string[]; typed_discount?: number; reason?: string | null } | null;
      const problems: string[] = [];
      if (Math.abs(item.metal_value + item.making_charge + item.stone_charge - item.discount_amount + item.gst_amount - item.line_total) >= 0.01) {
        problems.push('The amounts on the bill do not add up to its total.');
      }
      if (!s || s.calculated_total === undefined) {
        withoutDetails++;
        if (problems.length === 0) return [];
      }
      const calculated = s?.calculated_total ?? null;
      const difference = calculated === null ? null : Number((item.line_total - calculated).toFixed(2));
      if (problems.length === 0 && !difference && !s?.typed_changes?.length) return [];
      return [
        {
          invoice_id: item.invoice.id,
          invoice_number: item.invoice.invoice_number,
          finalized_at: item.invoice.finalized_at,
          branch: item.invoice.branch.name,
          cashier: item.invoice.cashier?.name ?? null,
          item_name: item.item_name,
          calculated_total: calculated,
          billed_total: item.line_total,
          difference,
          typed_changes: s?.typed_changes ?? [],
          typed_discount: s?.typed_discount ?? 0,
          reason: s?.reason ?? null,
          problems,
        },
      ];
    });
    return { summary: { items: items.length, different: rows.length, without_details: withoutDetails, limited: items.length === 5000 }, rows };
  }
}
