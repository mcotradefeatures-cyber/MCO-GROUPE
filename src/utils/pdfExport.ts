import { InvoiceRecord } from '../types/invoice';

export async function exportInvoiceAreaToPdf(
  element: HTMLElement | null,
  invoice: Pick<InvoiceRecord, 'number' | 'clientName'>
): Promise<void> {
  if (!element) {
    throw new Error('Élément de facture introuvable.');
  }

  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas-pro'),
    import('jspdf'),
  ]);

  const pxWidth = Math.round((297 * 96) / 25.4);
  const pxHeight = Math.round((210 * 96) / 25.4);

  const wrapper = document.createElement('div');
  wrapper.style.position = 'fixed';
  wrapper.style.left = '-10000px';
  wrapper.style.top = '0';
  wrapper.style.width = `${pxWidth}px`;
  wrapper.style.height = `${pxHeight}px`;
  wrapper.style.overflow = 'hidden';
  wrapper.style.pointerEvents = 'none';
  wrapper.style.backgroundColor = '#ffffff';

  const clone = element.cloneNode(true) as HTMLElement;
  clone.id = 'invoice-pdf-clone';
  clone.style.position = 'relative';
  clone.style.left = '0';
  clone.style.top = '0';
  clone.style.transform = 'none';
  clone.style.width = `${pxWidth}px`;
  clone.style.minWidth = `${pxWidth}px`;
  clone.style.maxWidth = `${pxWidth}px`;
  clone.style.height = `${pxHeight}px`;
  clone.style.minHeight = `${pxHeight}px`;
  clone.style.maxHeight = `${pxHeight}px`;
  clone.style.boxShadow = 'none';
  clone.style.border = 'none';
  clone.style.borderRadius = '0';
  clone.style.margin = '0';

  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);

  try {
    const svgs = clone.querySelectorAll('svg');
    for (const svg of svgs) {
      try {
        const serializer = new XMLSerializer();
        let svgStr = serializer.serializeToString(svg);
        if (!svgStr.includes('xmlns="http://www.w3.org/2000/svg"')) {
          svgStr = svgStr.replace(
            '<svg',
            '<svg xmlns="http://www.w3.org/2000/svg"'
          );
        }
        const svgBlob = new Blob([svgStr], {
          type: 'image/svg+xml;charset=utf-8',
        });
        const svgUrl = URL.createObjectURL(svgBlob);

        const imgEl = await new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = svgUrl;
        });

        const svgCanvas = document.createElement('canvas');
        svgCanvas.width = 440;
        svgCanvas.height = 440;
        const ctx = svgCanvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(imgEl, 0, 0, 440, 440);
        }
        URL.revokeObjectURL(svgUrl);

        const pngImg = document.createElement('img');
        pngImg.src = svgCanvas.toDataURL('image/png');
        pngImg.style.width = '100%';
        pngImg.style.height = '100%';
        pngImg.style.objectFit = 'contain';
        svg.parentNode?.replaceChild(pngImg, svg);
      } catch {
        // Fallback to raw SVG if conversion fails
      }
    }

    const imgs = Array.from(clone.querySelectorAll('img'));
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.onload = () => resolve();
              img.onerror = () => resolve();
            })
      )
    );

    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    await new Promise((resolve) =>
      requestAnimationFrame(() => setTimeout(resolve, 60))
    );

    const canvas = await html2canvas(clone, {
      scale: 2,
      width: pxWidth,
      height: pxHeight,
      windowWidth: pxWidth,
      windowHeight: pxHeight,
      scrollX: 0,
      scrollY: 0,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false,
    });

    const imgData = canvas.toDataURL('image/jpeg', 0.96);
    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    pdf.addImage(imgData, 'JPEG', 0, 0, 297, 210);

    const safeNum = (invoice.number || 'FAC').replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeClient = (invoice.clientName || 'Client')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '_');
    pdf.save(`Facture_2xA5_${safeNum}_${safeClient}.pdf`);
  } finally {
    if (wrapper.parentNode) {
      wrapper.parentNode.removeChild(wrapper);
    }
  }
}
