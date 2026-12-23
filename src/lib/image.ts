// crops to fill w by h, then lowers the quality until the data URL is small enough to sync
export const shrinkImage = (file: File, w: number, h: number, type = 'image/webp', max = 90000) => new Promise<string>((ok, no) => {
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }), k = Math.max(w / img.width, h / img.height);
    canvas.getContext('2d')?.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
    URL.revokeObjectURL(url);
    let quality = 0.85, out = canvas.toDataURL(type, quality);
    while (out.length > max && quality > 0.1) out = canvas.toDataURL(type, (quality -= 0.1));
    ok(out);
  };
  img.onerror = () => { URL.revokeObjectURL(url); no(new Error('Not an image')); };
  img.src = url;
});
