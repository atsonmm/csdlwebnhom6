const SIZE = 512

/** Cắt ảnh thành hình vuông ở giữa, thu còn 512×512 JPEG: ảnh chụp điện thoại không vượt 2 MB và không kèm vị trí chụp (EXIF) */
export async function toAvatarFile(file) {
  const img = await createImageBitmap(file)
  const side = Math.min(img.width, img.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff' // PNG trong suốt → nền trắng
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, SIZE, SIZE)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9))
  if (!blob) throw new Error('avatar')
  return new File([blob], 'avatar.jpg', { type: 'image/jpeg' })
}
