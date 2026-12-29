export function readProfilePhoto(file) {
  if (!file || !file.type.startsWith('image/')) {
    return Promise.reject(new Error('Choose an image file.'));
  }
  if (file.size > 10 * 1024 * 1024) {
    return Promise.reject(new Error('Choose an image smaller than 10 MB.'));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read that image.'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('That image could not be opened.'));
      image.onload = () => {
        const canvas = document.createElement('canvas');
        let size = Math.min(192, Math.max(image.naturalWidth, image.naturalHeight));
        let photo = '';
        for (let attempt = 0; attempt < 4; attempt += 1) {
          const scale = Math.min(1, size / Math.max(image.naturalWidth, image.naturalHeight));
          canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const context = canvas.getContext('2d');
          if (!context) throw new Error('Could not prepare that image.');
          context.clearRect(0, 0, canvas.width, canvas.height);
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          photo = canvas.toDataURL('image/jpeg', [0.78, 0.62, 0.48, 0.4][attempt]);
          if (photo.length <= 58_000) break;
          size = Math.floor(size * 0.75);
        }
        if (photo.length > 58_000) reject(new Error('That image could not be compressed small enough. Try another picture.'));
        else resolve(photo);
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
