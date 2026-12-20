import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Status } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';
import {
  getAuthorizedBranchIds,
  isGlobalAdmin,
  isSupervisorRole,
} from '../common/utils/branch-access.util';
import { getCurrentFiscalYearLabel } from '../common/utils/document-series.util';
import {
  CreateDepartmentDto,
  CreatePurityDto,
  CreateSellingCounterDto,
  CreateSupplierDto,
  UpdateDepartmentDto,
  UpdateSellingCounterDto,
  UpdateSupplierDto,
  UpsertBillingConfigDto,
  UpsertDocumentSeriesDto,
} from './dto/masters.dto';

@Injectable()
export class MastersService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly pricingEngine?: PricingEngineService,
  ) {}

  async listDepartments(branchId?: string) {
    const departments = await this.prisma.department.findMany({
      where: branchId ? { branch_id: branchId } : undefined,
      orderBy: [{ branch: { name: 'asc' } }, { name: 'asc' }],
      include: {
        branch: { select: { id: true, code: true, name: true, is_main_hub: true } },
      },
    });
    return { success: true, data: departments };
  }

  async createDepartment(dto: CreateDepartmentDto) {
    const branch = await this.prisma.branch.findUnique({ where: { id: dto.branch_id } });
    if (!branch) throw new NotFoundException('Branch not found');

    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.department.findUnique({
      where: { branch_id_code: { branch_id: dto.branch_id, code } },
    });
    if (existing) {
      throw new BadRequestException(`Department code '${code}' already exists in this branch`);
    }

    const created = await this.prisma.department.create({
      data: {
        branch_id: dto.branch_id,
        code,
        name: dto.name.trim(),
        type: dto.type,
        status: Status.ACTIVE,
      },
      include: { branch: { select: { id: true, code: true, name: true } } },
    });
    return { success: true, data: created };
  }

  async updateDepartment(id: string, dto: UpdateDepartmentDto) {
    const existing = await this.prisma.department.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Department not found');

    const updated = await this.prisma.department.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });
    return { success: true, data: updated };
  }

  async listCounters(actor: { userId: string; role: string }, branchId?: string, activeOnly = false) {
    const authorized =
      isGlobalAdmin(actor.role) || isSupervisorRole(actor.role) || actor.role === 'BARCODE_OPERATOR'
        ? null
        : await getAuthorizedBranchIds(this.prisma, actor);

    const where: any = {};
    if (authorized !== null) {
      where.branch_id = branchId && authorized.includes(branchId) ? branchId : { in: authorized };
    } else if (branchId) {
      where.branch_id = branchId;
    }
    if (activeOnly) {
      where.status = Status.ACTIVE;
    }

    const counters = await this.prisma.sellingCounter.findMany({
      where,
      orderBy: [{ branch: { name: 'asc' } }, { code: 'asc' }],
      include: {
        branch: { select: { id: true, code: true, name: true, city: true, is_main_hub: true } },
        department: { select: { id: true, code: true, name: true } },
      },
    });
    return { success: true, data: counters };
  }

  async createCounter(dto: CreateSellingCounterDto) {
    const branch = await this.prisma.branch.findUnique({ where: { id: dto.branch_id } });
    if (!branch) throw new NotFoundException('Branch not found');

    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.sellingCounter.findUnique({
      where: { branch_id_code: { branch_id: dto.branch_id, code } },
    });
    if (existing) {
      throw new BadRequestException(`Counter code '${code}' already exists in ${branch.name}`);
    }

    const counter = await this.prisma.sellingCounter.create({
      data: {
        branch_id: dto.branch_id,
        department_id: dto.department_id || null,
        code,
        name: dto.name.trim(),
        status: Status.ACTIVE,
      },
      include: { branch: { select: { id: true, code: true, name: true } } },
    });
    return { success: true, data: counter };
  }

  async updateCounter(id: string, dto: UpdateSellingCounterDto) {
    const existing = await this.prisma.sellingCounter.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Selling counter not found');

    const updated = await this.prisma.sellingCounter.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });
    return { success: true, data: updated };
  }

  async listSuppliers(activeOnly = false) {
    const suppliers = await this.prisma.supplier.findMany({
      where: activeOnly ? { status: Status.ACTIVE } : undefined,
      orderBy: { name: 'asc' },
    });
    return { success: true, data: suppliers };
  }

  async createSupplier(dto: CreateSupplierDto) {
    const code = dto.code.trim().toUpperCase();
    const exists = await this.prisma.supplier.findUnique({ where: { code } });
    if (exists) throw new BadRequestException(`Supplier code '${code}' already exists`);

    const created = await this.prisma.supplier.create({
      data: {
        code,
        name: dto.name.trim(),
        contact_person: dto.contact_person?.trim() || null,
        phone: dto.phone?.trim() || null,
        email: dto.email?.trim() || null,
        gstin: dto.gstin?.trim().toUpperCase() || null,
        address: dto.address?.trim() || null,
        city: dto.city?.trim() || null,
        status: Status.ACTIVE,
      },
    });
    return { success: true, data: created };
  }

  async updateSupplier(id: string, dto: UpdateSupplierDto) {
    const existing = await this.prisma.supplier.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Supplier not found');

    const updated = await this.prisma.supplier.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.contact_person !== undefined ? { contact_person: dto.contact_person.trim() || null } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
        ...(dto.email !== undefined ? { email: dto.email.trim() || null } : {}),
        ...(dto.gstin !== undefined ? { gstin: dto.gstin.trim().toUpperCase() || null } : {}),
        ...(dto.address !== undefined ? { address: dto.address.trim() || null } : {}),
        ...(dto.city !== undefined ? { city: dto.city.trim() || null } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });
    return { success: true, data: updated };
  }

  async listPurities() {
    const purities = await this.prisma.purityMaster.findMany({
      orderBy: [{ display_order: 'asc' }, { material: 'asc' }, { purity: 'asc' }],
    });
    return { success: true, data: purities };
  }

  async createPurity(dto: CreatePurityDto) {
    const material = dto.material.trim().toUpperCase();
    const purity = dto.purity.trim().toUpperCase();
    const saved = await this.prisma.purityMaster.upsert({
      where: { material_purity: { material, purity } },
      update: {
        fineness_pct: dto.fineness_pct ?? 91.6,
        display_order: dto.display_order ?? 0,
        status: Status.ACTIVE,
      },
      create: {
        material,
        purity,
        fineness_pct: dto.fineness_pct ?? 91.6,
        display_order: dto.display_order ?? 0,
        status: Status.ACTIVE,
      },
    });
    this.pricingEngine?.invalidateCache();
    return { success: true, data: saved };
  }

  async listDocumentSeries() {
    const list = await this.prisma.documentSeries.findMany({
      orderBy: [{ doc_type: 'asc' }, { fiscal_year: 'desc' }],
      include: { branch: { select: { id: true, code: true, name: true } } },
    });
    return { success: true, data: list };
  }

  async upsertDocumentSeries(dto: UpsertDocumentSeriesDto) {
    const fiscalYear = dto.fiscal_year?.trim() || getCurrentFiscalYearLabel();
    const branchId = dto.branch_id?.trim() || null;

    const existing = await this.prisma.documentSeries.findFirst({
      where: { branch_id: branchId, doc_type: dto.doc_type, fiscal_year: fiscalYear },
    });

    const saved = existing
      ? await this.prisma.documentSeries.update({
          where: { id: existing.id },
          data: {
            prefix: dto.prefix.trim().toUpperCase(),
            ...(dto.next_seq !== undefined ? { next_seq: dto.next_seq } : {}),
            ...(dto.padding !== undefined ? { padding: dto.padding } : {}),
          },
        })
      : await this.prisma.documentSeries.create({
          data: {
            branch_id: branchId,
            doc_type: dto.doc_type,
            prefix: dto.prefix.trim().toUpperCase(),
            fiscal_year: fiscalYear,
            next_seq: dto.next_seq ?? 1,
            padding: dto.padding ?? 5,
          },
        });
    return { success: true, data: saved };
  }

  async getBillingConfigs(branchId?: string) {
    const configs = await this.prisma.billingConfig.findMany({
      where: branchId ? { OR: [{ branch_id: branchId }, { branch_id: null }] } : undefined,
      include: { branch: { select: { id: true, code: true, name: true } } },
      orderBy: { created_at: 'asc' },
    });
    return { success: true, data: configs };
  }

  async upsertBillingConfig(actorUserId: string, dto: UpsertBillingConfigDto) {
    const branchId = dto.branch_id?.trim() || null;
    const existing = await this.prisma.billingConfig.findFirst({
      where: { branch_id: branchId },
    });

    // GST and the default making charge change every price, so they go through Pricing Rules and its approval
    const current = existing ?? (await this.prisma.billingConfig.findFirst({ where: { branch_id: null } }));
    const gst = current?.default_gst_rate ?? 3;
    const making = current?.default_making_charge_pct ?? 12;
    if (
      (dto.default_gst_rate !== undefined && dto.default_gst_rate !== gst) ||
      (dto.default_making_charge_pct !== undefined && dto.default_making_charge_pct !== making)
    ) {
      throw new BadRequestException(
        'To change GST or the making charge, add a rule in CMS > Pricing Rules. A second person must approve it.',
      );
    }

    const saved = existing
      ? await this.prisma.billingConfig.update({
          where: { id: existing.id },
          data: {
            ...(dto.rounding_mode !== undefined ? { rounding_mode: dto.rounding_mode } : {}),
            ...(dto.cashier_max_discount_pct !== undefined
              ? { cashier_max_discount_pct: dto.cashier_max_discount_pct }
              : {}),
            ...(dto.allow_manual_rate_override !== undefined
              ? { allow_manual_rate_override: dto.allow_manual_rate_override }
              : {}),
            ...(dto.require_customer_phone !== undefined
              ? { require_customer_phone: dto.require_customer_phone }
              : {}),
            ...(dto.require_supervisor_for_reversal !== undefined
              ? { require_supervisor_for_reversal: dto.require_supervisor_for_reversal }
              : {}),
            ...(dto.reversal_window_days !== undefined
              ? { reversal_window_days: dto.reversal_window_days }
              : {}),
            ...(dto.whatsapp_enabled !== undefined ? { whatsapp_enabled: dto.whatsapp_enabled } : {}),
            updated_by_id: actorUserId,
          },
        })
      : await this.prisma.billingConfig.create({
          data: {
            branch_id: branchId,
            default_gst_rate: gst,
            rounding_mode: dto.rounding_mode ?? 'NEAREST_RUPEE',
            default_making_charge_pct: making,
            cashier_max_discount_pct: dto.cashier_max_discount_pct ?? 5,
            allow_manual_rate_override: dto.allow_manual_rate_override ?? true,
            require_customer_phone: dto.require_customer_phone ?? true,
            require_supervisor_for_reversal: dto.require_supervisor_for_reversal ?? true,
            reversal_window_days: dto.reversal_window_days ?? 30,
            whatsapp_enabled: dto.whatsapp_enabled ?? true,
            updated_by_id: actorUserId,
          },
        });

    this.pricingEngine?.invalidateCache();
    return { success: true, data: saved };
  }
}
