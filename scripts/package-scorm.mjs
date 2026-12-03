import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const rootDir = process.cwd();
const distDir = path.resolve(rootDir, 'dist');

if (!fs.existsSync(distDir)) {
  console.error('Lỗi: Không tìm thấy thư mục dist/. Hãy chạy build trước.');
  process.exit(1);
}

const contentJsonPath = path.join(distDir, 'content.json');
if (!fs.existsSync(contentJsonPath)) {
  console.error('Lỗi: Không tìm thấy dist/content.json.');
  process.exit(1);
}

const course = JSON.parse(fs.readFileSync(contentJsonPath, 'utf8'));
const courseId = String(course.id || 'course').trim() || 'course';
const courseTitle = String(course.title || courseId).trim() || courseId;

// Auto-generate dist/content.js from dist/content.json so both stay in sync
const contentJsContent = `window.COURSE = ${JSON.stringify(course, null, 2)};\n`;
fs.writeFileSync(path.join(distDir, 'content.js'), contentJsContent, 'utf8');

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function collectFiles(dir, baseDir = dir) {
  const results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    const relPath = path.relative(baseDir, fullPath).split(path.sep).join('/');
    if (relPath === 'assets/aistudio' || relPath.startsWith('assets/aistudio/')) {
      continue;
    }
    if (entry.isDirectory()) {
      results.push(...collectFiles(fullPath, baseDir));
    } else if (entry.isFile()) {
      results.push(relPath);
    }
  }
  return results;
}

// Collect real files inside dist/ excluding imsmanifest.xml (we regenerate it cleanly)
const distFiles = collectFiles(distDir)
  .filter((rel) => rel !== 'imsmanifest.xml')
  .sort((a, b) => {
    if (a === 'index.html') return -1;
    if (b === 'index.html') return 1;
    return a.localeCompare(b);
  });

const fileTags = distFiles
  .map((href) => `      <file href="${escapeXml(href)}"/>`)
  .join('\n');

const manifestXml = `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${escapeXml(courseId)}" version="1.0"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="ORG1">
    <organization identifier="ORG1">
      <title>${escapeXml(courseTitle)}</title>
      <item identifier="ITEM1" identifierref="RES1">
        <title>${escapeXml(courseTitle)}</title>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES1" type="webcontent" adlcp:scormtype="sco" href="index.html">
${fileTags}
    </resource>
  </resources>
</manifest>
`;

fs.writeFileSync(path.join(distDir, 'imsmanifest.xml'), manifestXml, 'utf8');

// Pure-Node cross-platform ZIP builder (no external zip binary needed)
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function toDosTimeDate(date) {
  const year = Math.max(1980, date.getFullYear());
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  return { dosTime, dosDate };
}

function buildZipBuffer(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.relPath, 'utf8');
    let rawBuf = fs.readFileSync(file.fullPath);
    if (file.relPath === 'index.html') {
      let html = rawBuf.toString('utf8');
      if (!html.includes('window.__MM_PLAYER_ONLY__')) {
        html = html.replace(
          /<head([^>]*)>/i,
          '<head$1>\n    <script>window.__MM_PLAYER_ONLY__=true</script>',
        );
        rawBuf = Buffer.from(html, 'utf8');
      }
    }
    const stat = fs.statSync(file.fullPath);
    const { dosTime, dosDate } = toDosTimeDate(stat.mtime);
    const crc = crc32(rawBuf);

    // Use STORE (0) for already compressed media, DEFLATE (8) for text/html/js/json/xml
    const ext = path.extname(file.relPath).toLowerCase();
    const isCompressedMedia = ext === '.mp4' || ext === '.webp' || ext === '.jpg' || ext === '.png' || ext === '.woff2';
    const deflated = isCompressedMedia ? rawBuf : zlib.deflateRawSync(rawBuf, { level: 9 });
    const useDeflate = !isCompressedMedia && deflated.length < rawBuf.length;
    const method = useDeflate ? 8 : 0;
    const dataBuf = useDeflate ? deflated : rawBuf;

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, dataBuf);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

const allFilesToZip = ['imsmanifest.xml', ...distFiles].map((relPath) => ({
  relPath,
  fullPath: path.join(distDir, relPath),
}));

const zipFileName = `${courseId}_SCORM12.zip`;
const zipOutputPath = path.resolve(rootDir, zipFileName);
const zipBuffer = buildZipBuffer(allFilesToZip);
fs.writeFileSync(zipOutputPath, zipBuffer);

const sizeMB = (zipBuffer.length / (1024 * 1024)).toFixed(2);
console.log(
  `Đã đóng gói ${zipFileName} (${sizeMB} MB, ${allFilesToZip.length} tệp, imsmanifest.xml ở gốc).`,
);
