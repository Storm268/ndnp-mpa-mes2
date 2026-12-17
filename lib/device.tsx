'use client'

import React, { createContext, useContext, useEffect, useState } from 'react'

export type DeviceType = 'phone' | 'tablet' | 'laptop'
export type ScreenOrientation = 'portrait' | 'landscape'

export interface DeviceContextValue {
  deviceType: DeviceType
  orientation: ScreenOrientation
  isPhone: boolean
  isTablet: boolean
  isLaptop: boolean
  isTouch: boolean
  viewportWidth: number
  viewportHeight: number
  mounted: boolean
}

const DEFAULT_DEVICE: DeviceContextValue = {
  deviceType: 'laptop',
  orientation: 'landscape',
  isPhone: false,
  isTablet: false,
  isLaptop: true,
  isTouch: false,
  viewportWidth: 1280,
  viewportHeight: 800,
  mounted: false,
}

const DeviceContext = createContext<DeviceContextValue>(DEFAULT_DEVICE)

export function detectDeviceMetrics(): DeviceContextValue {
  if (typeof window === 'undefined') return DEFAULT_DEVICE

  const width = window.innerWidth || document.documentElement.clientWidth || 1280
  const height = window.innerHeight || document.documentElement.clientHeight || 800
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false
  const hasTouchPoints = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0
  const isTouch = coarsePointer || hasTouchPoints

  const isMobilePhoneUA = /iphone|ipod|android.*mobile|windows phone|blackberry/i.test(ua)
  const isTabletUA =
    /ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua) ||
    (hasTouchPoints && /macintosh/i.test(ua))

  let deviceType: DeviceType = 'laptop'

  if (width < 768) {
    deviceType = 'phone'
  } else if (isTouch && (isMobilePhoneUA || height <= 480) && width < 960) {
    // Phones rotated into landscape remain in phone layout mode
    deviceType = 'phone'
  } else if (width < 1024) {
    deviceType = 'tablet'
  } else if (isTouch && isTabletUA && width <= 1366) {
    // iPads / Android tablets in landscape
    deviceType = 'tablet'
  } else {
    deviceType = 'laptop'
  }

  const orientation: ScreenOrientation = width >= height ? 'landscape' : 'portrait'

  return {
    deviceType,
    orientation,
    isPhone: deviceType === 'phone',
    isTablet: deviceType === 'tablet',
    isLaptop: deviceType === 'laptop',
    isTouch,
    viewportWidth: width,
    viewportHeight: height,
    mounted: true,
  }
}

function applyDocumentAttributes(info: DeviceContextValue) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.dataset.device = info.deviceType
  root.dataset.orientation = info.orientation
  root.dataset.touch = String(info.isTouch)
}

export function DeviceProvider({ children }: { children: React.ReactNode }) {
  const [device, setDevice] = useState<DeviceContextValue>(DEFAULT_DEVICE)

  useEffect(() => {
    let rafId: number | null = null

    const sync = () => {
      if (rafId !== null) cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        const next = detectDeviceMetrics()
        applyDocumentAttributes(next)
        setDevice(prev => {
          if (
            prev.mounted === next.mounted &&
            prev.deviceType === next.deviceType &&
            prev.orientation === next.orientation &&
            prev.isTouch === next.isTouch &&
            prev.viewportWidth === next.viewportWidth &&
            prev.viewportHeight === next.viewportHeight
          ) {
            return prev
          }
          return next
        })
      })
    }

    sync()
    window.addEventListener('resize', sync, { passive: true })
    window.addEventListener('orientationchange', sync, { passive: true })
    const mq = window.matchMedia?.('(pointer: coarse)')
    mq?.addEventListener?.('change', sync)

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId)
      window.removeEventListener('resize', sync)
      window.removeEventListener('orientationchange', sync)
      mq?.removeEventListener?.('change', sync)
    }
  }, [])

  return <DeviceContext.Provider value={device}>{children}</DeviceContext.Provider>
}

export function useDevice(): DeviceContextValue {
  return useContext(DeviceContext)
}
