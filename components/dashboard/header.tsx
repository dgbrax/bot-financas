'use client'

import { useEffect, useRef } from 'react'
import { Check, ChevronDown, LogOut } from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'
import { Logo } from '@/components/logo'
import { names, type Profile } from '@/lib/profiles'

export function DashboardHeader({
  profile,
  onSelect,
  onSimulate,
  dirty = false,
}: {
  profile: Profile
  onSelect?: (value: Profile) => void
  onSimulate?: () => void
  dirty?: boolean
}) {
  const menu = useRef<HTMLDetailsElement>(null)
  function close() {
    if (menu.current) menu.current.open = false
  }
  useEffect(() => {
    function outside(event: Event) {
      if (!menu.current?.contains(event.target as Node)) close()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [])
  function choose(value: Profile) {
    close()
    document.cookie =
      'bf_profile=' + value + '; Path=/; Max-Age=31536000; SameSite=Lax'
    if (onSelect) onSelect(value)
    else window.location.assign('/')
  }
  function canLeave() {
    return (
      !dirty || window.confirm('Sair sem salvar as alterações do planejamento?')
    )
  }
  async function signOut() {
    if (!canLeave()) return
    await authClient.signOut()
    document.cookie = 'bf_profile=; Path=/; Max-Age=0'
    window.location.assign('/sign-in')
  }
  return (
    <header className="border-b bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-3 sm:px-5">
        <div className="max-[530px]:[&_span:last-child]:hidden">
          <Logo />
        </div>
        <div className="flex items-center gap-2 sm:gap-5">
          {onSimulate && (
            <button
              onClick={onSimulate}
              className="text-sm font-medium text-primary hover:underline"
            >
              Simulador<span className="hidden sm:inline"> de quitação</span>
            </button>
          )}
          <a
            href={onSelect ? '/extrato' : '/'}
            onClick={(e) => {
              if (!canLeave()) e.preventDefault()
            }}
            className="text-sm font-medium text-primary"
          >
            {onSelect ? 'Extrato' : 'Contas'}
          </a>
          <details
            ref={menu}
            className="relative"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                close()
                menu.current?.querySelector('summary')?.focus()
              }
            }}
          >
            <summary className="flex cursor-pointer list-none items-center gap-1 rounded-lg bg-secondary px-2 py-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
              {names[profile]}
              <ChevronDown size={14} />
            </summary>
            <div className="absolute right-0 top-full z-30 mt-2 w-48 rounded-xl border bg-white p-1.5 shadow-lg">
              {(['douglas', 'fernanda', 'all'] as const).map((key) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={profile === key}
                  onClick={() => choose(key)}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-3 text-sm hover:bg-muted aria-pressed:bg-muted aria-pressed:text-primary"
                >
                  {names[key]}
                  {profile === key && <Check size={16} />}
                </button>
              ))}
            </div>
          </details>
          <Button variant="ghost" size="sm" aria-label="Sair" onClick={signOut}>
            <LogOut className="size-4" />
            <span className="hidden sm:inline">Sair</span>
          </Button>
        </div>
      </div>
    </header>
  )
}
