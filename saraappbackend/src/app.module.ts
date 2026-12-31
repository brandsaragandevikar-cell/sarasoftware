import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { ProductsModule } from './products/products.module';
import { RatesModule } from './rates/rates.module';
import { PricingEngineModule } from './pricing-engine/pricing-engine.module';
import { AuthModule } from './auth/auth.module';
import { ImportsModule } from './imports/imports.module';
import { CategoriesModule } from './categories/categories.module';
import { CollectionsModule } from './collections/collections.module';
import { BranchesModule } from './branches/branches.module';
import { CustomerAuthModule } from './customer-auth/customer-auth.module';
import { StaffModule } from './staff/staff.module';
import { SchemesModule } from './schemes/schemes.module';
import { SchemePaymentsModule } from './scheme-payments/scheme-payments.module';
import { CustomersModule } from './customers/customers.module';
import { InvoicesModule } from './invoices/invoices.module';
import { StockLedgerModule } from './stock-ledger/stock-ledger.module';
import { MastersModule } from './masters/masters.module';
import { PurchaseInwardsModule } from './purchase-inwards/purchase-inwards.module';
import { BarcodeDeptModule } from './barcode-dept/barcode-dept.module';
import { SellingCountersModule } from './selling-counters/selling-counters.module';
import { WhatsAppModule } from './whatsapp/whatsapp.module';
import { PermissionsModule } from './permissions/permissions.module';
import { WebsiteModule } from './website/website.module';
import { SearchModule } from './search/search.module';
import { DashboardModule } from './dashboard/dashboard.module';

@Module({
  imports: [
    PrismaModule,
    PermissionsModule,
    UsersModule,
    ProductsModule,
    RatesModule,
    PricingEngineModule,
    AuthModule,
    CustomerAuthModule,
    StaffModule,
    ImportsModule,
    CategoriesModule,
    CollectionsModule,
    BranchesModule,
    SchemesModule,
    SchemePaymentsModule,
    CustomersModule,
    InvoicesModule,
    StockLedgerModule,
    MastersModule,
    PurchaseInwardsModule,
    BarcodeDeptModule,
    SellingCountersModule,
    WhatsAppModule,
    WebsiteModule,
    SearchModule,
    DashboardModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
