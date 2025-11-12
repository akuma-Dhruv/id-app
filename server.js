const express = require('express');
const bodyParser = require('body-parser');
const path = require('path');
const puppeteer = require('puppeteer');
// Paths to your images
const frontBg = getBase64Image(path.join(__dirname, 'public', 'bg-front.jpg'));
const backBg  = getBase64Image(path.join(__dirname, 'public', 'bg-back.jpg'));

const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

// === Serve index.html for testing ===
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// === Render both sides for preview in index.html ===
app.post('/render-html', async (req, res) => {
  const data = req.body;
  try {
    const [frontHTML, backHTML] = await Promise.all([
      new Promise((resolve, reject) => {
        app.render('front', { data }, (err, rendered) => {
          if (err) reject(err);
          else resolve(rendered);
        });
      }),
      new Promise((resolve, reject) => {
        app.render('back', { data }, (err, rendered) => {
          if (err) reject(err);
          else resolve(rendered);
        });
      })
    ]);

    const combinedHTML = `
      <!doctype html>
      <html>
      <head>
        <meta charset="utf-8" />
        <title>ID Preview</title>
        <style>
          body {
            background: #f4f4f4;
            margin: 0;
            padding: 20px;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 20px;
            font-family: Arial, sans-serif;
          }
          .label {
            font-weight: 600;
            margin: 10px 0 4px 0;
            font-size: 14px;
          }
          .card-preview {
            box-shadow: 0 2px 8px rgba(0,0,0,0.15);
            border-radius: 6px;
            overflow: hidden;
          }
        </style>
      </head>
      <body>
        <div class="label">Front Side</div>
        <div class="card-preview">${frontHTML}</div>
        <div class="label">Back Side</div>
        <div class="card-preview">${backHTML}</div>
      </body>
      </html>
    `;

    res.send(combinedHTML);
  } catch (err) {
    console.error('Error rendering HTML preview:', err);
    res.status(500).send('Error rendering preview');
  }
});

// === Combined PDF Generator (Front + Back) ===
app.post('/generate-pdf', async (req, res) => {
  const data = req.body;
  try {
    const browser = await puppeteer.launch({
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
      headless: 'new'
    });
    const page = await browser.newPage();
// Render both templates (front & back)
const [frontHTML, backHTML] = await Promise.all([
  new Promise((resolve, reject) => {
    app.render('front', { data, frontBg: getBase64Image(path.join(__dirname, 'public', 'bg-front.jpg')) }, (err, rendered) => {
      if (err) reject(err);
      else resolve(rendered);
    });
  }),
  new Promise((resolve, reject) => {
    app.render('back', { data, backBg: getBase64Image(path.join(__dirname, 'public', 'bg-back.jpg')) }, (err, rendered) => {
      if (err) reject(err);
      else resolve(rendered);
    });
  })
]);


    // Combine vertically for one printable PDF
    const combinedHTML = `
      <!doctype html>
      <html>
      <head><meta charset="utf-8" /></head>
      <body style="margin:0;padding:0;display:flex;flex-direction:column;align-items:center;">
        <div>${frontHTML}</div>
        <div style="margin-top:4mm;">${backHTML}</div>
      </body>
      </html>
    `;

    await page.setContent(combinedHTML, { waitUntil: 'networkidle0' });

    const pdfBuffer = await page.pdf({
      printBackground: true,
      width: '90mm',
      height: '120mm',
      margin: { top: '5mm', bottom: '5mm', left: '2mm', right: '2mm' }
    });

    await browser.close();

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="id-card.pdf"',
      'Content-Length': pdfBuffer.length
    });
    res.send(pdfBuffer);
  } catch (err) {
    console.error('PDF generation error:', err);
    res.status(500).send('Failed to generate PDF');
  }
});

// === Optional single-side PDF generators ===
app.post('/pdf-front', async (req, res) => generateSinglePDF(req, res, 'front'));
app.post('/pdf-back', async (req, res) => generateSinglePDF(req, res, 'back'));

// === Reusable utility for single-page PDF ===
async function generateSinglePDF(req, res, templateName) {
  const data = req.body;
  try {
    const browser = await puppeteer.launch({
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
      headless: 'new'
    });
    const page = await browser.newPage();

    const html = await new Promise((resolve, reject) => {
      app.render(templateName, { data }, (err, rendered) => {
        if (err) reject(err);
        else resolve(rendered);
      });
    });

    await page.setContent(html, { waitUntil: 'networkidle0' });

    const pdfBuffer = await page.pdf({
      printBackground: true,
      width: '85.6mm',
      height: '54mm',
      margin: 0
    });

    await browser.close();

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${templateName}.pdf"`,
      'Content-Length': pdfBuffer.length
    });
    res.send(pdfBuffer);
  } catch (err) {
    console.error(`PDF generation failed for ${templateName}:`, err);
    res.status(500).send('PDF generation failed');
  }
}

const fs = require('fs');

function getBase64Image(filePath) {
  try {
    const image = fs.readFileSync(filePath);
    const base64 = Buffer.from(image).toString('base64');
    const ext = path.extname(filePath).substring(1);
    return `data:image/${ext};base64,${base64}`;
  } catch (e) {
    console.warn('Image not found:', filePath);
    return '';
  }
}


// === Server Start ===
const PORT = process.env.PORT || 3000;
app.listen(PORT, () =>
  console.log(`✅ ID Card generator running → http://localhost:${PORT}`)
);
