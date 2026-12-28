/**
 * Exports an HTMLCanvasElement via Blob ObjectURL rather than giant data: URIs
 * so 4K/transparent PNG, JPEG, and WebP downloads never fail or corrupt on desktop or mobile.
 */
export function downloadCanvasAsBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  fileName: string,
  quality?: number
): void {
  const finishDownload = (href: string, shouldRevoke: boolean) => {
    const a = document.createElement("a");
    a.href = href;
    a.download = fileName;
    a.rel = "noopener";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (a.parentNode) document.body.removeChild(a);
      if (shouldRevoke) URL.revokeObjectURL(href);
    }, 10000);
  };

  if (typeof canvas.toBlob === "function") {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          finishDownload(URL.createObjectURL(blob), true);
        } else {
          finishDownload(canvas.toDataURL(mimeType, quality), false);
        }
      },
      mimeType,
      quality
    );
  } else {
    finishDownload(canvas.toDataURL(mimeType, quality), false);
  }
}
