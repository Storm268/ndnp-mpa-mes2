import { NextRequest, NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { createClient as createSupabaseAdmin } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'

const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10 MB per photo (matches report-photos bucket limit)
const MAX_FILES_PER_REQUEST = 6
const BUCKET_NAME = 'report-photos'

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
}

function detectImageTypeFromMagicBytes(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length < 12) return null

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' }
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' }
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' }
  }

  // HEIC / HEIF / ISO BMFF: ....ftyp(heic|heix|hevc|mif1|msf1)
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii').toLowerCase()
    if (['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand)) {
      return { mime: 'image/heic', ext: 'heic' }
    }
  }

  return null
}

export async function POST(request: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

    if (!supabaseUrl) {
      return NextResponse.json(
        { error: 'Storage configuration missing.' },
        { status: 500 }
      )
    }

    const formData = await request.formData()
    const rawFiles = [
      ...formData.getAll('files'),
      ...formData.getAll('file'),
    ].filter((entry): entry is File => entry instanceof File)

    if (rawFiles.length === 0) {
      return NextResponse.json(
        { error: 'Please attach at least one image file.' },
        { status: 400 }
      )
    }

    if (rawFiles.length > MAX_FILES_PER_REQUEST) {
      return NextResponse.json(
        { error: `Maximum ${MAX_FILES_PER_REQUEST} photos can be uploaded at once.` },
        { status: 400 }
      )
    }

    const db = serviceRoleKey
      ? createSupabaseAdmin(supabaseUrl, serviceRoleKey)
      : await createServerClient()

    const uploadedUrls: string[] = []

    for (const file of rawFiles) {
      if (file.size <= 0) {
        return NextResponse.json(
          { error: 'One of the selected image files is empty.' },
          { status: 400 }
        )
      }

      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: 'Each photo must be 10 MB or smaller.' },
          { status: 400 }
        )
      }

      const declaredType = (file.type || '').toLowerCase()
      if (declaredType && !ALLOWED_MIME_TO_EXT[declaredType]) {
        return NextResponse.json(
          { error: 'Unsupported file type. Only JPEG, PNG, WebP, and HEIC images are allowed.' },
          { status: 400 }
        )
      }

      const arrayBuffer = await file.arrayBuffer()
      const buffer = Buffer.from(arrayBuffer)
      const detected = detectImageTypeFromMagicBytes(buffer)

      if (!detected) {
        return NextResponse.json(
          { error: 'File content is not a valid JPEG, PNG, WebP, or HEIC image.' },
          { status: 400 }
        )
      }

      // Randomized storage key prevents path traversal and filename collisions
      const storagePath = `reports/${Date.now()}-${randomUUID()}.${detected.ext}`

      const { data, error } = await db.storage
        .from(BUCKET_NAME)
        .upload(storagePath, buffer, {
          contentType: detected.mime,
          upsert: false,
          cacheControl: '3600',
        })

      if (error || !data) {
        console.error('Storage upload failed:', error)
        return NextResponse.json(
          { error: error?.message || 'Failed to upload photo to storage bucket.' },
          { status: 500 }
        )
      }

      const { data: urlData } = db.storage.from(BUCKET_NAME).getPublicUrl(data.path)
      if (urlData?.publicUrl) {
        uploadedUrls.push(urlData.publicUrl)
      }
    }

    return NextResponse.json(
      {
        success: true,
        urls: uploadedUrls,
      },
      { status: 201 }
    )
  } catch (err) {
    console.error('POST /api/reports/upload error:', err)
    return NextResponse.json(
      { error: 'Failed to process photo upload.' },
      { status: 500 }
    )
  }
}
