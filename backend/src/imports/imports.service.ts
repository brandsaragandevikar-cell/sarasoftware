import { Injectable, Logger, BadRequestException, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';
import csv from 'csv-parser';
import * as stream from 'stream';
import * as xlsx from 'xlsx';
import AdmZip from 'adm-zip';
import * as fs from 'fs';
import * as path from 'path';
import sharp from 'sharp';

@Injectable()
export class ImportsService {
  private readonly logger = new Logger(ImportsService.name);

  constructor(
    private prisma: PrismaService,
    @Optional() private readonly pricingEngine?: PricingEngineService,
  ) {}

  async processImport(file: Express.Multer.File, uploadedBy: string) {
    const isExcel = file.originalname.match(/\.(xlsx|xls)$/i);
    const isCsv = file.originalname.match(/\.csv$/i);
    const isZip = file.originalname.match(/\.zip$/i);

    if (!isExcel && !isCsv && !isZip) {
      throw new BadRequestException('Invalid file format. Only ZIP, CSV and Excel files are allowed.');
    }

    const fileType = isZip ? 'ZIP' : isExcel ? 'EXCEL' : 'CSV';

    // Create import record
    const importRecord = await this.prisma.productImport.create({
      data: {
        file_name: file.originalname,
        file_type: fileType,
        uploaded_by: uploadedBy,
        status: 'PROCESSING'
      }
    });

    let results: any[] = [];
    const errors: any[] = [];

    try {
      let dataBuffer = file.buffer;
      let dataIsExcel = !!isExcel;
      let images: { name: string; data: Buffer }[] = [];

      if (isZip) {
        const zip = new AdmZip(file.buffer);
        const zipEntries = zip.getEntries();
        
        const dataEntry = zipEntries.find(entry => !entry.isDirectory && entry.entryName.match(/\.(csv|xlsx|xls)$/i));
        
        images = zipEntries
          .filter(entry => !entry.isDirectory && entry.entryName.match(/\.(jpg|jpeg|png|webp)$/i))
          .map(entry => ({ name: path.basename(entry.entryName), data: entry.getData() }));

        if (dataEntry) {
          dataBuffer = dataEntry.getData();
          dataIsExcel = !!dataEntry.entryName.match(/\.(xlsx|xls)$/i);
        } else if (images.length > 0) {
          return await this.bulkInsertProducts([], errors, importRecord.id, images);
        } else {
          throw new BadRequestException('ZIP file must contain at least one .csv or .xlsx file, or images.');
        }
      }

      if (dataIsExcel) {
        // Parse Excel from buffer
        const workbook = xlsx.read(dataBuffer, { type: 'buffer' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        // Convert sheet to JSON
        results = xlsx.utils.sheet_to_json(worksheet, { defval: '' });
        return await this.bulkInsertProducts(results, errors, importRecord.id, images);
      } else {
        // Parse CSV from buffer via stream
        return new Promise((resolve, reject) => {
          const bufferStream = new stream.PassThrough();
          bufferStream.end(dataBuffer);

          bufferStream
            .pipe(csv())
            .on('data', (data: Record<string, string>) => {
              results.push(data);
            })
            .on('end', async () => {
              try {
                const completedRecord = await this.bulkInsertProducts(results, errors, importRecord.id, images);
                resolve(completedRecord);
              } catch (e) {
                reject(e);
              }
            })
            .on('error', (error: Error) => {
              this.logger.error('Error parsing CSV', error);
              reject(error);
            });
        });
      }
    } catch (error: any) {
      this.logger.error(`Error processing import file: ${error.message}`);
      await this.prisma.productImport.update({
        where: { id: importRecord.id },
        data: {
          status: 'FAILED',
          completed_at: new Date()
        }
      });
      throw new BadRequestException('Failed to process the uploaded file.');
    }
  }

  private async bulkInsertProducts(results: any[], errors: any[], importRecordId: string, images: { name: string; data: Buffer }[] = []) {
    this.logger.log(`Parsed ${results.length} records. Beginning bulk insertion.`);
    
    // Pre-fetch branches for mapping
    const branches = await this.prisma.branch.findMany();
    const categories = await this.prisma.category.findMany();
    const collections = await this.prisma.collection.findMany();
    
    const toSlug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
    
    const validProducts = [];

    for (const originalRow of results) {
      // Normalize row keys to lowercase for easier access
      const row: any = {};
      for (const key in originalRow) {
        if (originalRow[key] !== undefined && originalRow[key] !== null && originalRow[key] !== '') {
          row[key.toLowerCase().trim()] = originalRow[key];
        }
      }

      // Basic validation
      if (!row.sku || !row.name) {
        errors.push({ row: originalRow, error: 'Missing required fields: sku, name' });
        continue;
      }
      
      const slug = row.slug || row.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');

      let matchedBranchId = null;
      const cntrNameVal = originalRow['Cntr Name'] || row['cntr name'];
      if (cntrNameVal) {
        const cntrName = String(cntrNameVal).toUpperCase();
        if (cntrName.includes('VRUNDAVAN')) {
          matchedBranchId = branches.find(b => b.name.includes('Waghodia'))?.id;
        } else if (cntrName.includes('SILVER')) {
          matchedBranchId = branches.find(b => b.name.includes('SILVER SECTION'))?.id;
        } else if (cntrName.includes('DBG')) {
          matchedBranchId = branches.find(b => b.name.includes('Gold Section'))?.id;
        }
      }

      let categoryId = null;
      const categoryVal = originalRow.Category || row.category;
      if (categoryVal) {
        const catName = String(categoryVal).trim();
        const catSlug = toSlug(catName);
        let cat = categories.find(c => c.slug === catSlug);
        if (!cat) {
            cat = await this.prisma.category.create({ data: { name: catName, slug: catSlug } });
            categories.push(cat);
        }
        categoryId = cat.id;
      }

      let collectionId = null;
      const collectionVal = originalRow.Collection || row.collection;
      if (collectionVal) {
        const colName = String(collectionVal).trim();
        const colSlug = toSlug(colName);
        let col = collections.find(c => c.slug === colSlug);
        if (!col) {
            col = await this.prisma.collection.create({ data: { name: colName, slug: colSlug } });
            collections.push(col);
        }
        collectionId = col.id;
      }

      validProducts.push({
        sku: String(row.sku),
        name: String(row.name),
        slug: String(slug),
        description: row.description ? String(row.description) : null,
        short_description: row.short_description ? String(row.short_description) : null,
        branch_id: matchedBranchId,
        category_id: categoryId,
        collection_id: collectionId,
        metadata: originalRow,
      });
    }

    try {
      let insertResultLength = 0;
      if (validProducts.length > 0) {
        // Use Prisma's upsert individually to prevent a single failure from failing the entire batch
        for (const product of validProducts) {
          try {
            await this.prisma.product.upsert({
              where: { sku: product.sku },
              update: {
                sku: product.sku,
                name: product.name,
                slug: product.slug,
                description: product.description,
                short_description: product.short_description,
                is_deleted: false,
                status: 'ACTIVE',
                category_id: product.category_id,
                collection_id: product.collection_id,
                metadata: product.metadata,
                ...(product.branch_id && {
                  branches: {
                    deleteMany: {},
                    create: [{ branch_id: product.branch_id, stock_quantity: 1 }],
                  }
                })
              },
              create: {
                sku: product.sku,
                name: product.name,
                slug: product.slug,
                description: product.description,
                short_description: product.short_description,
                status: 'ACTIVE',
                category_id: product.category_id,
                collection_id: product.collection_id,
                metadata: product.metadata,
                ...(product.branch_id && {
                  branches: {
                    create: [{ branch_id: product.branch_id, stock_quantity: 1 }],
                  }
                })
              }
            });
            insertResultLength++;
          } catch (error: any) {
            this.logger.error(`Failed to upsert product ${product.sku}:`, error.message);
            errors.push({ row: product, error: error.message });
          }
        }
        this.logger.log(`Successfully upserted ${insertResultLength} products.`);
      }

      // Process mapped images if any
      if (images.length > 0) {
        let dbProducts = [];
        if (validProducts.length > 0) {
          const skus = validProducts.map(p => p.sku);
          dbProducts = await this.prisma.product.findMany({
            where: { sku: { in: skus } }
          });
        } else {
          dbProducts = await this.prisma.product.findMany(); // fetch all if no specific valid products
        }

        const publicUploadsDir = path.join(process.cwd(), 'public', 'uploads', 'products');
        if (!fs.existsSync(publicUploadsDir)) {
          fs.mkdirSync(publicUploadsDir, { recursive: true });
        }

        for (const dbProduct of dbProducts) {
          // Find matching images: images that start with the SKU (ignoring special chars like / that can't be in filenames)
          const safeSku = dbProduct.sku.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
          const productImages = images.filter(img => {
            const safeImgName = img.name.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
            return safeImgName.startsWith(safeSku);
          });
          
          if (productImages.length > 0) {
            // Sort them alphabetically to respect numbering like -1, -2, -1-a
            productImages.sort((a, b) => a.name.localeCompare(b.name));
            
            // Delete existing images to replace them with the new ones
            await this.prisma.productImage.deleteMany({
              where: { product_id: dbProduct.id }
            });

            for (let i = 0; i < productImages.length; i++) {
              const img = productImages[i];
              const safeName = img.name.replace(/[^a-zA-Z0-9.\-_]/g, '');
              const finalName = safeName;
              const imgPath = path.join(publicUploadsDir, finalName);
              
              try {
                await sharp(img.data)
                  .resize(900, 900, { fit: 'inside', withoutEnlargement: true })
                  .jpeg({ quality: 80, mozjpeg: true })
                  .toFile(imgPath);
              } catch {
                fs.writeFileSync(imgPath, img.data);
              }
              
              // Insert into DB
              await this.prisma.productImage.create({
                data: {
                  product_id: dbProduct.id,
                  image_url: `/uploads/products/${finalName}`,
                  sort_order: i,
                  is_primary: i === 0
                }
              });
            }
          }
        }
      }
      
      // Update import record
      const completedRecord = await this.prisma.productImport.update({
        where: { id: importRecordId },
        data: {
          status: errors.length > 0 ? 'COMPLETED_WITH_ERRORS' : 'COMPLETED',
          total_records: results.length > 0 ? results.length : images.length,
          success_count: results.length > 0 ? insertResultLength : images.length,
          error_count: errors.length,
          completed_at: new Date()
        }
      });
      
      this.pricingEngine?.invalidateCache();
      return completedRecord;
    } catch (dbError) {
      this.logger.error('Database error during bulk insert:', dbError);
      
      const failedRecord = await this.prisma.productImport.update({
        where: { id: importRecordId },
        data: {
          status: 'FAILED',
          total_records: results.length,
          completed_at: new Date()
        }
      });
      return failedRecord;
    }
  }

  async findAll(page: number = 1, limit: number = 20) {
    const skip = (page - 1) * limit;
    const [total, items] = await Promise.all([
      this.prisma.productImport.count(),
      this.prisma.productImport.findMany({
        skip,
        take: limit,
        orderBy: { started_at: 'desc' },
        include: {
          uploader: {
            select: { id: true, name: true, email: true },
          },
        },
      }),
    ]);

    return {
      data: items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findOne(id: string) {
    return this.prisma.productImport.findUnique({
      where: { id },
      include: {
        uploader: {
          select: { id: true, name: true, email: true },
        },
      },
    });
  }
}
