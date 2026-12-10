'use client'

import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react'

/**
 * Isian angka dengan titik ribuan saat diketik: 1000000 → 1.000.000.
 *
 * Yang dikirim ke server tetap angka polos (input tersembunyi `name`), jadi server
 * action lama tidak perlu diubah — Number("1.000.000") akan jadi NaN, karena itu
 * teks bertitik TIDAK PERNAH dikirim. Koma = desimal (gaya Indonesia).
 *
 * Bisa dipakai dua cara:
 *  - tak terkendali: `name` + `defaultValue`
 *  - terkendali: `value` (string angka polos) + `onNilai(stringPolos)`
 */
type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange' | 'type'> & {
  name?: string
  value?: string | number | null
  defaultValue?: string | number | null
  onNilai?: (polos: string) => void
  /** jumlah angka di belakang koma yang boleh diketik (bawaan 0 = rupiah) */
  desimal?: number
}

const polosKeTampil = (polos: string, desimal: number) => {
  if (polos === '' || polos === '-') return polos
  const negatif = polos.startsWith('-')
  const [bulat, pecahan] = polos.replace('-', '').split('.')
  const ribu = (bulat || '0').replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${negatif ? '-' : ''}${ribu}${desimal > 0 && pecahan !== undefined ? ',' + pecahan.slice(0, desimal) : ''}`
}

const tampilKePolos = (teks: string, desimal: number) => {
  const negatif = teks.trim().startsWith('-')
  let t = teks.replace(/[^\d,]/g, '')
  if (desimal <= 0) t = t.replace(/,.*/, '')
  const [bulat, ...sisa] = t.split(',')
  const pecahan = sisa.join('')
  const hasil = desimal > 0 && t.includes(',') ? `${bulat || '0'}.${pecahan.slice(0, desimal)}` : bulat
  return hasil === '' ? '' : `${negatif ? '-' : ''}${hasil}`
}

const keString = (v: string | number | null | undefined) => (v === null || v === undefined || v === '' ? '' : String(v))

export default function InputAngka({ name, value, defaultValue, onNilai, desimal = 0, className, inputMode, ...rest }: Props) {
  const terkendali = value !== undefined
  const [polos, setPolos] = useState(() => keString(terkendali ? value : defaultValue))
  const ref = useRef<HTMLInputElement>(null)
  const caretRef = useRef<number | null>(null)

  useEffect(() => {
    if (terkendali && keString(value) !== polos) setPolos(keString(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  const tampil = polosKeTampil(polos, desimal)

  // pertahankan posisi kursor: hitung digit di kiri kursor sebelum & sesudah diformat
  useEffect(() => {
    const el = ref.current
    if (!el || caretRef.current === null || document.activeElement !== el) return
    let digit = caretRef.current
    let pos = 0
    while (pos < tampil.length && digit > 0) {
      if (/[\d,]/.test(tampil[pos])) digit--
      pos++
    }
    el.setSelectionRange(pos, pos)
    caretRef.current = null
  }, [tampil])

  return (
    <>
      {name && <input type="hidden" name={name} value={polos} />}
      <input
        {...rest}
        ref={ref}
        type="text"
        inputMode={inputMode ?? (desimal > 0 ? 'decimal' : 'numeric')}
        autoComplete="off"
        value={tampil}
        onChange={(e) => {
          const el = e.target
          const kiri = el.value.slice(0, el.selectionStart ?? el.value.length)
          caretRef.current = (kiri.match(/[\d,]/g) ?? []).length
          const baru = tampilKePolos(el.value, desimal)
          setPolos(baru)
          onNilai?.(baru)
        }}
        className={`${className ?? ''} tabular-nums`}
      />
    </>
  )
}
