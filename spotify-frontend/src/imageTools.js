// Turns a picture you chose into a small, plain JPEG that every browser can show.
//
// Phone photos are often huge (5 MB or more) and some use formats that browsers cannot display.
// This reads the picture, shrinks it to at most 800 pixels on its longest side, and saves it
// as a JPEG of roughly 100 KB. If the browser cannot read the picture at all, it gives back
// null, so the app can say so instead of showing a broken picture.

export function prepareCover(file, maxSize = 800) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      const longest = Math.max(image.naturalWidth, image.naturalHeight);
      if (!longest) {
        URL.revokeObjectURL(url);
        resolve(null);
        return;
      }

      const scale = Math.min(1, maxSize / longest);
      const width = Math.max(1, Math.round(image.naturalWidth * scale));
      const height = Math.max(1, Math.round(image.naturalHeight * scale));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      context.fillStyle = "#ffffff"; // transparent parts of a PNG become white
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      URL.revokeObjectURL(url);

      canvas.toBlob(
        (blob) => {
          resolve(blob ? new File([blob], "cover.jpg", { type: "image/jpeg" }) : null);
        },
        "image/jpeg",
        0.85
      );
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null); // the browser cannot read this picture
    };

    image.src = url;
  });
}
