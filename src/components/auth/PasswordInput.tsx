'use client'

import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { authInput } from './gaya'

/** Field password dengan tombol mata untuk menampilkan/menyembunyikan isinya. */
export default function PasswordInput({
  name = 'password',
  autoComplete = 'current-password',
  placeholder = '••••••••',
  minLength,
}: {
  name?: string
  autoComplete?: string
  placeholder?: string
  minLength?: number
}) {
  const [lihat, setLihat] = useState(false)
  return (
    <div className="relative">
      <input
        name={name}
        type={lihat ? 'text' : 'password'}
        required
        minLength={minLength}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className={`${authInput} pr-12`}
      />
      <button
        type="button"
        onClick={() => setLihat((v) => !v)}
        aria-label={lihat ? 'Sembunyikan password' : 'Tampilkan password'}
        title={lihat ? 'Sembunyikan password' : 'Tampilkan password'}
        className="absolute inset-y-0 right-0 mt-1.5 flex w-12 items-center justify-center text-slate-400 hover:text-slate-700"
      >
        {lihat ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  )
}
