const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

async function compressAll() {
  const dir = path.join(__dirname, '..', 'public', 'uploads', 'products');
  if (!fs.existsSync(dir)) {
    console.error('Directory does not exist:', dir);
    return;
  }

  const files = fs.readdirSync(dir).filter(f => {
    const ext = path.extname(f).toLowerCase();
    return ['.jpg', '.jpeg', '.png', '.webp'].includes(ext);
  });

  console.log(`Starting compression of ${files.length} images in ${dir}...`);
  let totalBefore = 0;
  let totalAfter = 0;
  let successCount = 0;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const fullPath = path.join(dir, file);
    try {
      const stat = fs.statSync(fullPath);
      totalBefore += stat.size;

      // Temporary file to avoid reading and writing the same file simultaneously
      const tempPath = path.join(dir, `_temp_${file}`);

      await sharp(fullPath)
        .resize(900, 900, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 80, mozjpeg: true })
        .toFile(tempPath);

      const newStat = fs.statSync(tempPath);
      totalAfter += newStat.size;

      // Replace original file with compressed file
      fs.renameSync(tempPath, fullPath);
      successCount++;

      if ((i + 1) % 50 === 0 || i + 1 === files.length) {
        console.log(`Processed ${i + 1}/${files.length} images...`);
      }
    } catch (err) {
      console.error(`Error compressing ${file}:`, err.message);
      // Clean up temp file if failed
      const tempPath = path.join(dir, `_temp_${file}`);
      if (fs.existsSync(tempPath)) {
        try { fs.unlinkSync(tempPath); } catch (_) {}
      }
    }
  }

  const beforeMB = (totalBefore / (1024 * 1024)).toFixed(2);
  const afterMB = (totalAfter / (1024 * 1024)).toFixed(2);
  const savedMB = ((totalBefore - totalAfter) / (1024 * 1024)).toFixed(2);
  const percentSaved = totalBefore > 0 ? (((totalBefore - totalAfter) / totalBefore) * 100).toFixed(1) : 0;

  console.log('--- COMPRESSION COMPLETED ---');
  console.log(`Total images processed: ${successCount}`);
  console.log(`Original size: ${beforeMB} MB`);
  console.log(`Compressed size: ${afterMB} MB`);
  console.log(`Total saved: ${savedMB} MB (${percentSaved}% reduction)`);
}

compressAll().catch(console.error);
