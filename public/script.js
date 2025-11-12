async function translateToHindi(text) {
      if (!text) return '';
      try {
        const res = await fetch(
          `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=hi&dt=t&q=${encodeURIComponent(text)}`
        );
        const data = await res.json();
        return data[0][0][0];
      } catch (e) {
        console.warn('Translation failed, using English:', e);
        return text;
      }
    }

    // === Prepare merged data for EJS templates ===
    async function prepareData(form) {
      // Handle photo upload
      const fileInput = document.getElementById('photoFile');
      if (fileInput && fileInput.files && fileInput.files[0]) {
        const file = fileInput.files[0];
        const reader = new FileReader();
        const base64 = await new Promise((resolve) => {
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(file);
        });
        data.photoUrl = base64; // send base64-encoded image to backend
      }

      const data = Object.fromEntries(new FormData(form).entries());

      // Gender-based prefix logic
      let prefixEng = '';
      let prefixHin = '';
      if (data.gender?.toLowerCase() === 'male') {
        prefixEng = 'S/O';
        prefixHin = 'पुत्र';
      } else if (data.gender?.toLowerCase() === 'female') {
        prefixEng = 'D/O';
        prefixHin = 'पुत्री';
      }

      // Build merged address strings
      const addressEng = `${prefixEng}: ${data.fatherEnglish || ''}, ${data.address || ''}, ${data.city || ''}, ${data.district || ''}, ${data.state || ''} - ${data.pincode || ''}`.replace(/\s+/g, ' ').trim();
      data.addressEnglish = addressEng;

      // Translate if Hindi missing
      if (!data.fatherHindi && data.fatherEnglish)
        data.fatherHindi = await translateToHindi(data.fatherEnglish);

      if (!data.nameHindi && data.nameEnglish)
        data.nameHindi = await translateToHindi(data.nameEnglish);

      if (!data.addressHindi && addressEng) {
        const prefixText = prefixHin ? `${prefixHin}: ` : '';
        const translatedBody = await translateToHindi(
          `${data.fatherEnglish || ''}, ${data.address || ''}, ${data.city || ''}, ${data.district || ''}, ${data.state || ''} - ${data.pincode || ''}`
        );
        data.addressHindi = prefixText + translatedBody;
      }

      return data;
    }

    // === Render Preview ===
   async function renderPreview(data) {
  const res = await fetch('/render-html', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });

  const html = await res.text();

  // Create or reuse an iframe for preview
  const previewArea = document.getElementById('previewArea');
  previewArea.innerHTML = ''; // clear old preview

  const iframe = document.createElement('iframe');
  iframe.style.width = '100%';
  iframe.style.height = '650px';
  iframe.style.border = '1px solid #333';
  iframe.style.borderRadius = '8px';
  iframe.style.background = '#fff'; // card background
  iframe.style.boxShadow = '0 2px 12px rgba(255,255,255,0.1)';

  previewArea.appendChild(iframe);

  // Inject HTML into iframe
  const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
  iframeDoc.open();
  iframeDoc.write(html);
  iframeDoc.close();
}

    // === Event handlers ===
    document.getElementById('previewBtn').addEventListener('click', async () => {
      const form = document.getElementById('cardForm');
      const data = await prepareData(form);
      renderPreview(data);
    });

    document.getElementById('pdfBtn').addEventListener('click', async () => {
      const form = document.getElementById('cardForm');
      const data = await prepareData(form);
      const res = await fetch('/generate-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if (!res.ok) {
        alert('Failed to generate PDF');
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'id-card-specimen.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    });
    