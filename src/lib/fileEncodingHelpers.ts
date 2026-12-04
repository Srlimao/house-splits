export async function encodeFileToSafeDataUrl(file: File): Promise<{ url: string; fileType: string }> {
  if (file.type.startsWith('image/')) {
    try {
      const optimizedDataUrl = await new Promise<string>((resolve, reject) => {
        const img = new Image();
        const objectUrl = URL.createObjectURL(file);
        img.onload = () => {
          URL.revokeObjectURL(objectUrl);

          const encodeCanvas = (maxDim: number, quality: number): string => {
            let { width, height } = img;
            if (width > maxDim || height > maxDim) {
              if (width > height) {
                height = Math.round((height * maxDim) / width);
                width = maxDim;
              } else {
                width = Math.round((width * maxDim) / height);
                height = maxDim;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return '';
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            return canvas.toDataURL('image/jpeg', quality);
          };

          let dataUrl = encodeCanvas(1400, 0.8);
          if (dataUrl.length > 750_000) {
            dataUrl = encodeCanvas(1000, 0.65);
          }
          resolve(dataUrl);
        };
        img.onerror = reject;
        img.src = objectUrl;
      });

      if (optimizedDataUrl) {
        return { url: optimizedDataUrl, fileType: 'image/jpeg' };
      }
    } catch {
      // Fallback to raw FileReader
    }
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        url: reader.result as string,
        fileType: file.type || 'application/octet-stream',
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
