import axios from 'axios'

export const MAX_UPLOAD_FILE_SIZE_BYTES = 20 * 1024 * 1024 // 20 MB
const DEFAULT_MAX_IMAGE_DIMENSION = 1600
const DEFAULT_IMAGE_QUALITY = 0.82
const DEFAULT_MAX_PUT_RETRIES = 3
const INITIAL_RETRY_DELAY_MS = 600

const NON_COMPRESSIBLE_IMAGE_TYPES = new Set([
  'image/gif',
  'image/svg+xml',
])

export interface ImageCompressionOptions {
  maxDimension?: number
  quality?: number
}

function replaceFileExtension(fileName: string, newExt: string): string {
  const dotIndex = fileName.lastIndexOf('.')
  const baseName = dotIndex > 0 ? fileName.slice(0, dotIndex) : fileName
  return `${baseName}${newExt}`
}

async function loadImageSource(
  file: File,
): Promise<{
  width: number
  height: number
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
  cleanup: () => void
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file)
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      cleanup: () => bitmap.close(),
    }
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Unable to decode image.'))
      el.src = objectUrl
    })
    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    }
  } catch (err) {
    URL.revokeObjectURL(objectUrl)
    throw err
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality)
  })
}

/**
 * Resizes large raster images client-side (max 1600px, WebP with JPEG fallback)
 * so uploads stay fast even on slow connections. Falls back to the original file
 * if compression is skipped or does not reduce size.
 */
export async function compressImageBeforeUpload(
  file: File,
  {
    maxDimension = DEFAULT_MAX_IMAGE_DIMENSION,
    quality = DEFAULT_IMAGE_QUALITY,
  }: ImageCompressionOptions = {},
): Promise<File> {
  const mimeType = file.type.toLowerCase()
  if (
    !mimeType.startsWith('image/') ||
    NON_COMPRESSIBLE_IMAGE_TYPES.has(mimeType)
  ) {
    return file
  }

  let source: Awaited<ReturnType<typeof loadImageSource>> | null = null
  try {
    source = await loadImageSource(file)
    const { width, height } = source
    if (!width || !height) {
      return file
    }

    const largestSide = Math.max(width, height)
    const scale = largestSide > maxDimension ? maxDimension / largestSide : 1
    const targetWidth = Math.max(1, Math.round(width * scale))
    const targetHeight = Math.max(1, Math.round(height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = targetHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return file
    }

    source.draw(ctx, targetWidth, targetHeight)

    let outputBlob = await canvasToBlob(canvas, 'image/webp', quality)
    let outputMime = 'image/webp'
    let outputExt = '.webp'

    if (!outputBlob || outputBlob.type !== 'image/webp') {
      outputBlob = await canvasToBlob(canvas, 'image/jpeg', quality)
      outputMime = 'image/jpeg'
      outputExt = '.jpg'
    }

    if (!outputBlob) {
      return file
    }

    // Keep the original file if it wasn't resized and compression made it larger
    if (scale === 1 && outputBlob.size >= file.size) {
      return file
    }

    return new File([outputBlob], replaceFileExtension(file.name, outputExt), {
      type: outputMime,
      lastModified: Date.now(),
    })
  } catch {
    return file
  } finally {
    source?.cleanup()
  }
}

function isRetryableUploadError(err: unknown): boolean {
  if (axios.isCancel(err)) return false
  if (err instanceof DOMException && err.name === 'AbortError') return false

  if (axios.isAxiosError(err)) {
    if (err.code === 'ERR_CANCELED') return false
    const status = err.response?.status
    // Network errors (no response) and transient HTTP statuses should retry
    if (!status) return true
    return status === 408 || status === 429 || status >= 500
  }

  return true
}

function waitWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'))
  }

  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)

    const onAbort = () => {
      window.clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      reject(new DOMException('Aborted', 'AbortError'))
    }

    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export interface PutWithRetryOptions {
  maxRetries?: number
  signal?: AbortSignal
  onUploadProgress?: (progressPercent: number) => void
  onRetry?: (attempt: number, maxRetries: number, error: Error) => void
}

/**
 * Uploads a File directly to an S3 pre-signed PUT URL with automatic retries
 * and exponential backoff on transient network failures.
 */
export async function putFileToPresignedUrlWithRetry(
  uploadUrl: string,
  file: File,
  {
    maxRetries = DEFAULT_MAX_PUT_RETRIES,
    signal,
    onUploadProgress,
    onRetry,
  }: PutWithRetryOptions = {},
): Promise<void> {
  const contentType = file.type || 'application/octet-stream'

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      await axios.put(uploadUrl, file, {
        headers: {
          'Content-Type': contentType,
        },
        signal,
        onUploadProgress: (progressEvent) => {
          if (!onUploadProgress) return
          const total = progressEvent.total ?? file.size
          if (!total) return
          const percent = Math.min(
            100,
            Math.round((progressEvent.loaded * 100) / total),
          )
          onUploadProgress(percent)
        },
      })
      onUploadProgress?.(100)
      return
    } catch (err) {
      const normalizedErr =
        err instanceof Error ? err : new Error('Direct S3 upload failed.')

      if (attempt >= maxRetries || !isRetryableUploadError(err)) {
        throw normalizedErr
      }

      const retryNumber = attempt + 1
      onRetry?.(retryNumber, maxRetries, normalizedErr)
      onUploadProgress?.(0)

      const backoffMs =
        INITIAL_RETRY_DELAY_MS * Math.pow(2, attempt) +
        Math.round(Math.random() * 200)
      await waitWithSignal(backoffMs, signal)
    }
  }
}
