'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { COUNTRY_OPTIONS, DEFAULT_COUNTRY, countryByIso, joinPhone, parsePhone } from '@/lib/country-codes'

/** "1242" → "+1 242" (NANP islands read that way); everything else "+44". */
function dialLabel(dial: string): string {
  return dial.length === 4 && dial.startsWith('1') ? `+1 ${dial.slice(1)}` : `+${dial}`
}

interface PhoneInputProps {
  value: string
  onChange: (value: string) => void
  /** Classes for the number box (the form's shared field style). */
  className?: string
  placeholder?: string
  'aria-label'?: string
  id?: string
}

/**
 * Country-code picker + number box. Stores "+<code> <number>" (e.g. "+1 555 000 0000"),
 * or "" when the number is empty. Defaults to US +1. An older value without a "+"
 * is shown as-is under US and only rewritten once edited.
 */
export function PhoneInput({ value, onChange, className, placeholder = '555 000 0000', id, ...rest }: PhoneInputProps) {
  // Country is chosen once from the incoming value, then owned by the picker, so
  // countries that share a code (US/Canada) keep the one the user picked.
  const [iso, setIso] = useState(() => parsePhone(value, DEFAULT_COUNTRY).iso)
  const country = countryByIso(iso)

  // National part = value minus this country's "+code" prefix.
  const v = (value || '').trim()
  const prefix = `+${country.dial}`
  const national = v.startsWith(prefix) ? v.slice(prefix.length).replace(/^[\s\-.]+/, '') : v.startsWith('+') ? parsePhone(v, iso).national : v

  function setNational(n: string) {
    // Pasting a full international number ("+44 20 …") picks its country.
    if (n.trim().startsWith('+')) {
      const p = parsePhone(n, iso)
      setIso(p.iso)
      onChange(joinPhone(p.iso, p.national))
      return
    }
    onChange(joinPhone(iso, n))
  }

  return (
    <div className="flex gap-2 min-w-0">
      <div className="relative shrink-0">
        {/* Visible chip; the transparent native select on top handles the choice. */}
        <div className={cn(className, 'w-auto flex items-center gap-1 pr-2 whitespace-nowrap pointer-events-none')} aria-hidden>
          <span className="text-xs font-semibold text-slate-400">{country.iso}</span>
          <span>{dialLabel(country.dial)}</span>
          <ChevronDown size={12} className="text-slate-500" />
        </div>
        <select
          value={iso}
          onChange={e => { setIso(e.target.value); if (national) onChange(joinPhone(e.target.value, national)) }}
          aria-label="Country code"
          className="absolute inset-0 w-full opacity-0 cursor-pointer"
        >
          {COUNTRY_OPTIONS.map(c => (
            <option key={c.iso} value={c.iso}>{c.name} ({dialLabel(c.dial)})</option>
          ))}
        </select>
      </div>
      <input
        id={id}
        type="tel"
        value={national}
        onChange={e => setNational(e.target.value)}
        placeholder={placeholder}
        aria-label={rest['aria-label']}
        className={cn(className, 'flex-1 min-w-0')}
      />
    </div>
  )
}
