import { useEffect, useState } from 'react'
import { api } from '@/services/api'

/* Tỉnh / thành và phường / xã sau sáp nhập 01/07/2025 (bảng provinces / wards — migration 0010).
   Dữ liệu tham chiếu, không đổi khi đang chạy → cache trong bộ nhớ cho cả phiên. */
let provincesCache = null
const wardsCache = new Map()

/** Chỉ dùng trong test */
export function resetLocationsCache() {
  provincesCache = null
  wardsCache.clear()
}

/** GET /api/locations/provinces → { provinces, error } (provinces null khi đang tải) */
export function useProvinces() {
  const [state, setState] = useState({ provinces: provincesCache, error: '' })
  useEffect(() => {
    if (provincesCache) return undefined
    let alive = true
    api('/locations/provinces')
      .then((d) => {
        provincesCache = d.provinces
        if (alive) setState({ provinces: d.provinces, error: '' })
      })
      .catch((err) => alive && setState({ provinces: null, error: err.message }))
    return () => {
      alive = false
    }
  }, [])
  return state
}

/** GET /api/locations/provinces/{code}/wards → { wards, loading, error }; code null → wards [] */
export function useWards(code) {
  const [state, setState] = useState({ code, wards: code == null ? [] : wardsCache.get(code) ?? null, error: '' })
  useEffect(() => {
    if (code == null || wardsCache.has(code)) {
      setState({ code, wards: code == null ? [] : wardsCache.get(code), error: '' })
      return undefined
    }
    let alive = true
    setState({ code, wards: null, error: '' })
    api(`/locations/provinces/${code}/wards`)
      .then((d) => {
        wardsCache.set(code, d.wards)
        if (alive) setState({ code, wards: d.wards, error: '' })
      })
      .catch((err) => alive && setState({ code, wards: null, error: err.message }))
    return () => {
      alive = false
    }
  }, [code])
  const current = state.code === code ? state : { wards: code == null ? [] : wardsCache.get(code) ?? null, error: '' }
  return { wards: current.wards, loading: code != null && !current.wards && !current.error, error: current.error }
}
