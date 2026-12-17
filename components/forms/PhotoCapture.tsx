'use client'
import { useState, useRef } from 'react'
import imageCompression from 'browser-image-compression'

interface Props {
  value: string[] // uploaded public URLs
  onChange: (urls: string[]) => void
  maxPhotos?: number
  bucket?: string
  label?: string
  /** Called with base64 data-URIs for offline storage (when upload is deferred) */
  onOfflineBlobs?: (blobs: string[]) => void
}

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024 // 10 MB
const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
])

export default function PhotoCapture({
  value = [],
  onChange,
  maxPhotos = 6,
  label = 'Evidence Photos',
  onOfflineBlobs,
}: Props) {
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState('')
  const [error, setError] = useState('')
  const [offlineCount, setOfflineCount] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const cameraRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const offlineBlobsRef = useRef<string[]>([])

  async function handleFiles(files: FileList | File[] | null) {
    if (!files || files.length === 0) return

    const remainingSlots = maxPhotos - value.length - offlineCount
    if (remainingSlots <= 0) {
      setError(`Maximum ${maxPhotos} photos allowed.`)
      return
    }

    const rawList = Array.from(files)
    if (rawList.length > remainingSlots) {
      setError(`Only ${remainingSlots} more photo${remainingSlots === 1 ? '' : 's'} can be added (max ${maxPhotos}).`)
    } else {
      setError('')
    }

    const toProcess = rawList.slice(0, remainingSlots)
    setUploading(true)
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true

    // Accumulate URLs locally so selecting multiple files never overwrites previous uploads
    const accumulatedUrls = [...value]
    const errors: string[] = []

    for (let i = 0; i < toProcess.length; i++) {
      const file = toProcess[i]
      setUploadProgress(
        toProcess.length > 1
          ? `${isOnline ? 'Uploading' : 'Saving offline'} photo ${i + 1} of ${toProcess.length}…`
          : isOnline
            ? 'Uploading photo…'
            : 'Saving photo offline…'
      )

      try {
        if (file.size > MAX_FILE_SIZE_BYTES) {
          errors.push(`${file.name}: exceeds 10 MB limit.`)
          continue
        }
        if (file.type && !ALLOWED_TYPES.has(file.type.toLowerCase())) {
          errors.push(`${file.name}: unsupported image format.`)
          continue
        }

        let prepared: File | Blob = file
        if (file.size > 500 * 1024 && file.type !== 'image/heic' && file.type !== 'image/heif') {
          try {
            prepared = await imageCompression(file, {
              maxSizeMB: 2,
              maxWidthOrHeight: 1920,
              useWebWorker: true,
              fileType: 'image/jpeg',
            })
          } catch {
            // Fall back to original image if compression fails on exotic mobile format
            prepared = file
          }
        }

        if (isOnline) {
          const formData = new FormData()
          const ext = prepared.type === 'image/png' ? 'png' : prepared.type === 'image/webp' ? 'webp' : 'jpg'
          formData.append('files', prepared, `incident-photo-${i + 1}.${ext}`)

          const res = await fetch('/api/reports/upload', {
            method: 'POST',
            body: formData,
          })
          const json = (await res.json().catch(() => ({}))) as { urls?: string[]; error?: string }
          if (!res.ok || !Array.isArray(json.urls) || json.urls.length === 0) {
            errors.push(json.error || `Failed to upload ${file.name}.`)
            continue
          }
          accumulatedUrls.push(...json.urls)
          onChange([...accumulatedUrls])
        } else {
          const dataUri = await blobToDataUri(prepared)
          offlineBlobsRef.current = [...offlineBlobsRef.current, dataUri]
          setOfflineCount(offlineBlobsRef.current.length)
          onOfflineBlobs?.(offlineBlobsRef.current)
        }
      } catch (err) {
        errors.push(err instanceof Error ? err.message : 'Upload failed')
      }
    }

    if (errors.length > 0) {
      setError(errors.join(' '))
    }

    setUploadProgress('')
    setUploading(false)

    // Reset inputs so re-selecting or adding files works reliably
    if (cameraRef.current) cameraRef.current.value = ''
    if (galleryRef.current) galleryRef.current.value = ''
  }

  function removeUrl(url: string) {
    onChange(value.filter((u) => u !== url))
  }

  function removeBlob(index: number) {
    offlineBlobsRef.current = offlineBlobsRef.current.filter((_, i) => i !== index)
    setOfflineCount(offlineBlobsRef.current.length)
    onOfflineBlobs?.(offlineBlobsRef.current)
  }

  const totalCount = value.length + offlineCount
  const canAdd = totalCount < maxPhotos && !uploading

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          marginBottom: '8px',
        }}
      >
        <label
          style={{
            display: 'block',
            fontSize: '12px',
            fontWeight: 600,
            color: 'var(--text-muted)',
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
          }}
        >
          {label}
          <span
            style={{
              color: 'var(--text-muted)',
              opacity: 0.75,
              fontWeight: 500,
              textTransform: 'none',
              letterSpacing: 0,
              marginLeft: '6px',
            }}
          >
            ({totalCount}/{maxPhotos} · multi-file supported)
          </span>
        </label>
        {offlineCount > 0 && (
          <span
            style={{
              fontSize: '10px',
              fontWeight: 700,
              padding: '2px 7px',
              borderRadius: '8px',
              background: 'rgba(245,158,11,0.15)',
              color: '#f59e0b',
              border: '1px solid rgba(245,158,11,0.3)',
            }}
          >
            {offlineCount} queued offline
          </span>
        )}
      </div>

      {/* Uploaded thumbnails */}
      {value.length > 0 && (
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
          {value.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              style={{
                position: 'relative',
                width: '78px',
                height: '78px',
                borderRadius: '8px',
                overflow: 'hidden',
                border: '1px solid rgba(0,188,212,0.35)',
                background: 'var(--surface2)',
                flexShrink: 0,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={url}
                alt={`Uploaded evidence ${idx + 1}`}
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
              <button
                type="button"
                onClick={() => removeUrl(url)}
                aria-label={`Remove photo ${idx + 1}`}
                style={{
                  position: 'absolute',
                  top: '3px',
                  right: '3px',
                  width: '22px',
                  height: '22px',
                  borderRadius: '50%',
                  background: 'rgba(2, 6, 23, 0.82)',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 0,
                }}
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Offline blob thumbnails */}
      {offlineCount > 0 && (
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
          {offlineBlobsRef.current.map((blob, i) => (
            <div
              key={i}
              style={{
                position: 'relative',
                width: '78px',
                height: '78px',
                borderRadius: '8px',
                overflow: 'hidden',
                border: '1px solid rgba(245,158,11,0.45)',
                background: 'var(--surface2)',
                flexShrink: 0,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={blob} alt={`Offline photo ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              <div
                style={{
                  position: 'absolute',
                  bottom: 0,
                  left: 0,
                  right: 0,
                  background: 'rgba(245,158,11,0.9)',
                  fontSize: '9px',
                  fontWeight: 700,
                  color: '#000',
                  textAlign: 'center',
                  padding: '2px 0',
                }}
              >
                OFFLINE
              </div>
              <button
                type="button"
                onClick={() => removeBlob(i)}
                aria-label={`Remove offline photo ${i + 1}`}
                style={{
                  position: 'absolute',
                  top: '3px',
                  right: '3px',
                  width: '22px',
                  height: '22px',
                  borderRadius: '50%',
                  background: 'rgba(2, 6, 23, 0.82)',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 0,
                }}
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Multi-file upload zone & camera capture */}
      {canAdd && (
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setIsDragging(false)
            handleFiles(e.dataTransfer.files)
          }}
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '8px',
            padding: isDragging ? '6px' : '0',
            borderRadius: '10px',
            border: isDragging ? '2px dashed var(--teal)' : 'none',
            background: isDragging ? 'rgba(0,188,212,0.08)' : 'transparent',
            transition: 'all 150ms',
          }}
        >
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            className="touch-btn"
            style={{
              minHeight: '66px',
              padding: '12px 10px',
              border: '1px dashed rgba(0,188,212,0.45)',
              borderRadius: '8px',
              background: 'rgba(0,188,212,0.06)',
              color: 'var(--teal)',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '5px',
              fontFamily: 'inherit',
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
            <span style={{ fontSize: '12px', fontWeight: 700 }}>Take Photo</span>
          </button>

          <button
            type="button"
            onClick={() => galleryRef.current?.click()}
            className="touch-btn"
            style={{
              minHeight: '66px',
              padding: '12px 10px',
              border: '1px dashed var(--border)',
              borderRadius: '8px',
              background: 'var(--surface2)',
              color: 'var(--text-dim)',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '5px',
              fontFamily: 'inherit',
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
            <span style={{ fontSize: '12px', fontWeight: 700 }}>Upload Photos</span>
            <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Select 1–{maxPhotos - totalCount} images</span>
          </button>
        </div>
      )}

      <input
        ref={cameraRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        capture="environment"
        multiple={false}
        style={{ display: 'none' }}
        onChange={(e) => handleFiles(e.target.files)}
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        multiple
        style={{ display: 'none' }}
        onChange={(e) => handleFiles(e.target.files)}
      />

      {uploading && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            marginTop: '8px',
            fontSize: '12px',
            fontWeight: 600,
            color: 'var(--teal)',
          }}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            style={{ animation: 'spin 1s linear infinite' }}
          >
            <path d="M21 12a9 9 0 1 1-18 0" />
          </svg>
          {uploadProgress || 'Uploading photo…'}
        </div>
      )}

      {error && (
        <div
          style={{
            marginTop: '8px',
            padding: '8px 12px',
            background: 'rgba(239,68,68,0.1)',
            border: '1px solid rgba(239,68,68,0.3)',
            borderRadius: '6px',
            fontSize: '12px',
            color: '#ef4444',
          }}
        >
          {error}
        </div>
      )}
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  )
}

// Helper: Blob → base64 data-URI
function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}
