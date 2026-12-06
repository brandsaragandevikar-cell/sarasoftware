/**
 * Permanently remove unwanted products (by SKU) from the database.
 *
 *   node scripts/dev/remove-products-by-sku.js SKU1 SKU2 ...            -> DRY RUN: shows what it would do
 *   node scripts/dev/remove-products-by-sku.js SKU1 SKU2 ... --confirm  -> applies it
 *
 * A product that was never used on a bill, purchase or barcode piece is deleted with its images,
 * components, branch stock and recommendations. A product that WAS used is hidden instead
 * (status INACTIVE + is_deleted) so bills and stock history stay intact; it never displays again.
 *
 * Uses DATABASE_URL (from the terminal, or saraappbackend/.env).
 */
const { PrismaClient } = require('@prisma/client');

// SKUs come from the command line, so they are never stored in the project
const SKUS = process.argv.slice(2).filter((a) => !a.startsWith('--')).map((a) => a.trim().toUpperCase());

const confirm = process.argv.includes('--confirm');

function dbLabel() {
  const m = (process.env.DATABASE_URL || '').match(/@([^/:?]+)/);
  return m ? m[1] : '(DATABASE_URL from .env)';
}

async function main() {
  if (SKUS.length === 0) {
    console.error('Usage: node scripts/dev/remove-products-by-sku.js <SKU> [<SKU> ...] [--confirm]');
    process.exit(1);
  }
  const prisma = new PrismaClient();
  try {
    console.log(`Database: ${dbLabel()}`);
    const products = await prisma.product.findMany({
      where: { sku: { in: SKUS } },
      select: {
        id: true,
        sku: true,
        name: true,
        status: true,
        _count: {
          select: {
            images: true,
            components: true,
            branches: true,
            recommendations: true,
            recommendedBy: true,
            invoiceItems: true,
            purchaseInwardLines: true,
            jewelleryPieces: true,
          },
        },
      },
    });

    const found = new Set(products.map((p) => p.sku));
    const missing = SKUS.filter((s) => !found.has(s));
    if (missing.length) console.log(`Not in this database (nothing to do): ${missing.join(', ')}`);
    if (products.length === 0) {
      console.log('None of the SKUs exist here. Done.');
      return;
    }

    const toDelete = [];
    const toHide = [];
    for (const p of products) {
      const c = p._count;
      const used = c.invoiceItems + c.purchaseInwardLines + c.jewelleryPieces > 0;
      (used ? toHide : toDelete).push(p);
      console.log(
        `  ${p.sku} | ${p.name} | ${p.status} | ${c.images} image(s), ${c.branches} branch stock, ` +
          `${c.invoiceItems} bill line(s), ${c.purchaseInwardLines} purchase line(s), ${c.jewelleryPieces} piece(s)` +
          ` -> ${used ? 'HIDE (used in records)' : 'DELETE'}`,
      );
    }

    if (!confirm) {
      console.log('\nDRY RUN - nothing was changed.');
      console.log('To apply, run the same command again with --confirm at the end.');
      return;
    }

    await prisma.$transaction(async (tx) => {
      if (toDelete.length) {
        const ids = toDelete.map((p) => p.id);
        // Images, components, branch stock and recommendations cascade with the product
        await tx.product.deleteMany({ where: { id: { in: ids } } });
      }
      if (toHide.length) {
        await tx.product.updateMany({
          where: { id: { in: toHide.map((p) => p.id) } },
          data: { status: 'INACTIVE', is_deleted: true },
        });
      }
      await tx.auditLog.create({
        data: {
          action: 'PRODUCTS_REMOVED_BY_SKU',
          record_type: 'Product',
          record_id: 'multiple',
          old_values: { deleted: toDelete.map((p) => p.sku), hidden: toHide.map((p) => p.sku) },
          reason: 'Unwanted sample products removed with remove-products-by-sku script',
        },
      });
    });

    console.log(
      `\nDONE: deleted ${toDelete.length} product(s)${toDelete.length ? ` (${toDelete.map((p) => p.sku).join(', ')})` : ''}, ` +
        `hidden ${toHide.length}${toHide.length ? ` (${toHide.map((p) => p.sku).join(', ')})` : ''}. An audit log entry was recorded.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Failed:', err.message || err);
  process.exit(1);
});
